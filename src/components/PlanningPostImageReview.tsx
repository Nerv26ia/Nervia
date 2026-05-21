import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import type { Post } from '@/services/api';
import {
  getPostAiImageSelectedIndex,
  getPostImagePreviewUrl,
  listPostAiImageVariants,
  readMediaModeFromPost,
  validatePlanningPostImageFile,
} from '@/lib/postMedia';
import { useApp } from '@/contexts/AppContext';
import { useTranslation } from '@/lib/i18n';
import { ImageIcon, Loader2, Pencil, Sparkles, Upload } from 'lucide-react';
import { toast } from 'sonner';

type PlanningPostImageReviewProps = {
  post: Post;
  /** Planning not approved yet */
  canEdit: boolean;
  candidateBatchCount: number;
  onCandidateBatchCountChange: (n: number) => void;
  busyPostId: string | null;
  selectBusyPostId: string | null;
  uploadBusyPostId: string | null;
  errorPostId: string | null;
  errorMessage: string | null;
  onSelectIndex: (index: number) => void;
  onReplaceAll: (candidateCount: number) => void;
  onAppend: (candidateCount: number) => void;
  onUploadFile: (file: File) => void;
  onOpenEditor: () => void;
};

/**
 * Campaign planning: per-post AI image candidates, selection, and multi-regenerate — without opening the full editor.
 */
export function PlanningPostImageReview({
  post,
  canEdit,
  candidateBatchCount,
  onCandidateBatchCountChange,
  busyPostId,
  selectBusyPostId,
  uploadBusyPostId,
  errorPostId,
  errorMessage,
  onSelectIndex,
  onReplaceAll,
  onAppend,
  onUploadFile,
  onOpenEditor,
}: PlanningPostImageReviewProps) {
  const { language } = useApp();
  const t = useTranslation(language);
  const [replaceAllOpen, setReplaceAllOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mode = readMediaModeFromPost(post);
  const variants = useMemo(() => listPostAiImageVariants(post), [post.extra_data, post.image_url, post.id]);
  const previewUrl = getPostImagePreviewUrl(post);
  const n = variants.length;
  const selectedIndex = n > 0 ? getPostAiImageSelectedIndex(post, n) : 0;

  const isGenBusy = busyPostId === post.id;
  const isSelectBusy = selectBusyPostId === post.id;
  const isUploadBusy = uploadBusyPostId === post.id;
  const localError = errorPostId === post.id ? errorMessage : null;
  const source = String(post.final_media_source || mode || 'none').toLowerCase();

  const sourceBadge =
    source === 'upload' || mode === 'upload_image'
      ? t('campaignPostSourceUploaded')
      : source === 'ai' || mode === 'ai_image'
        ? t('campaignPostSourceAi')
        : t('campaignPostSourceText');

  const handlePickUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !canEdit) return;
    const invalid = await validatePlanningPostImageFile(f);
    if (invalid) {
      toast.error(t(invalid));
      return;
    }
    onUploadFile(f);
  };

  return (
    <div
      className="rounded-xl border border-border/70 bg-gradient-to-b from-muted/25 to-background/95 p-3 shadow-sm ring-1 ring-black/[0.03] dark:ring-white/[0.04]"
      onClick={(e) => e.stopPropagation()}
      role="region"
      aria-label={t('campaignImageReviewRegion')}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ImageIcon className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground leading-tight">{t('campaignImageReviewTitle')}</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <p className="text-[10px] text-muted-foreground leading-snug">
                {n === 0
                  ? t('campaignImageReviewNoVariants')
                  : t('campaignImageReviewSubtitle').replace('{count}', String(n))}
              </p>
              <span className="inline-flex rounded-md border border-border/60 px-1.5 py-0.5 text-[9px] font-medium text-foreground/85 bg-background/60">
                {sourceBadge}
              </span>
            </div>
            <p className="text-[10px] text-primary/80 leading-snug mt-1 font-medium">
              {t('campaignImageSelectiveRegenSubtitle')}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 shrink-0 gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          onClick={onOpenEditor}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden />
          {t('campaignImageReviewEditPost')}
        </Button>
      </div>

      {localError ? (
        <Alert variant="destructive" className="py-2 mb-2">
          <AlertDescription className="text-[11px] leading-relaxed">{localError}</AlertDescription>
        </Alert>
      ) : null}

      {canEdit ? (
        <div className="mb-2 rounded-lg border border-border/60 bg-muted/20 p-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handlePickUpload}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={previewUrl ? 'secondary' : 'default'}
              className="h-8 gap-1.5"
              disabled={isUploadBusy || isGenBusy || isSelectBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploadBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Upload className="h-3.5 w-3.5" aria-hidden />}
              {previewUrl ? t('campaignReplaceUploadForThisPost') : t('campaignUploadForThisPost')}
            </Button>
            <p className="text-[10px] text-muted-foreground leading-snug">{t('campaignUploadHintPerPost')}</p>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        {mode === 'ai_image' ? (
          <>
          <div className="flex flex-wrap gap-2" role="list">
            {(n > 0 ? variants : previewUrl ? [{ media_storage_token: '_flat', image_url: previewUrl }] : []).map(
              (v, idx) => {
                const isSelected = n > 0 ? idx === selectedIndex : true;
                const showSelect = n > 1;
                return (
                  <button
                    key={`${v.media_storage_token}-${idx}`}
                    type="button"
                    role="listitem"
                    disabled={!canEdit || isGenBusy || isUploadBusy || (showSelect && isSelectBusy) || !showSelect}
                    onClick={() => {
                      if (showSelect) onSelectIndex(idx);
                    }}
                    className={`group relative rounded-xl border-2 overflow-hidden shrink-0 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      isSelected
                        ? 'border-primary shadow-md ring-2 ring-primary/20 scale-[1.02]'
                        : 'border-border/70 hover:border-primary/35 opacity-95 hover:opacity-100'
                    } ${showSelect ? 'cursor-pointer' : 'cursor-default'}`}
                    aria-pressed={isSelected}
                    aria-label={
                      isSelected ? t('campaignImageReviewSelectedAria') : t('campaignImageReviewPickAria')
                    }
                  >
                    <img
                      src={v.image_url}
                      alt=""
                      className="h-[4.5rem] w-[4.5rem] sm:h-20 sm:w-20 object-cover bg-muted"
                    />
                    {showSelect && isSelectBusy ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-[1px]">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
                      </span>
                    ) : null}
                  </button>
                );
              }
            )}
          </div>
          </>
        ) : previewUrl ? (
          <div className="rounded-lg border border-border/60 bg-background/80 p-2">
            <img
              src={previewUrl}
              alt=""
              className="h-[4.75rem] w-full rounded-md object-cover bg-muted/30"
            />
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-muted-foreground/25 bg-muted/15 px-3 py-4 text-center">
            <p className="text-[11px] text-muted-foreground leading-relaxed">{t('campaignImageReviewEmpty')}</p>
          </div>
        )}

          {canEdit && mode === 'ai_image' ? (
            <div className="flex flex-col gap-2 pt-1 border-t border-border/50">
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground font-medium">
                    {t('campaignImageReviewBatchSize')}
                  </Label>
                  <Select
                    value={String(candidateBatchCount)}
                    onValueChange={(v) => onCandidateBatchCountChange(Number(v))}
                    disabled={isGenBusy || isSelectBusy || isUploadBusy}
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
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  className="gap-1.5 h-9 shadow-sm"
                  disabled={isGenBusy || isSelectBusy || isUploadBusy}
                  onClick={() => onAppend(candidateBatchCount)}
                >
                  {isGenBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                  <Sparkles className="h-3.5 w-3.5 opacity-90" aria-hidden />
                  {t('campaignImageRegenerateThisPost')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5 h-9 border-destructive/40 text-destructive hover:bg-destructive/10"
                  disabled={isGenBusy || isSelectBusy || isUploadBusy}
                  onClick={() => setReplaceAllOpen(true)}
                >
                  {t('campaignImageReviewReplaceAll')}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">{t('campaignImageReviewHint')}</p>
              <AlertDialog open={replaceAllOpen} onOpenChange={setReplaceAllOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t('campaignImageReplaceAllConfirmTitle')}</AlertDialogTitle>
                    <AlertDialogDescription>{t('campaignImageReplaceAllConfirmDesc')}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={() => {
                        setReplaceAllOpen(false);
                        onReplaceAll(candidateBatchCount);
                      }}
                    >
                      {t('campaignImageReplaceAllConfirmAction')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          ) : null}

          {isGenBusy || isUploadBusy ? (
            <p className="text-[10px] text-muted-foreground flex items-center gap-1.5" role="status">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden />
              {isUploadBusy ? t('campaignUploadBusyPerPost') : t('campaignImageReviewGenerating')}
            </p>
          ) : null}
      </div>
    </div>
  );
}
