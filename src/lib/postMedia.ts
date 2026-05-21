import type { Post, PostMediaMode } from '@/services/api';

/** Default server max (see backend `POST_MEDIA_MAX_BYTES`, typically 8 MiB). */
export const POST_UPLOAD_MAX_BYTES = 8_388_608;

function sniffImageMimeFromHead(buf: ArrayBuffer): string | null {
  const u = new Uint8Array(buf);
  if (u.length < 3) return null;
  if (u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return 'image/jpeg';
  if (
    u.length >= 8 &&
    u[0] === 0x89 &&
    u[1] === 0x50 &&
    u[2] === 0x4e &&
    u[3] === 0x47 &&
    u[4] === 0x0d &&
    u[5] === 0x0a &&
    u[6] === 0x1a &&
    u[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    u.length >= 12 &&
    u[0] === 0x52 &&
    u[1] === 0x49 &&
    u[2] === 0x46 &&
    u[3] === 0x46 &&
    u[8] === 0x57 &&
    u[9] === 0x45 &&
    u[10] === 0x42 &&
    u[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Client-side checks before POST /posts/:id/media-upload (size + magic bytes).
 * Returns an i18n key for toast, or null if OK.
 */
export async function validatePlanningPostImageFile(
  file: File
): Promise<'postMediaUploadInvalidType' | 'postMediaUploadTooLarge' | null> {
  if (file.size > POST_UPLOAD_MAX_BYTES) return 'postMediaUploadTooLarge';
  if (file.size <= 0) return 'postMediaUploadInvalidType';
  const head = await file.slice(0, 32).arrayBuffer();
  if (!sniffImageMimeFromHead(head)) return 'postMediaUploadInvalidType';
  return null;
}

/** Resolve media mode from first-class API fields or legacy `extra_data`. */
export function readMediaModeFromPost(post: Post): PostMediaMode {
  const top = post.media_mode;
  if (top === 'upload_image' || top === 'ai_image' || top === 'text_only') return top;
  const ex = post.extra_data;
  if (!ex || typeof ex !== 'object') return 'text_only';
  const m = (ex as Record<string, unknown>).media_mode;
  if (m === 'upload_image' || m === 'ai_image' || m === 'text_only') return m;
  return 'text_only';
}

/** Public image URL for preview (API column or JSON). */
export function getPostImagePreviewUrl(post: Post): string | undefined {
  if (typeof post.image_url === 'string' && post.image_url.trim()) return post.image_url.trim();
  const ex = post.extra_data?.image_url;
  if (typeof ex === 'string' && ex.trim()) return ex.trim();
  return undefined;
}

export type PostAiImageVariant = { media_storage_token: string; image_url: string };

/** Parsed `ai_image_variants` from post metadata; empty if none (legacy single-image posts are not listed here). */
export function listPostAiImageVariants(post: Post): PostAiImageVariant[] {
  const ex = post.extra_data;
  if (!ex || typeof ex !== 'object') return [];
  const raw = (ex as Record<string, unknown>).ai_image_variants;
  if (!Array.isArray(raw)) return [];
  const out: PostAiImageVariant[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const tok = typeof o.media_storage_token === 'string' ? o.media_storage_token.trim() : '';
    const url = typeof o.image_url === 'string' ? o.image_url.trim() : '';
    if (tok && url) out.push({ media_storage_token: tok, image_url: url });
  }
  return out;
}

export function getPostAiImageSelectedIndex(post: Post, variantCount: number): number {
  if (variantCount <= 0) return 0;
  const ex = post.extra_data;
  if (!ex || typeof ex !== 'object') return 0;
  const idx = (ex as Record<string, unknown>).ai_image_selected_index;
  if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < variantCount) return idx;
  return 0;
}
