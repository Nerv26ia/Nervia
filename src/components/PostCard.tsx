import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useApp } from '@/contexts/AppContext';
import { useTranslation } from '@/lib/i18n';
import type { Post, PostStatus } from '@/services/api';
import { Instagram, Linkedin } from 'lucide-react';
import type { TranslationKey } from '@/lib/i18n';
import { getPostImagePreviewUrl, readMediaModeFromPost } from '@/lib/postMedia';

const platformConfig: Record<string, { label: string; icon: typeof Instagram; className: string }> = {
  instagram: {
    label: 'Instagram',
    icon: Instagram,
    className: 'bg-pink-500/10 text-pink-600 border-pink-500/20',
  },
  linkedin: {
    label: 'LinkedIn',
    icon: Linkedin,
    className: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  },
  facebook: {
    label: 'Facebook',
    icon: Linkedin,
    className: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20',
  },
  twitter: {
    label: 'Twitter',
    icon: Linkedin,
    className: 'bg-sky-500/10 text-sky-600 border-sky-500/20',
  },
};

const statusKeyMap: Partial<Record<PostStatus, TranslationKey>> & Record<string, TranslationKey> = {
  generated: 'postWorkflowDraft',
  draft: 'postWorkflowDraft',
  edited: 'postWorkflowDraft',
  approved: 'postWorkflowApproved',
  published: 'postPublished',
  approved_final: 'postWorkflowApproved',
  scheduled: 'postScheduled',
  publishing: 'postStatusPublishing',
  paused: 'postStatusPausedLabel',
  canceled: 'postCanceled',
  ready_for_final_review: 'postWorkflowDraft',
  publish_failed: 'postStatusPublishFailed',
};

const statusClassMap: Partial<Record<PostStatus, string>> & Record<string, string> = {
  generated: 'bg-muted text-muted-foreground border-border',
  draft: 'bg-muted text-muted-foreground border-border',
  edited: 'bg-muted text-muted-foreground border-border',
  approved: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  published: 'bg-accent text-accent-foreground border-accent',
  approved_final: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  scheduled: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  publishing: 'border-primary/30 bg-primary/[0.1] text-primary',
  paused: 'border-amber-500/30 bg-amber-500/[0.1] text-amber-900 dark:text-amber-200',
  canceled: 'bg-muted text-muted-foreground border-border',
  ready_for_final_review: 'bg-muted text-muted-foreground border-border',
  publish_failed: 'border-destructive/25 bg-destructive/[0.08] text-destructive',
};

type PostCardProps = {
  post: Post;
  onClick: (post: Post) => void;
  /** Resolved publishing destination (default or per-post override). */
  destinationLine?: string;
  /** When every publication task is `published`, replace stale "Approved" with "Finished". */
  publicationQueueAllPublished?: boolean;
  /** When > 1, shows a small chip that this post has multiple AI image options. */
  aiVariantCount?: number;
};

function objectiveLabel(post: Post, t: (k: TranslationKey) => string): string {
  const raw = String(post.communication_objective || post.content_objective || '').trim().toLowerCase();
  if (!raw) return t('postCompositionObjectiveMissing');
  const map: Record<string, TranslationKey> = {
    brand_awareness: 'objectiveBrandAwareness',
    brand_education: 'objectiveBrandEducation',
    what_the_brand_offers: 'objectiveWhatBrandOffers',
    service_promotion: 'objectiveServicePromotion',
    product_promotion: 'objectiveProductPromotion',
    education: 'objectiveBrandEducation',
    lead_generation: 'objectiveBrandAwareness',
    brand_authority: 'objectiveBrandEducation',
    positioning: 'objectiveWhatBrandOffers',
    conversion: 'objectiveWhatBrandOffers',
  };
  const k = map[raw];
  return k ? t(k) : raw.split('_').join(' ');
}

const PostCard = ({
  post,
  onClick,
  destinationLine,
  publicationQueueAllPublished,
  aiVariantCount = 0,
}: PostCardProps) => {
  const { language } = useApp();
  const t = useTranslation(language);

  const platform = platformConfig[post.platform] || platformConfig.instagram;
  const PlatformIcon = platform.icon;
  const showFinishedFromQueue =
    !!publicationQueueAllPublished &&
    (post.status === 'approved_final' || post.status === 'approved');
  const statusLabel = showFinishedFromQueue
    ? t('postPublicationFinished')
    : t(statusKeyMap[post.status] ?? 'postEdited');
  const statusClass = showFinishedFromQueue
    ? statusClassMap.published
    : statusClassMap[post.status] ?? statusClassMap.edited;

  const mediaMode = readMediaModeFromPost(post);
  const mediaChipLabel =
    mediaMode === 'upload_image'
      ? t('postMediaPlanningChipUpload')
      : mediaMode === 'ai_image'
        ? t('postMediaPlanningChipAi')
        : t('postMediaPlanningChipText');
  const mediaChipClass =
    mediaMode === 'text_only'
      ? 'bg-muted/50 text-muted-foreground border-border/80'
      : mediaMode === 'upload_image'
        ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25'
        : 'bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-500/25';

  const publishImageUrl = getPostImagePreviewUrl(post);
  const imageRequired = mediaMode === 'upload_image' || mediaMode === 'ai_image';
  const selectedCandidateId = String(post.selected_post_image_candidate_id || '').trim();
  const hasFinalSelectedImage = imageRequired
    ? !!publishImageUrl && !!selectedCandidateId
    : !!publishImageUrl;
  const showPublishThumb =
    !!publishImageUrl && imageRequired;
  const hasBlockingIssue = imageRequired && !hasFinalSelectedImage;
  const objLabel = objectiveLabel(post, t);

  return (
    <Card
      className="cursor-pointer hover:shadow-md hover:border-primary/30 transition-all duration-200 group"
      onClick={() => onClick(post)}
    >
      <CardContent className="p-4">
        {/* Title first for better readability */}
        <h4 className="font-medium text-foreground text-sm group-hover:text-primary transition-colors leading-snug mb-2 line-clamp-2">
          {post.title}
        </h4>

        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium border ${mediaChipClass}`}
            title={t('postMediaModeLabel')}
          >
            {mediaChipLabel}
          </span>
          {aiVariantCount > 1 ? (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium border border-amber-500/30 bg-amber-500/[0.08] text-amber-900 dark:text-amber-100"
              title={t('postCardAiOptionsTitle')}
            >
              {t('postCardAiOptions').replace('{n}', String(aiVariantCount))}
            </span>
          ) : null}
        </div>
        {hasBlockingIssue ? (
          <div className="mb-2 rounded-md border border-destructive/30 bg-destructive/[0.08] px-2 py-1.5">
            <p className="text-[10px] font-medium text-destructive">{t('postCompositionIssueMissingImage')}</p>
          </div>
        ) : null}

        <div className="mb-2 rounded-md border border-border/60 bg-muted/20 px-2 py-1.5">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('postCompositionObjective')}</p>
          <p className="text-xs text-foreground leading-snug mt-0.5">{objLabel}</p>
        </div>

        {showPublishThumb ? (
          <div className="mb-3 space-y-1">
            <div className="relative w-full overflow-hidden rounded-md border border-border/70 bg-muted/20 aspect-[16/10]">
              <img
                src={publishImageUrl}
                key={publishImageUrl}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <p className="text-[10px] text-muted-foreground leading-snug">{t('postMediaCardPublishThumb')}</p>
          </div>
        ) : imageRequired ? (
          <div className="mb-3 space-y-1">
            <div className="rounded-md border border-dashed border-muted-foreground/35 bg-muted/15 px-2 py-5 text-center">
              <p className="text-[10px] text-muted-foreground">{t('postCompositionImageMissing')}</p>
            </div>
          </div>
        ) : null}

        <p className="text-xs text-muted-foreground line-clamp-4 mb-3 leading-relaxed">
          {post.content}
        </p>
        <div className="space-y-1.5 mb-3">
          <div className="rounded-md border border-border/60 bg-muted/15 px-2 py-1.5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('hashtags')}</p>
            <p className="text-[11px] text-foreground/90 leading-snug mt-0.5 line-clamp-2">
              {post.hashtags?.trim() ? post.hashtags : t('postCompositionNone')}
            </p>
          </div>
          <div className="rounded-md border border-border/60 bg-muted/15 px-2 py-1.5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('link')}</p>
            <p className="text-[11px] text-foreground/90 leading-snug mt-0.5 line-clamp-1 break-all">
              {post.link?.trim() ? post.link : t('postCompositionNone')}
            </p>
          </div>
        </div>

        {/* Footer row: platform + status below content */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium border shrink-0 ${platform.className}`}
            title={platform.label}
          >
            <PlatformIcon className="w-3 h-3" />
            {platform.label}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            {post.scheduledDate && (
              <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                {post.scheduledDate}
              </span>
            )}
            <Badge className={`border text-[10px] font-medium shrink-0 ${statusClass}`}>
              {statusLabel}
            </Badge>
          </div>
        </div>
        {destinationLine ? (
          <p className="mt-2 text-[10px] leading-snug text-muted-foreground line-clamp-2" title={destinationLine}>
            {destinationLine}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default PostCard;
