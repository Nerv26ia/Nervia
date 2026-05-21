import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StudioSectionHeader } from '@/components/premium/StudioSectionHeader';
import { StudioEmptyState } from '@/components/premium/StudioEmptyState';
import { PublicationStatusPill } from '@/components/premium/PublicationStatusPill';
import { useTranslation } from '@/lib/i18n';
import type { Language } from '@/lib/i18n';
import { fetchCampaignCalendar, type CampaignCalendarResponse, type CalendarPostItem } from '@/services/api';
import { CalendarDays, Instagram, Linkedin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { localeTagFromLanguage, parseUtcInstantFromApi } from '@/lib/dateTime';

const weekKeys = ['week1', 'week2', 'week3', 'week4'] as const;

type CampaignCalendarSectionProps = {
  campaignId: string;
  language: Language;
  /** When every publication task is `published`, show "Finished" instead of "Approved" on stale rows. */
  publicationQueueAllPublished?: boolean;
  onReschedule?: (postId: string, item: CalendarPostItem) => void;
  onCancel?: (postId: string) => void;
};

function formatDateLabel(dateStr: string, language: Language): string {
  if (dateStr === '_unscheduled') {
    return language === 'es' ? 'Sin programar' : 'Unscheduled';
  }
  try {
    const d = new Date(`${dateStr}T12:00:00`);
    const locale = localeTagFromLanguage(language);
    return d.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

function formatDateLabelInBrowserTz(
  dateStr: string,
  posts: CalendarPostItem[],
  language: Language
): string {
  if (dateStr === '_unscheduled') {
    return language === 'es' ? 'Sin programar' : 'Unscheduled';
  }
  const locale = localeTagFromLanguage(language);
  const firstScheduledAt = posts.find((p) => typeof p.scheduled_at === 'string' && p.scheduled_at)?.scheduled_at;
  if (firstScheduledAt) {
    const dt = parseUtcInstantFromApi(firstScheduledAt);
    if (dt && !Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString(locale, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
    }
  }
  return formatDateLabel(dateStr, language);
}

function formatTime(isoOrNull: string | null | undefined, language: Language): string {
  if (!isoOrNull) return '—';
  const d = parseUtcInstantFromApi(isoOrNull);
  if (!d) return '—';
  return d.toLocaleTimeString(localeTagFromLanguage(language), { hour: '2-digit', minute: '2-digit' });
}

/** Map post workflow status to publication-style pill palette. */
function postStatusToPillKey(status: string): string {
  if (status === 'publish_failed') return 'failed';
  if (status === 'published') return 'published';
  if (status === 'publishing') return 'publishing';
  if (status === 'paused') return 'paused';
  if (status === 'scheduled' || status === 'approved_final') return 'pending';
  if (status === 'canceled') return 'cancelled';
  return 'default';
}

export default function CampaignCalendarSection({
  campaignId,
  language,
  publicationQueueAllPublished = false,
  onReschedule,
  onCancel,
}: CampaignCalendarSectionProps) {
  const t = useTranslation(language);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['campaign-calendar', campaignId],
    queryFn: () => fetchCampaignCalendar(campaignId),
    enabled: !!campaignId,
  });

  if (isLoading) {
    return (
      <Card className="overflow-hidden rounded-2xl border-border/50 shadow-studio-sm">
        <CardContent className="space-y-4 p-6 sm:p-7">
          <Skeleton className="h-10 w-2/3 rounded-xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="overflow-hidden rounded-2xl border-destructive/30 shadow-studio-sm">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-destructive">{(error as Error).message}</p>
          <Button variant="outline" size="sm" className="h-9 rounded-xl" onClick={() => refetch()}>
            {t('retry')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const calendar = data as CampaignCalendarResponse | undefined;
  const byWeek = calendar?.by_week ?? [];

  const postStatusLabel = (status: string) => {
    if (status === 'generated' || status === 'edited' || status === 'ready_for_final_review')
      return t('postWorkflowDraft');
    if (status === 'approved_final') return t('postWorkflowApproved');
    if (status === 'approved') return t('postWorkflowApproved');
    if (status === 'scheduled') return t('postScheduled');
    if (status === 'publishing') return t('postStatusPublishing');
    if (status === 'paused') return t('postStatusPausedLabel');
    if (status === 'canceled') return t('postCanceled');
    if (status === 'published') return t('postPublished');
    if (status === 'publish_failed') return t('postStatusPublishFailed');
    return status;
  };

  const calendarPostPresentation = (item: CalendarPostItem) => {
    if (
      publicationQueueAllPublished &&
      (item.status === 'approved_final' || item.status === 'approved')
    ) {
      return { pillKey: 'published' as const, label: t('postPublicationFinished') };
    }
    return { pillKey: postStatusToPillKey(item.status), label: postStatusLabel(item.status) };
  };

  return (
    <Card className="overflow-hidden rounded-2xl border-border/50 shadow-studio-sm">
      <CardContent className="p-0">
        <StudioSectionHeader
          icon={<CalendarDays className="h-5 w-5" strokeWidth={1.75} />}
          title={t('calendarView')}
          description={t('calendarViewDesc')}
          footnote={t('calendarPublicationHint')}
        />

        <div className="p-6 sm:p-7">
          {byWeek.length === 0 ? (
            <StudioEmptyState icon={CalendarDays} title={t('noMonthlyPlanning')} description={t('calendarViewDesc')} />
          ) : (
            <div className="space-y-8">
              {byWeek.map((weekBlock) => {
                const weekNum = weekBlock.week;
                const weekLabel = t(weekKeys[weekNum - 1] ?? 'week1');
                const count = weekBlock.by_date.reduce((acc, d) => acc + d.posts.length, 0);
                return (
                  <section
                    key={weekNum}
                    className="rounded-2xl border border-border/50 bg-card/40 p-4 shadow-studio-sm sm:p-5"
                  >
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h4 className="text-sm font-semibold tracking-tight text-foreground">{weekLabel}</h4>
                      <span className="text-xs font-medium tabular-nums text-muted-foreground">
                        {count} {count === 1 ? t('post') : t('postsCount')}
                      </span>
                    </div>
                    <div className="space-y-4">
                      {weekBlock.by_date.map(({ date: dateKey, posts: datePosts }) => (
                        <div key={dateKey} className="rounded-xl border border-border/40 bg-muted/10 p-3 sm:p-4">
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              {formatDateLabelInBrowserTz(dateKey, datePosts, language)}
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {datePosts.length} {datePosts.length === 1 ? t('post') : t('postsCount')}
                            </span>
                          </div>
                          <ul className="space-y-2">
                            {datePosts.map((item) => {
                              const { pillKey, label } = calendarPostPresentation(item);
                              return (
                              <li
                                key={item.post_id}
                                className={cn(
                                  'flex flex-col gap-3 rounded-xl border border-border/50 bg-background/95 p-3 transition-all',
                                  'sm:flex-row sm:items-center sm:justify-between',
                                  'hover:border-primary/20 hover:shadow-studio-sm'
                                )}
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <span className="w-14 shrink-0 text-sm tabular-nums text-muted-foreground">
                                    {formatTime(item.scheduled_at, language)}
                                  </span>
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted/70 ring-1 ring-border/50">
                                    {item.platform === 'instagram' ? (
                                      <Instagram className="h-4 w-4 text-pink-500" />
                                    ) : (
                                      <Linkedin className="h-4 w-4 text-[#0A66C2]" />
                                    )}
                                  </span>
                                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                                    {item.title || (language === 'es' ? 'Sin título' : 'Untitled')}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-2 sm:shrink-0">
                                  {item.scheduling_note ? (
                                    <span className="rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                                      {t('manualOverride')}
                                    </span>
                                  ) : null}
                                  <PublicationStatusPill status={pillKey}>
                                    {label}
                                  </PublicationStatusPill>
                                  {onReschedule &&
                                    !publicationQueueAllPublished &&
                                    (item.status === 'scheduled' || item.status === 'approved_final') && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 rounded-lg px-2 text-xs"
                                        onClick={() => onReschedule(item.post_id, item)}
                                      >
                                        {t('reschedule')}
                                      </Button>
                                    )}
                                  {onCancel &&
                                    !publicationQueueAllPublished &&
                                    item.status !== 'canceled' && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 rounded-lg px-2 text-xs text-destructive hover:text-destructive"
                                      onClick={() => onCancel(item.post_id)}
                                    >
                                      {t('cancelPost')}
                                    </Button>
                                  )}
                                </div>
                              </li>
                            );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
