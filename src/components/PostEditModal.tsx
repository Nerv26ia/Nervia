import { useState, useEffect, useMemo, useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useApp } from '@/contexts/AppContext';
import { useTranslation } from '@/lib/i18n';
import {
  updatePost,
  schedulePost,
  fetchPostPublicationExecutions,
  uploadPostMedia,
  generatePostAiImage,
  selectPostAiImageVariant,
  type Post,
  type PostMediaMode,
  type UpdatePostPayload,
  type CampaignPublishingAccount,
  type SocialAccount,
} from '@/services/api';
import {
  getPostImagePreviewUrl,
  getPostAiImageSelectedIndex,
  listPostAiImageVariants,
  readMediaModeFromPost,
  validatePlanningPostImageFile,
} from '@/lib/postMedia';
import {
  formatLocalDateTimeFromApi,
  localDateInputFromApi,
  localTimeInputFromApi,
  localeTagFromLanguage,
  parseUtcInstantFromApi,
} from '@/lib/dateTime';
import { Loader2, CalendarClock, ScrollText, ImageIcon, Sparkles, Upload } from 'lucide-react';
import { toast } from 'sonner';

const DEFAULT_DESTINATION_VALUE = '__campaign_default__';

type PostEditModalProps = {
  post: Post | null;
  postIndex?: number;
  open: boolean;
  onClose: () => void;
  onSave: (post: Post) => void;
  onScheduleSuccess?: () => void;
  /** Client whose connected accounts may be selected as destinations. */
  clientId?: string;
  publishingAccounts?: CampaignPublishingAccount[];
  socialAccounts?: SocialAccount[];
};

function formatScheduled(
  at?: string | null,
  date?: string | null,
  time?: string | null,
  localeTag: string = 'es-MX',
): string {
  if (at) {
    const d = parseUtcInstantFromApi(at);
    if (d) {
      return d.toLocaleString(localeTag, { dateStyle: 'short', timeStyle: 'short' });
    }
    return at;
  }
  if (date && time) return `${date} ${time.slice(0, 5)}`;
  return '—';
}

/** Normalize to YYYY-MM-DD for <input type="date">. Uses local calendar date for UTC instants from API. */
function toDateInputValue(value?: string | null): string {
  const fallbackToday = () => {
    const today = new Date();
    const y = today.getFullYear();
    const mo = String(today.getMonth() + 1).padStart(2, '0');
    const dy = String(today.getDate()).padStart(2, '0');
    return `${y}-${mo}-${dy}`;
  };
  if (!value?.trim()) return fallbackToday();
  const trimmed = value.trim();
  // Planner sends literal calendar date without clock — keep as-is.
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const localFromUtc = localDateInputFromApi(trimmed);
  if (localFromUtc) return localFromUtc;
  try {
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      const mo = String(d.getMonth() + 1).padStart(2, '0');
      const dy = String(d.getDate()).padStart(2, '0');
      return `${y}-${mo}-${dy}`;
    }
  } catch {
    /* ignore */
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  return fallbackToday();
}

/** Normalize to HH:MM (24h) for <input type="time">. Uses local clock for UTC instants from API. */
function toTimeInputValue(value?: string | null): string {
  if (!value?.trim()) return '09:00';
  const trimmed = value.trim();
  const localFromUtc = localTimeInputFromApi(trimmed);
  if (localFromUtc) return localFromUtc;
  if (/^\d{1,2}:\d{2}(:\d{2})?(\s*[AaPp][Mm])?$/.test(trimmed)) {
    const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
    if (match) {
      let h = parseInt(match[1], 10);
      const m = match[2];
      if (/[Pp][Mm]/.test(trimmed) && h < 12) h += 12;
      if (/[Aa][Mm]/.test(trimmed) && h === 12) h = 0;
      return `${String(h).padStart(2, '0')}:${m}`;
    }
  }
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) return trimmed.slice(0, 5);
  return '09:00';
}

const PostEditModal = ({
  post,
  postIndex = 1,
  open,
  onClose,
  onSave,
  onScheduleSuccess,
  clientId = '',
  publishingAccounts = [],
  socialAccounts = [],
}: PostEditModalProps) => {
  const { language } = useApp();
  const t = useTranslation(language);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [link, setLink] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [selectedDestination, setSelectedDestination] = useState<string>(DEFAULT_DESTINATION_VALUE);
  const [mediaMode, setMediaMode] = useState<PostMediaMode>('text_only');
  const [aiPrompt, setAiPrompt] = useState('');
  /** How many images to request per replace_all / append (UI max 3; API allows up to 5). */
  const [aiCandidateBatchCount, setAiCandidateBatchCount] = useState(3);
  const [replaceAllDialogOpen, setReplaceAllDialogOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [aiImageError, setAiImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevOpenRef = useRef(false);

  const canReschedule =
    post?.status === 'approved_final' || post?.status === 'scheduled';
  // After approve: content locked, schedule editable. Before approve: content editable, schedule locked.
  const contentLocked = post?.status === 'approved_final' || post?.status === 'scheduled';
  const scheduleLocked = !canReschedule;

  const postPlatform = String(post?.platform || '').toLowerCase();
  const destinationEligible =
    !!post && !!clientId && (postPlatform === 'linkedin' || postPlatform === 'instagram');

  /** Defense in depth: never treat another client's accounts as selectable destinations. */
  const clientScopedSocialAccounts = useMemo(
    () =>
      !clientId
        ? []
        : socialAccounts.filter(
            (a) => a.client_id != null && String(a.client_id) === String(clientId)
          ),
    [socialAccounts, clientId]
  );

  const platformSocialAccounts = useMemo(
    () =>
      clientScopedSocialAccounts.filter(
        (a) => String(a.platform).toLowerCase() === postPlatform
      ),
    [clientScopedSocialAccounts, postPlatform]
  );

  const destinationReadOnlySummary = useMemo(() => {
    if (!post || !destinationEligible) return '';
    const byId = new Map(clientScopedSocialAccounts.map((a) => [a.id, a]));
    if (post.social_account_id) {
      const acc = byId.get(post.social_account_id);
      if (!acc) {
        return t('postDestinationMissing');
      }
      const name = acc.account_name;
      return t('postDestinationLineOverride').replace('{name}', name);
    }
    const def = publishingAccounts.find((r) => r.platform === postPlatform && r.is_default_for_platform);
    if (def) {
      const acc = byId.get(def.social_account_id);
      const name = acc?.account_name ?? t('postDestinationMissing');
      return t('postDestinationLineDefault').replace('{name}', name);
    }
    return t('postDestinationMissing');
  }, [
    post,
    destinationEligible,
    postPlatform,
    clientScopedSocialAccounts,
    publishingAccounts,
    t,
  ]);

  useEffect(() => {
    if (post) {
      setTitle(post.title);
      setContent(post.content);
      setHashtags(post.hashtags || '');
      setLink(post.link || '');
      setRescheduleDate(
        toDateInputValue(
          post.scheduled_date ?? post.scheduled_at ?? null
        )
      );
      setRescheduleTime(
        toTimeInputValue(
          post.scheduled_time ?? post.scheduled_at ?? null
        )
      );
      const plat = String(post.platform || '').toLowerCase();
      const allowedIds = new Set(
        (!clientId
          ? []
          : socialAccounts.filter(
              (a) =>
                a.client_id != null &&
                String(a.client_id) === String(clientId) &&
                String(a.platform).toLowerCase() === plat
            )
        ).map((a) => a.id)
      );
      const raw = post.social_account_id ?? DEFAULT_DESTINATION_VALUE;
      setSelectedDestination(
        raw !== DEFAULT_DESTINATION_VALUE && !allowedIds.has(raw)
          ? DEFAULT_DESTINATION_VALUE
          : raw
      );
      setMediaMode(readMediaModeFromPost(post));
      setAiPrompt('');
    }
  }, [post, clientId, socialAccounts]);

  const localeTag = localeTagFromLanguage(language);

  const executionsQuery = useQuery({
    queryKey: ['post-publication-executions', post?.id],
    queryFn: () => fetchPostPublicationExecutions(post!.id),
    enabled: !!post?.id && open,
  });

  const formatExecTime = (iso: string) =>
    formatLocalDateTimeFromApi(iso, localeTag, {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

  const mutation = useMutation({
    mutationFn: (payload: UpdatePostPayload) => updatePost(post!.id, payload),
    onSuccess: (updatedPost) => {
      onSave(updatedPost);
      onClose();
    },
    onError: (err: Error) => {
      toast.error(err.message || t('errorGeneric'));
    },
  });

  const aiImageMutation = useMutation({
    mutationFn: (vars?: {
      postId?: string;
      prompt?: string | null;
      mode?: 'replace_all' | 'append' | 'replace_selected';
      selectedIndex?: number;
      candidateCount?: number;
    }) => {
      const id = vars?.postId ?? post!.id;
      const prompt =
        vars && Object.prototype.hasOwnProperty.call(vars, 'prompt')
          ? vars.prompt ?? null
          : aiPrompt.trim() || null;
      const mode = vars?.mode ?? 'replace_all';
      const batch =
        mode === 'replace_selected'
          ? undefined
          : vars?.candidateCount != null
            ? vars.candidateCount
            : aiCandidateBatchCount;
      return generatePostAiImage(id, {
        prompt,
        mode,
        selectedIndex: vars?.selectedIndex,
        candidateCount: batch,
      });
    },
    onMutate: () => setAiImageError(null),
    onSuccess: (updatedPost) => {
      setAiImageError(null);
      onSave(updatedPost);
      setMediaMode(readMediaModeFromPost(updatedPost));
      toast.success(t('postMediaGenerated'));
    },
    onError: (err: Error) => {
      const msg = err.message || t('errorGeneric');
      setAiImageError(msg);
      toast.error(msg);
    },
  });

  const selectAiVariantMutation = useMutation({
    mutationFn: (idx: number) => selectPostAiImageVariant(post!.id, idx),
    onSuccess: (updatedPost) => {
      onSave(updatedPost);
      toast.success(t('postMediaVariantSelected'));
    },
    onError: (err: Error) => {
      toast.error(err.message || t('errorGeneric'));
    },
  });

  const mediaModeMutation = useMutation({
    mutationFn: (mode: PostMediaMode) => updatePost(post!.id, { media_mode: mode }),
    onSuccess: (updatedPost) => {
      onSave(updatedPost);
      setMediaMode(readMediaModeFromPost(updatedPost));
      const locked =
        updatedPost.status === 'approved_final' || updatedPost.status === 'scheduled';
      if (locked) return;
      if (readMediaModeFromPost(updatedPost) !== 'ai_image') return;
      if (getPostImagePreviewUrl(updatedPost)) return;
      aiImageMutation.mutate({
        postId: updatedPost.id,
        prompt: aiPrompt.trim() || null,
        mode: 'replace_all',
        candidateCount: 1,
      });
    },
    onError: (err: Error) => {
      toast.error(err.message || t('errorGeneric'));
    },
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadPostMedia(post!.id, file),
    onMutate: () => setUploadError(null),
    onSuccess: (updatedPost) => {
      setUploadError(null);
      onSave(updatedPost);
      setMediaMode(readMediaModeFromPost(updatedPost));
      toast.success(t('postMediaUploaded'));
    },
    onError: (err: Error) => {
      setUploadError(err.message || t('errorGeneric'));
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: (payload: { scheduled_date: string; scheduled_time: string }) =>
      schedulePost(post!.id, { ...payload, scheduling_note: 'rescheduled' }),
    onSuccess: (updatedPost) => {
      onSave(updatedPost);
      onScheduleSuccess?.();
      toast.success(t('rescheduleSuccess'));
      onClose();
    },
    onError: (err: Error) => {
      toast.error(err.message || t('errorGeneric'));
    },
  });

  const onMediaModeChange = (value: string) => {
    if (!value) return;
    const mode = value as PostMediaMode;
    if (mode === mediaMode) return;
    setAiImageError(null);
    setMediaMode(mode);
    mediaModeMutation.mutate(mode);
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !post) return;
    setUploadError(null);
    const invalid = await validatePlanningPostImageFile(f);
    if (invalid) {
      toast.error(t(invalid));
      return;
    }
    uploadMutation.mutate(f);
  };

  useEffect(() => {
    setUploadError(null);
    setAiImageError(null);
  }, [post?.id, open]);

  useEffect(() => {
    if (!open) setReplaceAllDialogOpen(false);
  }, [open]);

  useEffect(() => {
    if (mediaMode !== 'upload_image') setUploadError(null);
  }, [mediaMode]);

  useEffect(() => {
    if (mediaMode !== 'ai_image') setAiImageError(null);
  }, [mediaMode]);

  /** Open modal on a post already in AI mode with no image → generate once (toggle path handled in mediaModeMutation). */
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      return;
    }
    const justOpened = !prevOpenRef.current;
    prevOpenRef.current = true;
    if (!justOpened || !post || contentLocked) return;
    if (readMediaModeFromPost(post) !== 'ai_image' || getPostImagePreviewUrl(post)) return;
    if (mediaModeMutation.isPending || aiImageMutation.isPending || selectAiVariantMutation.isPending) return;
    aiImageMutation.mutate({
      postId: post.id,
      prompt: aiPrompt.trim() || null,
      mode: 'replace_all',
      candidateCount: 1,
    });
  }, [
    open,
    post?.id,
    post,
    contentLocked,
    aiPrompt,
    mediaModeMutation.isPending,
    aiImageMutation.isPending,
    selectAiVariantMutation.isPending,
  ]);

  const handleSave = () => {
    if (!post) return;
    const payload: UpdatePostPayload = {
      title,
      content,
      hashtags: hashtags.trim() || undefined,
      link: link.trim() || undefined,
    };
    if (destinationEligible && !contentLocked) {
      payload.social_account_id =
        selectedDestination === DEFAULT_DESTINATION_VALUE ? null : selectedDestination;
    }
    mutation.mutate(payload);
  };

  const handleReschedule = () => {
    if (!post || !rescheduleDate || !rescheduleTime) return;
    const timeStr = rescheduleTime.length === 5 ? `${rescheduleTime}:00` : rescheduleTime;
    scheduleMutation.mutate({
      scheduled_date: rescheduleDate,
      scheduled_time: timeStr,
    });
  };

  const aiVariants = useMemo(
    () => (post ? listPostAiImageVariants(post) : []),
    [post?.id, post?.extra_data, post?.image_url]
  );
  const aiSelectedIndex = useMemo(() => {
    if (!post || aiVariants.length === 0) return 0;
    return getPostAiImageSelectedIndex(post, aiVariants.length);
  }, [post, aiVariants.length]);

  if (!post) return null;

  const imagePreviewUrl = getPostImagePreviewUrl(post);

  const weekKey = `week${post.week}` as const;
  const statusLabel =
    post.status === 'generated' || post.status === 'edited' || post.status === 'ready_for_final_review'
      ? t('postWorkflowDraft')
      : post.status === 'approved_final'
        ? t('postWorkflowApproved')
        : post.status === 'scheduled'
          ? t('postScheduled')
          : post.status === 'publishing'
            ? t('postStatusPublishing')
            : post.status === 'paused'
              ? t('postStatusPausedLabel')
              : post.status === 'canceled'
                ? t('postCanceled')
                : post.status === 'published'
                  ? t('postPublished')
                  : post.status === 'publish_failed'
                    ? t('postStatusPublishFailed')
                    : post.status;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !mutation.isPending && !scheduleMutation.isPending && !mediaModeMutation.isPending && !uploadMutation.isPending && !aiImageMutation.isPending && !selectAiVariantMutation.isPending) onClose(); }}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">{t('editPost')}</DialogTitle>
          <DialogDescription className="text-sm">
            {t(weekKey)} / Post {postIndex} · {t('platform')}: {post.platform}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-4">
          {!contentLocked && (
            <p className="text-xs text-muted-foreground leading-relaxed border border-border/60 rounded-lg px-3 py-2 bg-muted/20">
              {t('postSaveDraftHint')}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{statusLabel}</Badge>
            {(post.scheduled_at || post.scheduled_date) && (
              <span className="text-sm text-muted-foreground flex items-center gap-1">
                <CalendarClock className="w-3.5 h-3.5" />
                {t('scheduledAt')}:{' '}
                {formatScheduled(post.scheduled_at, post.scheduled_date, post.scheduled_time, localeTag)}
              </span>
            )}
          </div>

          <section
            aria-label={t('postMediaModeLabel')}
            className="rounded-xl border border-border/80 bg-gradient-to-b from-muted/30 via-muted/10 to-background p-4 space-y-4 shadow-sm"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ImageIcon className="h-4 w-4" aria-hidden />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground tracking-tight">{t('postMediaModeLabel')}</h3>
                {!contentLocked && (
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{t('postMediaSectionHint')}</p>
                )}
              </div>
            </div>

            {contentLocked ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {(['text_only', 'upload_image', 'ai_image'] as const).map((m) => (
                    <Badge
                      key={m}
                      variant={readMediaModeFromPost(post) === m ? 'default' : 'outline'}
                      className="text-xs font-normal"
                    >
                      {m === 'text_only'
                        ? t('postMediaModeTextOnly')
                        : m === 'upload_image'
                          ? t('postMediaModeUpload')
                          : t('postMediaModeAi')}
                    </Badge>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{t('postMediaModeLockedHint')}</p>
                {imagePreviewUrl && readMediaModeFromPost(post) !== 'text_only' ? (
                  <div className="mt-3 space-y-2 rounded-lg border border-border/60 bg-muted/15 p-3">
                    <p className="text-xs font-semibold text-foreground">
                      {readMediaModeFromPost(post) === 'upload_image'
                        ? t('postMediaAttachedForPublish')
                        : t('postMediaAiReviewTitle')}
                    </p>
                    {readMediaModeFromPost(post) === 'ai_image' ? (
                      <p className="text-xs text-muted-foreground leading-relaxed">{t('postMediaAiPublishCaption')}</p>
                    ) : null}
                    <img
                      src={imagePreviewUrl}
                      key={imagePreviewUrl}
                      alt=""
                      className="max-h-72 w-full rounded-md border border-border/50 object-contain bg-background"
                    />
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {t('postMediaPublishWithCaptionHint')}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <ToggleGroup
                  type="single"
                  value={mediaMode}
                  onValueChange={onMediaModeChange}
                  disabled={
                    mediaModeMutation.isPending ||
                    uploadMutation.isPending ||
                    aiImageMutation.isPending ||
                    selectAiVariantMutation.isPending
                  }
                  variant="outline"
                  className="grid w-full grid-cols-3 gap-1.5 rounded-lg bg-muted/45 p-1 border border-border/60"
                >
                  <ToggleGroupItem
                    value="text_only"
                    aria-label={t('postMediaModeTextOnly')}
                    className="min-h-11 flex-col gap-0.5 px-1.5 text-[11px] font-semibold leading-tight data-[state=on]:bg-background data-[state=on]:shadow-sm data-[state=on]:ring-1 data-[state=on]:ring-primary/25"
                  >
                    {t('postMediaModeTextOnly')}
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="upload_image"
                    aria-label={t('postMediaModeUpload')}
                    className="min-h-11 flex-col gap-0.5 px-1.5 text-[11px] font-semibold leading-tight data-[state=on]:bg-background data-[state=on]:shadow-sm data-[state=on]:ring-1 data-[state=on]:ring-primary/25"
                  >
                    <Upload className="h-3.5 w-3.5 opacity-80" aria-hidden />
                    {t('postMediaModeUpload')}
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="ai_image"
                    aria-label={t('postMediaModeAi')}
                    className="min-h-11 flex-col gap-0.5 px-1.5 text-[11px] font-semibold leading-tight data-[state=on]:bg-background data-[state=on]:shadow-sm data-[state=on]:ring-1 data-[state=on]:ring-primary/25"
                  >
                    <Sparkles className="h-3.5 w-3.5 opacity-80" aria-hidden />
                    {t('postMediaModeAi')}
                  </ToggleGroupItem>
                </ToggleGroup>
                {mediaModeMutation.isPending && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    {t('postMediaModeSaving')}
                  </p>
                )}
              </>
            )}

            {!contentLocked && mediaMode === 'upload_image' && (
              <div className="space-y-3">
                {uploadError ? (
                  <Alert variant="destructive" className="py-3">
                    <AlertTitle className="text-sm">{t('postMediaUploadFailedTitle')}</AlertTitle>
                    <AlertDescription className="text-xs leading-relaxed">{uploadError}</AlertDescription>
                  </Alert>
                ) : null}
                {imagePreviewUrl ? (
                  <div className="space-y-2 rounded-lg border border-primary/20 bg-background/80 p-3 shadow-sm">
                    <Label className="text-xs font-semibold text-foreground">
                      {t('postMediaAttachedForPublish')}
                    </Label>
                    <img
                      src={imagePreviewUrl}
                      key={imagePreviewUrl}
                      alt=""
                      className="max-h-52 w-full rounded-md border border-border/60 object-contain bg-muted/20"
                    />
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {t('postMediaPublishWithCaptionHint')}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-muted-foreground/30 bg-muted/10 py-8 text-center">
                    <p className="text-xs text-muted-foreground px-4 leading-relaxed">{t('postMediaEmptyUpload')}</p>
                  </div>
                )}
                <p className="text-xs text-muted-foreground leading-relaxed">{t('postMediaUploadHint')}</p>
                {postPlatform === 'instagram' ? (
                  <Alert className="border-border/70 bg-muted/15 py-3">
                    <AlertDescription className="text-xs text-muted-foreground leading-relaxed">
                      {t('postMediaInstagramPublishUrlHint')}
                    </AlertDescription>
                  </Alert>
                ) : null}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handlePickImage}
                />
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                  <Button
                    type="button"
                    variant={imagePreviewUrl ? 'secondary' : 'default'}
                    size="sm"
                    className="w-full sm:w-auto"
                    disabled={uploadMutation.isPending}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadMutation.isPending && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden />
                    )}
                    <Upload className="w-3.5 h-3.5 mr-2 opacity-90" aria-hidden />
                    {imagePreviewUrl ? t('postMediaReplaceImage') : t('postMediaChooseFile')}
                  </Button>
                </div>
                {imagePreviewUrl && !uploadMutation.isPending ? (
                  <p className="text-xs text-muted-foreground leading-relaxed">{t('postMediaReplaceHint')}</p>
                ) : null}
                {uploadMutation.isPending ? (
                  <p className="text-xs text-muted-foreground flex items-center gap-2" role="status">
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden />
                    {t('postMediaUploading')}
                  </p>
                ) : null}
              </div>
            )}

            {!contentLocked && mediaMode === 'ai_image' && (
              <div className="space-y-3">
                {aiImageError ? (
                  <Alert variant="destructive" className="py-3">
                    <AlertTitle className="text-sm">{t('postMediaAiFailedTitle')}</AlertTitle>
                    <AlertDescription className="text-xs leading-relaxed space-y-2">
                      <p>{aiImageError}</p>
                      {imagePreviewUrl ? (
                        <p className="text-xs opacity-90">{t('postMediaAiReplaceHint')}</p>
                      ) : null}
                    </AlertDescription>
                  </Alert>
                ) : null}
                <div
                  className="space-y-2 rounded-lg border border-primary/20 bg-background/80 p-3 shadow-sm"
                  aria-busy={aiImageMutation.isPending}
                >
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-foreground">{t('postMediaAiReviewTitle')}</Label>
                    <p className="text-xs text-muted-foreground leading-relaxed">{t('postMediaAiPublishCaption')}</p>
                  </div>
                  {imagePreviewUrl ? (
                    <div className="relative mt-1 overflow-hidden rounded-md border border-border/60 bg-muted/30">
                      <img
                        src={imagePreviewUrl}
                        key={imagePreviewUrl}
                        alt=""
                        className={`max-h-72 w-full object-contain bg-background transition-opacity ${
                          aiImageMutation.isPending ? 'opacity-40' : 'opacity-100'
                        }`}
                      />
                      {aiImageMutation.isPending ? (
                        <div
                          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/75 px-4 backdrop-blur-[2px]"
                          role="status"
                          aria-live="polite"
                        >
                          <Loader2 className="h-9 w-9 animate-spin text-primary shrink-0" aria-hidden />
                          <p className="text-center text-xs font-medium text-foreground leading-snug max-w-[16rem]">
                            {t('postMediaAiRegenerating')}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div
                      className={`relative mt-1 flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-md border border-dashed border-muted-foreground/35 bg-muted/15 px-4 py-6 ${
                        aiImageMutation.isPending ? 'border-primary/30' : ''
                      }`}
                      role={aiImageMutation.isPending ? 'status' : undefined}
                      aria-live={aiImageMutation.isPending ? 'polite' : undefined}
                    >
                      {aiImageMutation.isPending ? (
                        <>
                          <Loader2 className="h-9 w-9 animate-spin text-primary shrink-0" aria-hidden />
                          <p className="text-center text-xs font-medium text-foreground">{t('postMediaGenerating')}</p>
                          <p className="text-center text-[11px] text-muted-foreground leading-relaxed max-w-sm">
                            {t('postMediaEmptyAi')}
                          </p>
                        </>
                      ) : (
                        <p className="text-center text-xs text-muted-foreground leading-relaxed max-w-sm">
                          {t('postMediaEmptyAi')}
                        </p>
                      )}
                    </div>
                  )}
                  {imagePreviewUrl && !aiImageMutation.isPending ? (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <Badge variant="secondary" className="text-xs font-normal">
                        {t('postMediaAttachedForPublish')}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">{t('postMediaImageReady')}</span>
                    </div>
                  ) : null}
                  {aiVariants.length >= 1 && !contentLocked ? (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] text-muted-foreground leading-relaxed">{t('postMediaAiVariantPick')}</p>
                      <div className="flex flex-wrap gap-2" role="list">
                        {aiVariants.map((v, idx) => (
                          <button
                            key={`${v.media_storage_token}-${idx}`}
                            type="button"
                            className={`relative rounded-xl border-2 overflow-hidden shrink-0 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                              idx === aiSelectedIndex
                                ? 'border-primary shadow-md ring-2 ring-primary/25 scale-[1.02]'
                                : 'border-border/60 hover:border-primary/40'
                            }`}
                            disabled={selectAiVariantMutation.isPending || aiImageMutation.isPending}
                            onClick={() => {
                              if (aiVariants.length > 1) selectAiVariantMutation.mutate(idx);
                            }}
                            aria-pressed={idx === aiSelectedIndex}
                            aria-label={
                              idx === aiSelectedIndex
                                ? t('campaignImageReviewSelectedAria')
                                : t('campaignImageReviewPickAria')
                            }
                          >
                            <img
                              src={v.image_url}
                              alt=""
                              className="h-[4.5rem] w-[4.5rem] sm:h-20 sm:w-20 object-cover bg-muted"
                            />
                            {aiVariants.length > 1 && selectAiVariantMutation.isPending ? (
                              <span className="absolute inset-0 flex items-center justify-center bg-background/65 backdrop-blur-[1px]">
                                <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
                              </span>
                            ) : null}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
                {!imagePreviewUrl ? (
                  <Alert className="border-border/70 bg-muted/15 py-3">
                    <AlertDescription className="text-xs leading-relaxed text-muted-foreground flex gap-2 items-start">
                      <Sparkles className="h-4 w-4 shrink-0 text-primary/80 mt-0.5" aria-hidden />
                      <span>{t('postMediaAiIntro')}</span>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <p className="text-xs text-muted-foreground leading-relaxed flex gap-2 items-start">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary/70 mt-0.5" aria-hidden />
                    <span>{t('postMediaAiReplaceHint')}</span>
                  </p>
                )}
                <div className="space-y-2">
                  <Label htmlFor="ai-prompt" className="text-xs font-medium">
                    {t('postMediaAiPromptOptional')}
                  </Label>
                  <Textarea
                    id="ai-prompt"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    rows={2}
                    className="resize-none text-sm"
                    disabled={aiImageMutation.isPending || selectAiVariantMutation.isPending}
                    placeholder={t('postMediaAiPromptPlaceholder')}
                  />
                </div>
                <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border/50 bg-muted/20 px-3 py-2">
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground font-medium">
                      {t('postMediaCandidateCountLabel')}
                    </Label>
                    <Select
                      value={String(aiCandidateBatchCount)}
                      onValueChange={(v) => setAiCandidateBatchCount(Number(v))}
                      disabled={aiImageMutation.isPending || selectAiVariantMutation.isPending}
                    >
                      <SelectTrigger className="h-9 w-[4.5rem] text-xs rounded-lg">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3].map((c) => (
                          <SelectItem key={c} value={String(c)}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  {!imagePreviewUrl && mediaMode === 'ai_image' ? (
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      className="w-full sm:w-auto"
                      disabled={aiImageMutation.isPending || selectAiVariantMutation.isPending}
                      onClick={() =>
                        aiImageMutation.mutate({
                          postId: post.id,
                          mode: 'replace_all',
                          candidateCount: aiCandidateBatchCount,
                        })
                      }
                    >
                      {aiImageMutation.isPending && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden />
                      )}
                      <Sparkles className="w-3.5 h-3.5 mr-2 opacity-90" aria-hidden />
                      {t('postMediaGenerateButton')}
                    </Button>
                  ) : null}
                  {imagePreviewUrl && mediaMode === 'ai_image' ? (
                    <>
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        className="w-full sm:w-auto shadow-sm"
                        disabled={aiImageMutation.isPending || selectAiVariantMutation.isPending}
                        onClick={() =>
                          aiImageMutation.mutate({
                            postId: post.id,
                            mode: 'append',
                            candidateCount: aiCandidateBatchCount,
                          })
                        }
                      >
                        {aiImageMutation.isPending && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden />
                        )}
                        <Sparkles className="w-3.5 h-3.5 mr-2 opacity-90" aria-hidden />
                        {t('postMediaSelectiveRegenerate')}
                      </Button>
                      {aiVariants.length > 1 ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="w-full sm:w-auto"
                          disabled={aiImageMutation.isPending || selectAiVariantMutation.isPending}
                          onClick={() =>
                            aiImageMutation.mutate({
                              postId: post.id,
                              mode: 'replace_selected',
                              selectedIndex: aiSelectedIndex,
                            })
                          }
                        >
                          {aiImageMutation.isPending && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden />
                          )}
                          <Sparkles className="w-3.5 h-3.5 mr-2 opacity-90" aria-hidden />
                          {t('postMediaAiRegenerateSelected')}
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full sm:w-auto border-destructive/40 text-destructive hover:bg-destructive/10"
                        disabled={aiImageMutation.isPending || selectAiVariantMutation.isPending}
                        onClick={() => setReplaceAllDialogOpen(true)}
                      >
                        {t('postMediaDiscardAllRegenerate')}
                      </Button>
                    </>
                  ) : null}
                </div>
                <AlertDialog open={replaceAllDialogOpen} onOpenChange={setReplaceAllDialogOpen}>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t('postMediaReplaceAllConfirmTitle')}</AlertDialogTitle>
                      <AlertDialogDescription>{t('postMediaReplaceAllConfirmDesc')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={() => {
                          setReplaceAllDialogOpen(false);
                          aiImageMutation.mutate({
                            postId: post.id,
                            mode: 'replace_all',
                            candidateCount: aiCandidateBatchCount,
                          });
                        }}
                      >
                        {t('postMediaReplaceAllConfirmAction')}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
          </section>

          <div className="space-y-2">
            <Label htmlFor="post-title">{t('title')}</Label>
            <Input
              id="post-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('titlePlaceholder')}
              className="h-10"
              disabled={mutation.isPending || contentLocked}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="post-content">{t('copyContent')}</Label>
            <Textarea
              id="post-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={5}
              placeholder={t('contentPlaceholder')}
              className="resize-none"
              disabled={mutation.isPending || contentLocked}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="post-hashtags">
              {t('hashtags')} <span className="text-muted-foreground font-normal">({t('optional')})</span>
            </Label>
            <Input
              id="post-hashtags"
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              placeholder={t('hashtagsPlaceholder')}
              className="h-10"
              disabled={mutation.isPending || contentLocked}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="post-link">
              {t('link')} <span className="text-muted-foreground font-normal">({t('optional')})</span>
            </Label>
            <Input
              id="post-link"
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder={t('linkPlaceholder')}
              className="h-10"
              disabled={mutation.isPending || contentLocked}
            />
          </div>

          {destinationEligible && (
            <div className="space-y-2">
              <Label htmlFor="post-destination">{t('postEditDestinationLabel')}</Label>
              {contentLocked ? (
                <p className="text-sm text-muted-foreground leading-relaxed">{destinationReadOnlySummary}</p>
              ) : platformSocialAccounts.length === 0 ? (
                <p className="text-sm text-muted-foreground leading-relaxed">{t('postDestinationMissing')}</p>
              ) : (
                <Select
                  value={selectedDestination}
                  onValueChange={setSelectedDestination}
                  disabled={mutation.isPending}
                >
                  <SelectTrigger id="post-destination" className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={DEFAULT_DESTINATION_VALUE}>{t('postEditDestinationUseDefault')}</SelectItem>
                    {platformSocialAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.account_name}
                        {!a.is_active ? ` (${t('socialAccountInactive')})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          {post && (
            <div className="rounded-lg border border-border/60 p-4 space-y-2">
              <h4 className="text-sm font-medium flex items-center gap-2">
                <ScrollText className="h-4 w-4 shrink-0 opacity-70" />
                {t('postPublishAttemptsTitle')}
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">{t('postPublishAttemptsDesc')}</p>
              {executionsQuery.isLoading ? (
                <p className="text-xs text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t('loading')}
                </p>
              ) : executionsQuery.data?.executions?.length ? (
                <ul className="max-h-64 space-y-2 overflow-y-auto pr-1 text-xs">
                  {executionsQuery.data.executions.map((ex) => (
                    <li key={ex.id} className="rounded-md bg-muted/30 px-2 py-1.5">
                      <div className="flex justify-between gap-2 text-muted-foreground">
                        <span className="font-medium">
                          #{ex.attempt_number}
                          {ex.result ? ` · ${ex.result}` : ''}
                          {ex.http_status != null && ex.http_status !== ''
                            ? ` · HTTP ${String(ex.http_status)}`
                            : ''}
                        </span>
                        <span className="tabular-nums shrink-0">{formatExecTime(ex.started_at)}</span>
                      </div>
                      {ex.error_code || ex.error_detail ? (
                        <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap break-words leading-snug text-destructive font-mono text-[11px]">
                          {ex.error_code ? `${ex.error_code}: ` : ''}
                          {ex.error_detail ?? '—'}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">{t('executionLogEmpty')}</p>
              )}
            </div>
          )}

          {(canReschedule || scheduleLocked) && (
            <div className="rounded-lg border p-4 space-y-3">
              <h4 className="text-sm font-medium">{t('scheduleSectionTitle')}</h4>
              <p className="text-xs text-muted-foreground">{t('scheduleSectionDesc')}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="post-scheduled-date">{t('scheduledDate')}</Label>
                  <Input
                    id="post-scheduled-date"
                    type="date"
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    disabled={scheduleMutation.isPending || scheduleLocked}
                  />
                </div>
                <div>
                  <Label htmlFor="post-scheduled-time">{t('startTime')}</Label>
                  <Input
                    id="post-scheduled-time"
                    type="time"
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    disabled={scheduleMutation.isPending || scheduleLocked}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending || scheduleMutation.isPending}>
            {t('cancel')}
          </Button>
          {canReschedule && (
            <Button
              variant="default"
              onClick={handleReschedule}
              disabled={scheduleMutation.isPending || !rescheduleDate || !rescheduleTime}
            >
              {scheduleMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />}
              {t('updateScheduleButton')}
            </Button>
          )}
          {!contentLocked && (
            <Button
              onClick={handleSave}
              disabled={
                mutation.isPending ||
                mediaModeMutation.isPending ||
                uploadMutation.isPending ||
                aiImageMutation.isPending
              }
            >
              {mutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('save')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PostEditModal;
