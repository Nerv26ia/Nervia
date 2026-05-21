import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<string, string> = {
  published:
    'border-emerald-500/25 bg-emerald-500/[0.12] text-emerald-800 dark:text-emerald-300',
  failed: 'border-destructive/25 bg-destructive/[0.08] text-destructive',
  paused: 'border-amber-500/30 bg-amber-500/[0.1] text-amber-900 dark:text-amber-200',
  cancelled: 'border-border bg-muted/60 text-muted-foreground',
  publishing: 'border-primary/30 bg-primary/[0.1] text-primary',
  queued: 'border-sky-500/25 bg-sky-500/[0.1] text-sky-800 dark:text-sky-300',
  pending: 'border-sky-500/25 bg-sky-500/[0.08] text-sky-800 dark:text-sky-300',
  default: 'border-border bg-secondary/50 text-secondary-foreground',
};

type PublicationStatusPillProps = {
  status: string;
  children: React.ReactNode;
  className?: string;
};

/** Compact, investor-demo-ready status chip for publication tasks. */
export function PublicationStatusPill({ status, children, className }: PublicationStatusPillProps) {
  const key = String(status).toLowerCase();
  const style = STATUS_STYLES[key] ?? STATUS_STYLES.default;
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-xs font-medium leading-none tracking-tight',
        style,
        className
      )}
    >
      <span className="truncate">{children}</span>
    </span>
  );
}
