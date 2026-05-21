import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type StudioSectionHeaderProps = {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  /** Extra content below description (e.g. helper line). */
  footnote?: ReactNode;
  className?: string;
};

/**
 * Shared header for campaign publishing blocks — consistent hierarchy and CTA alignment.
 */
export function StudioSectionHeader({
  icon,
  title,
  description,
  action,
  footnote,
  className,
}: StudioSectionHeaderProps) {
  return (
    <div
      className={cn(
        'border-b border-border/50 bg-gradient-to-br from-primary/[0.05] via-muted/15 to-transparent px-6 py-5 sm:px-7',
        className
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-1 ring-border/60">
            {icon}
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">{title}</h3>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
            {footnote ? <div className="pt-1 text-xs leading-relaxed text-muted-foreground/90">{footnote}</div> : null}
          </div>
        </div>
        {action ? <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">{action}</div> : null}
      </div>
    </div>
  );
}
