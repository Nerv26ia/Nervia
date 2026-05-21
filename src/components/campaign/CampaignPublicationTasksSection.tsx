import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicationExecutionLog } from '@/services/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StudioSectionHeader } from '@/components/premium/StudioSectionHeader';
import { PublicationStatusPill } from '@/components/premium/PublicationStatusPill';
import { StudioEmptyState } from '@/components/premium/StudioEmptyState';
import type { Language, TranslationKey } from '@/lib/i18n';
import { useTranslation } from '@/lib/i18n';
import {
  fetchPublicationSummary,
  fetchPublicationTasks,
  materializeCampaignPublications,
  pausePublicationTask,
  cancelPublicationTask,
  retryPublicationTask,
  fetchPublicationTaskLogs,
  type PublicationTask,
} from '@/services/api';
import {
  Activity,
  Clock,
  Loader2,
  ListTodo,
  PackagePlus,
  Pause,
  Play,
  XCircle,
  ScrollText,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatLocalDateTimeFromApi, localeTagFromLanguage } from '@/lib/dateTime';

type Props = {
  campaignId: string;
  language: Language;
  showMaterialize: boolean;
};

function ExecutionAttemptRow({
  ex,
  locale,
  t,
}: {
  ex: PublicationExecutionLog;
  locale: string;
  t: (key: TranslationKey) => string;
}) {
  const ac = ex.audit_context && typeof ex.audit_context === 'object' ? ex.audit_context : {};
  const result = (typeof ex.result === 'string' && ex.result) || (typeof ac.result === 'string' ? ac.result : null);
  const source = typeof ac.publish_source === 'string' ? ac.publish_source : null;
  const ok = result === 'success';
  return (
    <li className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-medium">
          #{ex.attempt_number} · HTTP {ex.http_status ?? '—'}
          {result ? (
            <span className={ok ? ' ml-2 text-emerald-600 dark:text-emerald-400' : ' ml-2 text-destructive'}>
              · {t('executionResult')}: {result}
            </span>
          ) : null}
        </span>
        <span className="tabular-nums">{formatDt(ex.started_at, locale)}</span>
      </div>
      {source ? (
        <p className="text-[11px] text-muted-foreground">
          {t('publishSource')}: <span className="font-mono">{source}</span>
        </p>
      ) : null}
      {typeof ac.scheduled_at === 'string' ? (
        <p className="text-[11px] text-muted-foreground">
          {t('auditScheduledAt')}:{' '}
          <span className="tabular-nums">{formatDt(ac.scheduled_at, locale)}</span>
        </p>
      ) : null}
      {ex.external_publication_id ? (
        <p className="text-[11px] text-muted-foreground break-all">
          ID: {ex.external_publication_id}
        </p>
      ) : null}
      {(ex.error_detail || ex.error_code) && (
        <p className="text-xs leading-relaxed text-destructive break-words">
          {ex.error_code}: {ex.error_detail}
        </p>
      )}
    </li>
  );
}

function formatDt(iso: string | null | undefined, localeTag: string) {
  return formatLocalDateTimeFromApi(iso, localeTag, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function CampaignPublicationTasksSection({ campaignId, language, showMaterialize }: Props) {
  const t = useTranslation(language);
  const queryClient = useQueryClient();
  const locale = localeTagFromLanguage(language);

  const [logsTaskId, setLogsTaskId] = useState<string | null>(null);

  const tasksQuery = useQuery({
    queryKey: ['publication-tasks', campaignId],
    queryFn: () => fetchPublicationTasks(campaignId),
    enabled: !!campaignId,
    // Worker updates tasks out-of-band; poll while anything is still in-flight so the UI matches LinkedIn reality.
    refetchInterval: (q) => {
      const list = (q.state.data ?? []) as PublicationTask[];
      const active = list.some((t) => ['pending', 'queued', 'publishing'].includes(String(t.status)));
      return active ? 10_000 : false;
    },
  });

  const shouldPollPublicationSummary = useMemo(() => {
    const list = tasksQuery.data ?? [];
    return list.some((t) => ['pending', 'queued', 'publishing'].includes(String(t.status)));
  }, [tasksQuery.data]);

  const summaryQuery = useQuery({
    queryKey: ['publication-summary', campaignId],
    queryFn: () => fetchPublicationSummary(campaignId),
    enabled: !!campaignId,
    refetchInterval: shouldPollPublicationSummary ? 10_000 : false,
  });

  const logsQuery = useQuery({
    queryKey: ['publication-task-logs', logsTaskId],
    queryFn: () => fetchPublicationTaskLogs(logsTaskId!),
    enabled: !!logsTaskId,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['publication-summary', campaignId] });
    queryClient.invalidateQueries({ queryKey: ['publication-tasks', campaignId] });
    queryClient.invalidateQueries({ queryKey: ['campaign-calendar', campaignId] });
    queryClient.invalidateQueries({ queryKey: ['plan', campaignId] });
  };

  const materializeMutation = useMutation({
    mutationFn: () => materializeCampaignPublications(campaignId),
    onSuccess: (data) => {
      invalidate();
      const summary = `${t('materializeSuccess')} · ${t('tasksCreated')}: ${data.created}, ${t('tasksSkipped')}: ${data.skipped}`;
      const skipHints =
        data.skipped > 0 && data.skip_reasons?.length
          ? data.skip_reasons
              .slice(0, 5)
              .join(' · ')
              .slice(0, 400)
          : undefined;
      if (skipHints) {
        toast.success(summary, { description: skipHints });
      } else {
        toast.success(summary);
      }
    },
    onError: (err: Error) => toast.error(err.message || t('errorGeneric')),
  });

  const pauseMut = useMutation({
    mutationFn: (id: string) => pausePublicationTask(id),
    onSuccess: () => {
      invalidate();
      toast.success(language === 'es' ? 'Tarea pausada' : 'Task paused');
    },
    onError: (err: Error) => toast.error(err.message || t('errorGeneric')),
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => cancelPublicationTask(id),
    onSuccess: () => {
      invalidate();
      toast.success(language === 'es' ? 'Tarea cancelada' : 'Task cancelled');
    },
    onError: (err: Error) => toast.error(err.message || t('errorGeneric')),
  });

  const retryMut = useMutation({
    mutationFn: (id: string) => retryPublicationTask(id),
    onSuccess: () => {
      invalidate();
      toast.success(language === 'es' ? 'Reintento en cola' : 'Retry queued');
    },
    onError: (err: Error) => toast.error(err.message || t('errorGeneric')),
  });

  const loading = summaryQuery.isLoading || tasksQuery.isLoading;
  const tasks = tasksQuery.data ?? [];

  const taskStatusKey = (s: string): TranslationKey => {
    const m: Record<string, TranslationKey> = {
      pending: 'publicationTaskStatus_pending',
      queued: 'publicationTaskStatus_queued',
      publishing: 'publicationTaskStatus_publishing',
      published: 'publicationTaskStatus_published',
      failed: 'publicationTaskStatus_failed',
      paused: 'publicationTaskStatus_paused',
      cancelled: 'publicationTaskStatus_cancelled',
    };
    return m[s] ?? 'publicationTaskStatus_pending';
  };

  const summaryEntries = summaryQuery.data ? Object.entries(summaryQuery.data.by_status || {}) : [];

  return (
    <>
      <Card className="overflow-hidden rounded-2xl border-border/50 shadow-studio-sm">
        <CardContent className="p-0">
          <StudioSectionHeader
            icon={<ListTodo className="h-5 w-5" strokeWidth={1.75} />}
            title={t('publicationQueue')}
            description={t('publicationQueueDesc')}
            footnote={!showMaterialize ? t('materializeTasksDesc') : undefined}
            action={
              showMaterialize ? (
                <Button
                  onClick={() => materializeMutation.mutate()}
                  disabled={materializeMutation.isPending}
                  size="lg"
                  className="h-11 w-full gap-2 shadow-studio-sm sm:w-auto"
                >
                  {materializeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}
                  {t('materializeTasks')}
                </Button>
              ) : undefined
            }
          />

          <div className="space-y-8 p-6 sm:p-7">
            {loading ? (
              <Skeleton className="h-24 w-full rounded-2xl" />
            ) : summaryQuery.data && summaryEntries.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {summaryEntries.map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-2xl border border-border/50 bg-card/80 px-4 py-3 shadow-studio-sm"
                  >
                    <div className="mb-2">
                      <PublicationStatusPill status={k}>{t(taskStatusKey(k))}</PublicationStatusPill>
                    </div>
                    <p className="text-2xl font-bold tabular-nums tracking-tight text-foreground">{v}</p>
                  </div>
                ))}
                <div className="col-span-2 rounded-2xl border border-border/50 bg-gradient-to-br from-primary/[0.06] to-transparent px-4 py-3 shadow-studio-sm sm:col-span-1 lg:col-span-1">
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    {t('nextRun')}
                  </div>
                  <p className="text-sm font-semibold text-foreground">{formatDt(summaryQuery.data.next_run_at ?? null, locale)}</p>
                </div>
              </div>
            ) : !loading && summaryQuery.data ? (
              <p className="text-center text-sm text-muted-foreground">{t('noPublicationTasksDesc')}</p>
            ) : null}

            {loading ? (
              <Skeleton className="h-56 w-full rounded-2xl" />
            ) : tasks.length === 0 ? (
              <StudioEmptyState icon={Activity} title={t('noPublicationTasks')} description={t('noPublicationTasksDesc')} />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border/50 bg-card/40 shadow-studio-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/50 hover:bg-transparent bg-muted/25">
                      <TableHead className="h-12 w-[120px] pl-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('status')}
                      </TableHead>
                      <TableHead className="h-12 min-w-[130px] text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('scheduledAt')}
                      </TableHead>
                      <TableHead className="h-12 min-w-[100px] text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Post
                      </TableHead>
                      <TableHead className="h-12 min-w-[240px] pr-5 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('actions')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tasks.map((task: PublicationTask) => (
                      <TableRow key={task.id} className="group border-border/40 transition-colors hover:bg-muted/20">
                        <TableCell className="align-top pl-5">
                          <PublicationStatusPill status={String(task.status)}>{t(taskStatusKey(String(task.status)))}</PublicationStatusPill>
                          {task.last_error_message ? (
                            <p className="mt-2 max-w-[220px] text-[11px] leading-snug text-destructive">{task.last_error_message}</p>
                          ) : null}
                        </TableCell>
                        <TableCell className="align-top text-sm tabular-nums text-muted-foreground">{formatDt(task.scheduled_at, locale)}</TableCell>
                        <TableCell className="align-top font-mono text-xs text-muted-foreground">{task.post_id.slice(0, 8)}…</TableCell>
                        <TableCell className="align-top pr-5 text-right">
                          <TaskActions
                            task={task}
                            onPause={() => pauseMut.mutate(task.id)}
                            onCancel={() => cancelMut.mutate(task.id)}
                            onRetry={() => retryMut.mutate(task.id)}
                            onLogs={() => setLogsTaskId(task.id)}
                            busy={pauseMut.isPending || cancelMut.isPending || retryMut.isPending}
                            t={t}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Sheet open={!!logsTaskId} onOpenChange={(o) => !o && setLogsTaskId(null)}>
        <SheetContent className="flex w-full flex-col border-l border-border/60 bg-background/95 backdrop-blur-sm sm:max-w-md">
          <SheetHeader className="space-y-3 border-b border-border/50 pb-5 text-left">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ScrollText className="h-4 w-4" />
              </span>
              <SheetTitle className="text-lg font-semibold">{t('taskLogsTitle')}</SheetTitle>
            </div>
            <SheetDescription className="break-all font-mono text-[11px] leading-relaxed text-muted-foreground">{logsTaskId}</SheetDescription>
          </SheetHeader>
          <ScrollArea className="mt-4 flex-1 pr-3">
            {logsQuery.isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t('loading')}
              </div>
            ) : logsQuery.data ? (
              <div className="space-y-8 pb-8">
                <section className="rounded-xl border border-border/50 bg-muted/10 p-4 text-xs leading-relaxed">
                  <h4 className="mb-2 font-semibold uppercase tracking-wide text-muted-foreground">{t('taskAuditContextTitle')}</h4>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-muted-foreground">
                    <dt className="text-foreground/70">{t('auditPlatform')}</dt>
                    <dd>{logsQuery.data.task_summary.platform ?? '—'}</dd>
                    <dt className="text-foreground/70">{t('auditAccount')}</dt>
                    <dd className="break-all">
                      {logsQuery.data.task_summary.social_account_label ?? '—'}{' '}
                      <span className="text-muted-foreground/80">({logsQuery.data.task_summary.social_account_id.slice(0, 8)}…)</span>
                    </dd>
                    <dt className="text-foreground/70">{t('auditClientId')}</dt>
                    <dd className="break-all font-mono">{logsQuery.data.task_summary.client_id ?? '—'}</dd>
                    <dt className="text-foreground/70">{t('auditCampaignId')}</dt>
                    <dd className="break-all font-mono">{logsQuery.data.task_summary.campaign_id}</dd>
                    <dt className="text-foreground/70">{t('auditPostTitle')}</dt>
                    <dd>{logsQuery.data.task_summary.post_title?.trim() || logsQuery.data.task_summary.post_id}</dd>
                    <dt className="text-foreground/70">{t('auditScheduledAt')}</dt>
                    <dd className="tabular-nums">{formatDt(logsQuery.data.task_summary.scheduled_at, locale)}</dd>
                  </dl>
                </section>
                <section>
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('executions')}</h4>
                  <ul className="space-y-3">
                    {logsQuery.data.executions.length === 0 ? (
                      <li className="text-sm text-muted-foreground">{t('executionLogEmpty')}</li>
                    ) : (
                      logsQuery.data.executions.map((ex) => (
                        <ExecutionAttemptRow key={ex.id} ex={ex} locale={locale} t={t} />
                      ))
                    )}
                  </ul>
                </section>
                <Separator className="bg-border/50" />
                <section>
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('statusHistory')}</h4>
                  <ul className="space-y-3">
                    {logsQuery.data.history.map((h) => (
                      <li key={h.id} className="border-l-2 border-primary/35 pl-4 text-sm">
                        <span className="text-xs tabular-nums text-muted-foreground">{formatDt(h.created_at ?? '', locale)}</span>
                        <p className="mt-0.5 leading-snug">
                          {h.from_status ?? '∅'} → <strong className="font-semibold text-foreground">{h.to_status}</strong>
                          {h.reason ? <span className="text-muted-foreground"> · {h.reason}</span> : null}
                          {h.actor_user_id ? (
                            <span className="block text-[11px] text-muted-foreground">
                              {t('actorUserId')}: <span className="font-mono">{h.actor_user_id.slice(0, 8)}…</span>
                            </span>
                          ) : null}
                          {h.extra_data && typeof h.extra_data === 'object' && 'control' in h.extra_data ? (
                            <span className="mt-1 block font-mono text-[10px] leading-snug text-muted-foreground/90 break-all">
                              {JSON.stringify(h.extra_data)}
                            </span>
                          ) : null}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('errorGeneric')}</p>
            )}
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </>
  );
}

function TaskActions({
  task,
  onPause,
  onCancel,
  onRetry,
  onLogs,
  busy,
  t,
}: {
  task: PublicationTask;
  onPause: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onLogs: () => void;
  busy: boolean;
  t: (key: TranslationKey) => string;
}) {
  const s = String(task.status);
  const canPause = ['pending', 'queued'].includes(s);
  const canCancel = ['pending', 'queued', 'paused', 'failed'].includes(s);
  const canRetry = s === 'failed' || s === 'paused';

  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      <Button type="button" variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={onLogs}>
        <ScrollText className="h-3.5 w-3.5" />
        {t('viewLogs')}
      </Button>
      {canPause && (
        <Button type="button" variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={busy} onClick={onPause}>
          <Pause className="h-3.5 w-3.5" />
          {t('pauseTask')}
        </Button>
      )}
      {canCancel && s !== 'cancelled' && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1 border-destructive/35 text-xs text-destructive hover:bg-destructive/10"
          disabled={busy}
          onClick={onCancel}
        >
          <XCircle className="h-3.5 w-3.5" />
          {t('cancelTask')}
        </Button>
      )}
      {canRetry && (
        <Button type="button" size="sm" className="h-8 gap-1 text-xs" disabled={busy} onClick={onRetry}>
          <Play className="h-3.5 w-3.5" />
          {t('retryTask')}
        </Button>
      )}
    </div>
  );
}
