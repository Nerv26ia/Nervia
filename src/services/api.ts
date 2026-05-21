export type Agency = {
  id: string;
  name?: string;
  slug?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string | null;
  [key: string]: any;
};

export type Client = {
  id: string;
  name?: string;
  agencyId?: string;
  [key: string]: any;
};

/** Campaign status values from backend (CampaignStatus enum). */
export type CampaignStatus =
  | 'draft'
  | 'planning_generated'
  | 'planning_editing'
  | 'planning_approved'
  | 'posts_generated'
  | 'posts_approved'
  | 'scheduled'
  | 'publishing'
  | 'completed'
  | 'cancelled';

/** Matches backend `CampaignResponse` (snake_case JSON). */
export type Campaign = {
  id: string;
  name: string;
  description?: string | null;
  language: string;
  client_id: string;
  status: CampaignStatus;
  ai_plan?: Record<string, unknown> | null;
  approved_at?: string | null;
  created_by: string;
  created_at: string;
  updated_at?: string | null;
};

/** Payload for POST /campaigns. Field names must match backend CampaignCreate schema. */
export type CreateCampaignPayload = {
  name: string;
  client_id: string;
  description?: string;
  language?: string; // backend expects "es" | "en" (lowercase)
};

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Turn FastAPI 422 detail array into a readable string for toasts. */
function formatValidationMessage(detail: unknown): string {
  if (!Array.isArray(detail)) return String(detail);
  return detail
    .map((item) => {
      if (item && typeof item === 'object' && 'msg' in item) {
        const loc = (item as { loc?: string[] }).loc;
        const field = loc?.filter(Boolean).join('. ');
        return field ? `${field}: ${(item as { msg: string }).msg}` : (item as { msg: string }).msg;
      }
      return String(item);
    })
    .filter(Boolean)
    .join('. ') || 'Validation failed';
}

// Base URL: set VITE_API_URL at build time for split hosts; same-origin VPS can omit it (uses /api).
const rawApiUrl = (
  (import.meta as any).env?.VITE_API_URL as string | undefined
)?.trim();

export const API_URL = (() => {
  if (rawApiUrl) return rawApiUrl.replace(/\/$/, '');
  if (import.meta.env.DEV) return 'http://127.0.0.1:8000/api';
  return '/api';
})();

/** Public GET /api/health — no auth; used for deployment / config checks (Milestone 4). */
export type ApiHealthConfiguration = {
  environment: string;
  debug: boolean;
  cors_wildcard: boolean;
  cors_includes_frontend_public_origin: boolean;
  database_configured: boolean;
  app_public_api_url_configured: boolean;
  app_public_api_url_https: boolean;
  frontend_public_url_configured: boolean;
  token_encryption_key_configured: boolean;
  meta_webhook_verify_token_configured: boolean;
  meta_webhook_signature_secret_configured: boolean;
  meta_webhook_endpoint_url: string | null;
  linkedin_oauth_app_configured: boolean;
  linkedin_oauth_redirect_uri_explicit: boolean;
  linkedin_oauth_callback_url: string | null;
  linkedin_oauth_redirect_mismatch_with_app_public: boolean;
  linkedin_api_version: string;
  instagram_oauth_app_configured: boolean;
  instagram_oauth_redirect_uri_explicit: boolean;
  instagram_oauth_callback_url: string | null;
  instagram_oauth_redirect_mismatch_with_app_public: boolean;
  instagram_fallback_image_configured: boolean;
  instagram_publish_test_mode: boolean;
  /** Long operator note when Instagram client id+secret set; empty when not configured. */
  instagram_external_users_guidance: string;
  ai_configured: boolean;
  publication_worker_poll_interval_seconds: number;
  publication_worker_batch_size: number;
  publication_worker_id_set: boolean;
  scheduler_worker_poll_interval_seconds: number;
};

export type ApiHealthResponse = {
  status: string;
  service: string;
  meta_webhook_verify_token_configured: boolean;
  configuration: ApiHealthConfiguration;
};

export const fetchApiHealth = async (): Promise<ApiHealthResponse> => {
  return apiFetch<ApiHealthResponse>('/health', undefined, { auth: false });
};

const getAccessToken = () =>
  localStorage.getItem('access_token') || localStorage.getItem('token');
const getRefreshToken = () => localStorage.getItem('refresh_token');

const clearTokens = () => {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('token');
};

/** One in-flight refresh for all parallel `apiFetch` callers (avoids refresh-token races + 401 spam). */
let refreshAccessTokenInFlight: Promise<string> | null = null;

async function refreshAccessTokenSingleFlight(): Promise<string> {
  if (refreshAccessTokenInFlight) {
    return refreshAccessTokenInFlight;
  }
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    throw new Error('No refresh token');
  }
  refreshAccessTokenInFlight = (async () => {
    try {
      const refreshRes = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!refreshRes.ok) {
        throw new Error('Failed to refresh token');
      }

      const refreshData = (await refreshRes.json()) as {
        access_token: string;
        refresh_token?: string;
      };

      const accessToken = refreshData.access_token;
      localStorage.setItem('access_token', accessToken);
      if (refreshData.refresh_token) {
        localStorage.setItem('refresh_token', refreshData.refresh_token);
      }
      localStorage.setItem('token', accessToken);
      return accessToken;
    } finally {
      refreshAccessTokenInFlight = null;
    }
  })();
  return refreshAccessTokenInFlight;
}

const apiFetch = async <T>(
  path: string,
  init?: RequestInit,
  options?: { auth?: boolean }
): Promise<T> => {
  const requireAuth = options?.auth !== false;
  let accessToken = getAccessToken();

  if (requireAuth && !accessToken) {
    throw new ApiError('Not authenticated', 401);
  }

  const doRequest = async (overrideToken?: string) => {
    const url = path.startsWith('http')
      ? path
      : `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;

    const isFormData =
      typeof FormData !== 'undefined' && init?.body != null && init.body instanceof FormData;
    const headers: HeadersInit = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    };

    const tokenToUse = overrideToken ?? accessToken;
    if (requireAuth && tokenToUse) {
      (headers as any).Authorization = `Bearer ${tokenToUse}`;
    }

    return fetch(url, {
      ...init,
      headers,
    });
  };

  let res = await doRequest();

  // Handle token refresh on 401 responses
  if (res.status === 401 && requireAuth) {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      try {
        const newAccess = await refreshAccessTokenSingleFlight();
        accessToken = newAccess;
        res = await doRequest(newAccess);
      } catch {
        clearTokens();
        window.location.href = '/login';
        throw new ApiError('Session expired', 401);
      }
    } else {
      clearTokens();
      window.location.href = '/login';
      throw new ApiError('Session expired', 401);
    }
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { message?: string; error?: string; detail?: unknown };
      if (data) {
        if (data.message) message = data.message;
        else if (data.error) message = data.error;
        else if (res.status === 422 && data.detail != null) message = formatValidationMessage(data.detail);
        else if (data.detail != null) message = Array.isArray(data.detail) ? formatValidationMessage(data.detail) : String(data.detail);
      }
    } catch {
      // ignore JSON parse errors
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
};

export const fetchMyAgency = async (): Promise<Agency> => {
  return apiFetch<Agency>('/agencies/me');
};

export type UpdateAgencyPayload = {
  name: string;
  slug?: string | null;
};

export const updateMyAgency = async (payload: UpdateAgencyPayload): Promise<Agency> => {
  return apiFetch<Agency>('/agencies/me', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
};

/** Current session user from GET /auth/me (sign-up / login email). */
export type AuthUser = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  tenant_id: string;
  created_at: string;
};

export const fetchCurrentUser = async (): Promise<AuthUser> => {
  return apiFetch<AuthUser>('/auth/me');
};

export type ChangePasswordPayload = {
  current_password: string;
  new_password: string;
};

export const changePassword = async (payload: ChangePasswordPayload): Promise<void> => {
  return apiFetch<void>('/auth/change-password', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
};

export const fetchClients = async (): Promise<Client[]> => {
  return apiFetch<Client[]>('/clients');
};

export type CreateClientPayload = {
  name: string;
  agency_id: string;
};

export const createClient = async (payload: CreateClientPayload): Promise<Client> => {
  return apiFetch<Client>('/clients', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export type UpdateClientPayload = {
  name: string;
};

export const updateClient = async (clientId: string, payload: UpdateClientPayload): Promise<Client> => {
  return apiFetch<Client>(`/clients/${encodeURIComponent(clientId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
};

/** Archive (soft delete) a client. Fails with 409 if the client has campaigns. */
export const archiveClient = async (clientId: string): Promise<Client> => {
  return apiFetch<Client>(`/clients/${encodeURIComponent(clientId)}`, {
    method: 'DELETE',
  });
};

export const fetchCampaigns = async (clientId: string): Promise<Campaign[]> => {
  return apiFetch<Campaign[]>(`/campaigns?client_id=${encodeURIComponent(clientId)}`);
};

export const createCampaign = async (payload: CreateCampaignPayload): Promise<Campaign> => {
  return apiFetch<Campaign>('/campaigns', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

/** Payload for PUT /campaigns/:id. All fields optional. */
export type UpdateCampaignPayload = {
  name?: string;
  description?: string;
  language?: 'es' | 'en';
};

export const updateCampaign = async (campaignId: string, payload: UpdateCampaignPayload): Promise<Campaign> => {
  return apiFetch<Campaign>(`/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
};

export const deleteCampaign = async (campaignId: string): Promise<void> => {
  return apiFetch<void>(`/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'DELETE',
  });
};

export type PostStatus =
  | 'generated'
  | 'draft'
  | 'edited'
  | 'ready_for_final_review'
  | 'approved_final'
  | 'scheduled'
  | 'publishing'
  | 'paused'
  | 'canceled'
  | 'approved'
  | 'published'
  | 'publish_failed';

export type PostMediaMode = 'text_only' | 'upload_image' | 'ai_image';

export type Post = {
  id: string;
  title: string;
  content: string;
  platform: 'facebook' | 'instagram' | 'twitter' | 'linkedin';
  scheduledDate: string;
  scheduled_date?: string;
  scheduled_time?: string;
  scheduled_at?: string;
  scheduling_window_id?: string | null;
  /** Optional internal note attached to this post's schedule. */
  scheduling_note?: string | null;
  week: 1 | 2 | 3 | 4;
  status: PostStatus;
  content_objective?: string | null;
  communication_objective?: string | null;
  hashtags?: string;
  link?: string;
  /** Per-post destination override; absent uses campaign default for this platform. */
  social_account_id?: string | null;
  /** Server `metadata` JSON: media_mode, image_url, etc. */
  extra_data?: Record<string, unknown> | null;
  /** First-class media fields (mirror JSON when synced). */
  media_mode?: PostMediaMode | null;
  image_url?: string | null;
  ai_image_prompt?: string | null;
  selected_post_image_candidate_id?: string | null;
  image_generation_status?: string | null;
  final_media_source?: string | null;
};

/** Stored generation config returned with the plan (audit/debugging, prefill on regenerate). */
export type GenerationConfigStored = Record<string, unknown>;

export type MonthlyPlan = {
  id: string;
  campaignId: string;
  campaign_id?: string;
  month?: string;
  posts: Post[];
  approved: boolean;
  /** Config used to generate this plan; set when plan is created/regenerated. */
  generation_config?: GenerationConfigStored | null;
  total_posts?: number | null;
  distribution_json?: number[] | null;
};

/** Per-channel config for generate-plan (backend accepts this or legacy channels string[]). */
export type ChannelConfig = {
  name: 'linkedin' | 'instagram';
  posts_per_week: number;
};

/** Optional body for POST generate-plan. All fields optional; backend applies defaults. */
export type GeneratePlanConfig = {
  /** Legacy: single posts_per_week; prefer channels with posts_per_week per channel */
  posts_per_week?: number;
  /** List of channel names (legacy) or per-channel config */
  channels?: ('linkedin' | 'instagram')[] | ChannelConfig[];
  distribution_strategy?: 'balanced' | 'linkedin_priority' | 'instagram_priority';
  campaign_goal_mix?: string[];
  /** mixed = use campaign_goal_mix; by_day = use objective_by_day; by_post = use objective_by_post */
  objective_mode?: 'mixed' | 'by_day' | 'by_post';
  /** Day name -> objective (keys: monday..sunday). Required when objective_mode=by_day */
  objective_by_day?: Record<string, string>;
  /** Objectives in slot order; cycles if shorter than total posts. Required when objective_mode=by_post */
  objective_by_post?: string[];
  content_variation?: boolean;
  language?: 'es' | 'en';
  content_length?: 'short' | 'medium' | 'long';
  call_to_action_required?: boolean;
  /** When true, backend generates an AI image per post (requires AI_API_KEY + APP_PUBLIC_API_URL). */
  include_ai_images?: boolean;
  /** When include_ai_images, how many image options to generate per post (1–3). Default 1. */
  ai_image_variants_per_post?: number;
};

/** Upper bound for `ai_image_variants_per_post` in generate-plan (UI + client timeout math). */
export const AI_IMAGE_VARIANTS_PER_POST_MAX = 3;

/** Allowed content objectives for by_day / by_post */
export const CONTENT_OBJECTIVES = [
  'lead_generation',
  'education',
  'product_promotion',
  'brand_authority',
  'conversion',
  'positioning',
] as const;
export type ContentObjective = (typeof CONTENT_OBJECTIVES)[number];

/** Response from POST generate-plan: campaign + plan with posts */
export type GeneratePlanResponse = {
  campaign: Campaign;
  plan: MonthlyPlan;
  /** Debug: "openai" | "mock" — backend used AI or fallback; frontend can ignore */
  generation_mode?: 'openai' | 'mock';
};

/** Base timeout for generate-plan (ms). Extended when generating per-post AI images. */
const GENERATE_PLAN_TIMEOUT_MS = 180_000;
const GENERATE_PLAN_PER_IMAGE_MS = 45_000;
const GENERATE_PLAN_TIMEOUT_MAX_MS = 900_000;

export const generatePlan = async (
  campaignId: string,
  config?: GeneratePlanConfig | null
): Promise<GeneratePlanResponse> => {
  const requestConfig =
    config && config.include_ai_images === true
      ? {
          ...config,
          ai_image_variants_per_post: Math.min(
            AI_IMAGE_VARIANTS_PER_POST_MAX,
            Math.max(1, Math.floor(Number(config.ai_image_variants_per_post) || 1))
          ),
        }
      : config;
  const estimatedPosts =
    requestConfig?.channels && requestConfig.channels.length > 0
      ? typeof requestConfig.channels[0] === 'object'
        ? (requestConfig.channels as ChannelConfig[]).reduce((s, c) => s + (c.posts_per_week ?? 1), 0) * 4
        : (requestConfig.channels as string[]).length * (requestConfig.posts_per_week ?? 4) * 4
      : 32;
  const variantsPerPost =
    requestConfig?.include_ai_images === true
      ? Math.min(
          AI_IMAGE_VARIANTS_PER_POST_MAX,
          Math.max(1, Math.floor(Number(requestConfig.ai_image_variants_per_post) || 1))
        )
      : 1;
  const timeoutMs =
    requestConfig?.include_ai_images === true
      ? Math.min(
          GENERATE_PLAN_TIMEOUT_MAX_MS,
          GENERATE_PLAN_TIMEOUT_MS + estimatedPosts * GENERATE_PLAN_PER_IMAGE_MS * variantsPerPost
        )
      : GENERATE_PLAN_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await apiFetch<GeneratePlanResponse>(
      `/campaigns/${encodeURIComponent(campaignId)}/generate-plan`,
      {
        method: 'POST',
        signal: controller.signal,
        ...(requestConfig ? { body: JSON.stringify(requestConfig) } : {}),
      }
    );
  } finally {
    clearTimeout(timeoutId);
  }
};

/** GET plan response: plan is null when no monthly plan exists yet */
export type GetPlanResponse = {
  plan: MonthlyPlan | null;
};

function normalizePlan(plan: MonthlyPlan | null, campaignId: string): MonthlyPlan | null {
  if (!plan) return null;
  const raw = plan as any;
  return {
    ...plan,
    campaignId: raw.campaign_id ?? plan.campaignId ?? campaignId,
    generation_config: raw.generation_config ?? plan.generation_config ?? null,
    total_posts: raw.total_posts ?? plan.total_posts ?? null,
    distribution_json: raw.distribution_json ?? plan.distribution_json ?? null,
    posts: (plan.posts || []).map((p: any) => {
      const raw = p as Record<string, unknown>;
      return {
        ...p,
        week: (p.week_number ?? p.week ?? 1) as 1 | 2 | 3 | 4,
        social_account_id: p.social_account_id ?? undefined,
        content_objective: p.content_objective ?? undefined,
        communication_objective: p.communication_objective ?? undefined,
        extra_data:
          p.extra_data != null && typeof p.extra_data === 'object'
            ? (p.extra_data as Record<string, unknown>)
            : undefined,
        media_mode: parsePostMediaModeFromRaw(raw),
        image_url: parsePostImageUrlFromRaw(raw),
        ai_image_prompt: parsePostAiPromptFromRaw(raw),
        selected_post_image_candidate_id:
          p.selected_post_image_candidate_id != null
            ? String(p.selected_post_image_candidate_id)
            : undefined,
        image_generation_status:
          p.image_generation_status != null ? String(p.image_generation_status) : undefined,
        final_media_source: p.final_media_source != null ? String(p.final_media_source) : undefined,
      };
    }),
  };
}

export const fetchPlan = async (campaignId: string): Promise<MonthlyPlan | null> => {
  try {
    const res = await apiFetch<GetPlanResponse>(`/campaigns/${encodeURIComponent(campaignId)}/plan`);
    return normalizePlan(res.plan ?? null, campaignId);
  } catch (e: unknown) {
    // 404 = no plan yet (e.g. legacy backend or wrong route); treat as empty state so page is not broken
    const status = (e as { status?: number })?.status;
    if (status === 404) return null;
    throw e;
  }
};

export type UpdatePostPayload = {
  title?: string;
  content?: string;
  hashtags?: string;
  link?: string;
  /** Send null to clear override and use campaign default for this platform. */
  social_account_id?: string | null;
  media_mode?: PostMediaMode;
};

function parsePostMediaModeFromRaw(raw: Record<string, unknown>): PostMediaMode | undefined {
  const m = raw.media_mode;
  if (m === 'text_only' || m === 'upload_image' || m === 'ai_image') return m;
  const ed = raw.extra_data;
  if (ed != null && typeof ed === 'object') {
    const mm = (ed as Record<string, unknown>).media_mode;
    if (mm === 'text_only' || mm === 'upload_image' || mm === 'ai_image') return mm;
  }
  return undefined;
}

function parsePostImageUrlFromRaw(raw: Record<string, unknown>): string | undefined {
  if (raw.image_url != null && String(raw.image_url).trim()) return String(raw.image_url).trim();
  const ed = raw.extra_data;
  if (ed != null && typeof ed === 'object') {
    const u = (ed as Record<string, unknown>).image_url;
    if (typeof u === 'string' && u.trim()) return u.trim();
  }
  return undefined;
}

function parsePostAiPromptFromRaw(raw: Record<string, unknown>): string | undefined {
  if (raw.ai_image_prompt != null && String(raw.ai_image_prompt).trim()) return String(raw.ai_image_prompt).trim();
  const ed = raw.extra_data;
  if (ed != null && typeof ed === 'object') {
    const p = (ed as Record<string, unknown>).ai_image_prompt;
    if (typeof p === 'string' && p.trim()) return p.trim();
  }
  return undefined;
}

/** Normalize API post (snake_case) to frontend Post shape so week filter and display work. */
function normalizePost(raw: Record<string, unknown>): Post {
  const week = (raw.week_number ?? raw.week ?? 1) as 1 | 2 | 3 | 4;
  const scheduledAt = raw.scheduled_at ?? raw.scheduledDate;
  const scheduledAtStr =
    scheduledAt != null
      ? typeof scheduledAt === 'string'
        ? scheduledAt
        : (scheduledAt as Date)?.toISOString?.() ?? ''
      : '';
  return {
    id: String(raw.id),
    title: raw.title != null ? String(raw.title) : '',
    content: raw.content != null ? String(raw.content) : '',
    platform: (raw.platform as Post['platform']) ?? 'linkedin',
    scheduledDate: scheduledAtStr,
    scheduled_date: raw.scheduled_date != null ? String(raw.scheduled_date) : undefined,
    scheduled_time: raw.scheduled_time != null ? String(raw.scheduled_time) : undefined,
    scheduled_at: raw.scheduled_at != null ? String(raw.scheduled_at) : undefined,
    scheduling_window_id: raw.scheduling_window_id != null ? String(raw.scheduling_window_id) : undefined,
    scheduling_note:
      raw.scheduling_note != null
        ? typeof raw.scheduling_note === 'string'
          ? raw.scheduling_note
          : String(raw.scheduling_note)
        : undefined,
    week,
    status: (raw.status as Post['status']) ?? 'edited',
    content_objective:
      raw.content_objective != null ? String(raw.content_objective) : undefined,
    communication_objective:
      raw.communication_objective != null ? String(raw.communication_objective) : undefined,
    hashtags: raw.hashtags != null ? String(raw.hashtags) : undefined,
    link: raw.link != null ? String(raw.link) : undefined,
    social_account_id:
      raw.social_account_id != null && raw.social_account_id !== ''
        ? String(raw.social_account_id)
        : raw.social_account_id === null
          ? null
          : undefined,
    extra_data:
      raw.extra_data != null && typeof raw.extra_data === 'object'
        ? (raw.extra_data as Record<string, unknown>)
        : undefined,
    media_mode: parsePostMediaModeFromRaw(raw),
    image_url: parsePostImageUrlFromRaw(raw),
    ai_image_prompt: parsePostAiPromptFromRaw(raw),
    selected_post_image_candidate_id:
      raw.selected_post_image_candidate_id != null
        ? String(raw.selected_post_image_candidate_id)
        : undefined,
    image_generation_status:
      raw.image_generation_status != null ? String(raw.image_generation_status) : undefined,
    final_media_source: raw.final_media_source != null ? String(raw.final_media_source) : undefined,
  };
}

export const updatePost = async (postId: string, payload: UpdatePostPayload): Promise<Post> => {
  const raw = await apiFetch<Record<string, unknown>>(`/posts/${encodeURIComponent(postId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return normalizePost(raw);
};

export const uploadPostMedia = async (postId: string, file: File): Promise<Post> => {
  const form = new FormData();
  form.append('file', file);
  const raw = await apiFetch<Record<string, unknown>>(
    `/posts/${encodeURIComponent(postId)}/media-upload`,
    {
      method: 'POST',
      body: form,
    }
  );
  return normalizePost(raw);
};

export type PostAiImageRegenerateMode = 'replace_all' | 'append' | 'replace_selected';

export type GeneratePostAiImageParams = {
  prompt?: string | null;
  mode?: PostAiImageRegenerateMode;
  selectedIndex?: number;
  /** How many images to generate in one request (replace_all / append). Backend 1–5. */
  candidateCount?: number;
};

export const generatePostAiImage = async (
  postId: string,
  params?: GeneratePostAiImageParams | null
): Promise<Post> => {
  const body: Record<string, unknown> = {
    prompt: params?.prompt != null ? String(params.prompt).trim() || null : null,
    mode: params?.mode ?? 'replace_all',
  };
  if (params?.selectedIndex != null) body.selected_index = params.selectedIndex;
  if (params?.candidateCount != null) {
    const n = Math.floor(Number(params.candidateCount));
    if (Number.isFinite(n)) body.candidate_count = Math.min(5, Math.max(1, n));
  }
  const raw = await apiFetch<Record<string, unknown>>(
    `/posts/${encodeURIComponent(postId)}/ai-image`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  return normalizePost(raw);
};

export const selectPostAiImageVariant = async (
  postId: string,
  selectedIndex: number
): Promise<Post> => {
  const raw = await apiFetch<Record<string, unknown>>(
    `/posts/${encodeURIComponent(postId)}/ai-image/selection`,
    {
      method: 'PUT',
      body: JSON.stringify({ selected_index: selectedIndex }),
    }
  );
  return normalizePost(raw);
};

export const approvePlan = async (campaignId: string): Promise<{ campaign: Campaign; posts: Post[] }> => {
  return apiFetch<{ campaign: Campaign; posts: Post[] }>(
    `/campaigns/${encodeURIComponent(campaignId)}/approve-plan`,
    { method: 'POST' }
  );
};

/** Remove current planning and posts; campaign returns to draft. Not allowed when scheduled/published. */
export const resetPlan = async (campaignId: string): Promise<Campaign> => {
  return apiFetch<Campaign>(`/campaigns/${encodeURIComponent(campaignId)}/reset-plan`, {
    method: 'POST',
  });
};

// --- Schedule-auto & calendar (Milestone 3) ---
/** Browser IANA zone for scheduling payloads (falls back to UTC). */
export function getBrowserIanaTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export type ScheduleItem = {
  post_id: string;
  platform?: string | null;
  title?: string | null;
  status: string;
  scheduled_at: string;
  scheduled_date?: string | null;
  day_of_week?: string | null;
};

export type ScheduleByDate = {
  date: string;
  posts: ScheduleItem[];
};

export type ScheduleByWeek = {
  week: number;
  by_date: ScheduleByDate[];
};

export type ScheduleAutoResponse = {
  campaign_id: string;
  assigned_count: number;
  plan_start_date?: string | null;
  by_week: ScheduleByWeek[];
  by_date: ScheduleByDate[];
};

export type ScheduleAutoBody = {
  plan_start_date?: string | null;
  /** IANA zone for publication windows and slot dates; defaults to browser zone. */
  time_zone?: string | null;
};

export const scheduleAuto = async (
  campaignId: string,
  opts?: ScheduleAutoBody | null
): Promise<ScheduleAutoResponse> => {
  const body: Record<string, unknown> = {
    time_zone: opts?.time_zone ?? getBrowserIanaTimeZone(),
  };
  if (opts?.plan_start_date) {
    body.plan_start_date = opts.plan_start_date;
  }
  return apiFetch<ScheduleAutoResponse>(
    `/campaigns/${encodeURIComponent(campaignId)}/schedule-auto`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
};

export type PublicationWindow = {
  id: string;
  campaign_id: string;
  platform: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  priority: number;
  is_active: boolean;
  created_at?: string | null;
};

export type PublicationWindowCreate = {
  platform: 'linkedin' | 'instagram';
  day_of_week: string;
  start_time: string;
  end_time: string;
  priority?: number;
  is_active?: boolean;
};

export const fetchPublicationWindows = async (
  campaignId: string
): Promise<PublicationWindow[]> => {
  const raw = await apiFetch<unknown[]>(
    `/campaigns/${encodeURIComponent(campaignId)}/publication-windows`
  );
  return (raw || []).map((w: any) => ({
    id: w.id,
    campaign_id: w.campaign_id,
    platform: w.platform ?? 'linkedin',
    day_of_week: w.day_of_week ?? 'monday',
    start_time: typeof w.start_time === 'string' ? w.start_time : '09:00:00',
    end_time: typeof w.end_time === 'string' ? w.end_time : '17:00:00',
    priority: w.priority ?? 1,
    is_active: w.is_active !== false,
    created_at: w.created_at,
  }));
};

export const savePublicationWindows = async (
  campaignId: string,
  windows: PublicationWindowCreate[]
): Promise<PublicationWindow[]> => {
  const raw = await apiFetch<unknown[]>(
    `/campaigns/${encodeURIComponent(campaignId)}/publication-windows`,
    {
      method: 'POST',
      body: JSON.stringify({ windows }),
    }
  );
  return (raw || []).map((w: any) => ({
    id: w.id,
    campaign_id: w.campaign_id,
    platform: w.platform ?? 'linkedin',
    day_of_week: w.day_of_week ?? 'monday',
    start_time: typeof w.start_time === 'string' ? w.start_time : '09:00:00',
    end_time: typeof w.end_time === 'string' ? w.end_time : '17:00:00',
    priority: w.priority ?? 1,
    is_active: w.is_active !== false,
    created_at: w.created_at,
  }));
};

export type CalendarPostItem = {
  post_id: string;
  platform?: string | null;
  title?: string | null;
  status: string;
  week_number: number;
  scheduled_at?: string | null;
  scheduled_date?: string | null;
  /** Wall-clock time on scheduled_date (HH:MM:SS), same interpretation as scheduling time_zone. */
  scheduled_time?: string | null;
  /** Optional internal note stored with this scheduled post. */
  scheduling_note?: string | null;
  client_name?: string | null;
  campaign_name?: string | null;
};

export type CalendarByDate = {
  date: string;
  posts: CalendarPostItem[];
};

export type CalendarByWeek = {
  week: number;
  by_date: CalendarByDate[];
};

export type CampaignCalendarResponse = {
  campaign_id: string;
  campaign_name?: string | null;
  client_name?: string | null;
  by_week: CalendarByWeek[];
  by_date: CalendarByDate[];
};

export const fetchCampaignCalendar = async (
  campaignId: string
): Promise<CampaignCalendarResponse> => {
  return apiFetch<CampaignCalendarResponse>(
    `/campaigns/${encodeURIComponent(campaignId)}/calendar`
  );
};

export type PostSchedulePayload = {
  scheduled_date: string; // YYYY-MM-DD
  scheduled_time: string; // HH:mm or HH:mm:ss
  scheduling_note?: string | null;
  /** IANA zone for date+time wall clock; defaults to browser zone. */
  time_zone?: string | null;
};

export const schedulePost = async (
  postId: string,
  payload: PostSchedulePayload
): Promise<Post> => {
  const body: Record<string, unknown> = {
    scheduled_date: payload.scheduled_date,
    scheduled_time: payload.scheduled_time,
    time_zone: payload.time_zone ?? getBrowserIanaTimeZone(),
  };
  // Only send scheduling_note when explicitly provided so we don't erase existing notes unintentionally
  if (Object.prototype.hasOwnProperty.call(payload, 'scheduling_note')) {
    body.scheduling_note = payload.scheduling_note ?? null;
  }

  const raw = await apiFetch<Record<string, unknown>>(
    `/posts/${encodeURIComponent(postId)}/schedule`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    }
  );
  return normalizePost(raw);
};

// --- Milestone 4: Social accounts & publishing ---

export type SocialPlatform = 'linkedin' | 'instagram';

export type SocialAccount = {
  id: string;
  client_id: string | null;
  platform: SocialPlatform | string;
  account_name: string;
  account_id?: string | null;
  is_active: boolean;
  disconnected_at?: string | null;
  created_at: string;
};

export type SocialAccountCreatePayload = {
  client_id: string;
  platform: SocialPlatform;
  account_name: string;
  access_token: string;
  refresh_token?: string | null;
  account_id?: string | null;
  metadata?: Record<string, unknown> | null;
};

/** Accounts linked to a single client (Checkpoint 3 — server-enforced scope). */
export const fetchSocialAccounts = async (clientId: string): Promise<SocialAccount[]> => {
  const q = `?client_id=${encodeURIComponent(clientId)}`;
  return apiFetch<SocialAccount[]>(`/social/accounts${q}`);
};

/**
 * Unassigned accounts + accounts linked to other clients in the tenant (for “link to this client”).
 */
export const fetchSocialLinkWorkspace = async (forClientId: string): Promise<SocialAccount[]> => {
  const q = `?link_workspace_for_client=${encodeURIComponent(forClientId)}`;
  return apiFetch<SocialAccount[]>(`/social/accounts${q}`);
};

export const createSocialAccount = async (payload: SocialAccountCreatePayload): Promise<SocialAccount> => {
  return apiFetch<SocialAccount>('/social/accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

/** Reuse a tenant social account for a client (or move it from another client). */
export const assignSocialAccountToClient = async (
  accountId: string,
  clientId: string
): Promise<SocialAccount> => {
  return apiFetch<SocialAccount>(`/social/accounts/${encodeURIComponent(accountId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ client_id: clientId }),
  });
};

export const deleteSocialAccount = async (accountId: string): Promise<void> => {
  await apiFetch<void>(`/social/accounts/${encodeURIComponent(accountId)}`, {
    method: 'DELETE',
  });
};

/** Meta “Instagram Business Login” — returns Facebook OAuth URL to assign to window.location. */
export const getInstagramOAuthAuthorizationUrl = async (clientId: string): Promise<string> => {
  const res = await apiFetch<{ authorization_url: string }>('/oauth/instagram/authorization-url', {
    method: 'POST',
    body: JSON.stringify({ client_id: clientId }),
  });
  return res.authorization_url;
};

export const getLinkedInOAuthAuthorizationUrl = async (clientId: string): Promise<string> => {
  const res = await apiFetch<{ authorization_url: string }>('/oauth/linkedin/authorization-url', {
    method: 'POST',
    body: JSON.stringify({ client_id: clientId }),
  });
  return res.authorization_url;
};

export type CampaignDestinationAccountItem = {
  social_account_id: string;
  platform: SocialPlatform;
  is_default_for_platform: boolean;
};

export type CampaignPublishingAccount = {
  id: string;
  campaign_id: string;
  social_account_id: string;
  platform: string;
  is_default_for_platform: boolean;
};

export const fetchCampaignPublishingAccounts = async (
  campaignId: string
): Promise<CampaignPublishingAccount[]> => {
  return apiFetch<CampaignPublishingAccount[]>(
    `/campaigns/${encodeURIComponent(campaignId)}/publishing-accounts`
  );
};

export const putCampaignPublishingAccounts = async (
  campaignId: string,
  accounts: CampaignDestinationAccountItem[]
): Promise<CampaignPublishingAccount[]> => {
  return apiFetch<CampaignPublishingAccount[]>(
    `/campaigns/${encodeURIComponent(campaignId)}/publishing-accounts`,
    {
      method: 'PUT',
      body: JSON.stringify({ accounts }),
    }
  );
};

export type MaterializePublicationsResponse = {
  campaign_id: string;
  created: number;
  skipped: number;
  task_ids: string[];
  skip_reasons: string[];
};

export const materializeCampaignPublications = async (
  campaignId: string
): Promise<MaterializePublicationsResponse> => {
  return apiFetch<MaterializePublicationsResponse>(
    `/campaigns/${encodeURIComponent(campaignId)}/publications/materialize`,
    { method: 'POST' }
  );
};

export type PublicationSummary = {
  campaign_id: string;
  by_status: Record<string, number>;
  next_run_at?: string | null;
};

export const fetchPublicationSummary = async (campaignId: string): Promise<PublicationSummary> => {
  return apiFetch<PublicationSummary>(
    `/campaigns/${encodeURIComponent(campaignId)}/publications/summary`
  );
};

export type PublicationTaskStatus =
  | 'pending'
  | 'queued'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'paused'
  | 'cancelled';

export type PublicationTask = {
  id: string;
  campaign_id: string;
  post_id: string;
  social_account_id: string;
  scheduled_at: string;
  run_after?: string | null;
  status: PublicationTaskStatus | string;
  attempt_count: number;
  max_attempts: number;
  last_error_code?: string | null;
  last_error_message?: string | null;
  external_publication_id?: string | null;
  created_at?: string | null;
  completed_at?: string | null;
};

export const fetchPublicationTasks = async (campaignId: string): Promise<PublicationTask[]> => {
  return apiFetch<PublicationTask[]>(
    `/campaigns/${encodeURIComponent(campaignId)}/publications/tasks`
  );
};

export const pausePublicationTask = async (taskId: string): Promise<PublicationTask> => {
  return apiFetch<PublicationTask>(`/publication-tasks/${encodeURIComponent(taskId)}/pause`, {
    method: 'POST',
  });
};

export const cancelPublicationTask = async (taskId: string): Promise<PublicationTask> => {
  return apiFetch<PublicationTask>(`/publication-tasks/${encodeURIComponent(taskId)}/cancel`, {
    method: 'POST',
  });
};

export const retryPublicationTask = async (taskId: string): Promise<PublicationTask> => {
  return apiFetch<PublicationTask>(`/publication-tasks/${encodeURIComponent(taskId)}/retry`, {
    method: 'POST',
  });
};

export type PublicationTaskLogSummary = {
  campaign_id: string;
  client_id?: string | null;
  post_id: string;
  post_title?: string | null;
  platform?: string | null;
  social_account_id: string;
  social_account_label?: string | null;
  scheduled_at: string;
};

export type PublicationExecutionLog = {
  id: string;
  attempt_number: number;
  started_at: string;
  finished_at?: string | null;
  http_status?: string | number | null;
  external_publication_id?: string | null;
  error_code?: string | null;
  error_detail?: string | null;
  audit_context?: Record<string, unknown> | null;
  result?: string | null;
};

export type PublishingStatusHistory = {
  id: string;
  from_status?: string | null;
  to_status: string;
  reason?: string | null;
  actor_type: string;
  actor_user_id?: string | null;
  extra_data?: Record<string, unknown> | null;
  created_at?: string | null;
};

export type TaskLogsResponse = {
  task_id: string;
  task_summary: PublicationTaskLogSummary;
  executions: PublicationExecutionLog[];
  history: PublishingStatusHistory[];
};

export type PostPublicationExecutionsResponse = {
  post_id: string;
  executions: PublicationExecutionLog[];
};

export const fetchPublicationTaskLogs = async (taskId: string): Promise<TaskLogsResponse> => {
  return apiFetch<TaskLogsResponse>(`/publication-tasks/${encodeURIComponent(taskId)}/logs`);
};

export const fetchPostPublicationExecutions = async (
  postId: string
): Promise<PostPublicationExecutionsResponse> => {
  return apiFetch<PostPublicationExecutionsResponse>(
    `/posts/${encodeURIComponent(postId)}/publication-executions`
  );
};
