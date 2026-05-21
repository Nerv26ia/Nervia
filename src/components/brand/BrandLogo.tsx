import { cn } from '@/lib/utils';

/** Public asset — keep in sync with `frontend/public/nervia-logo.png`. */
export const BRAND_LOGO_PATH = '/nervia-logo.png';

type BrandLogoProps = {
  /** Auth cards: full width up to ~280px. Sidebar: fits nav column. Header: compact strip height. */
  variant?: 'auth' | 'sidebar' | 'header';
  className?: string;
};

/**
 * Horizontal Nervia AI wordmark (PNG). Inverts in dark mode so black artwork stays visible on dark surfaces.
 */
export function BrandLogo({ variant = 'auth', className }: BrandLogoProps) {
  const variantClass =
    variant === 'auth'
      ? 'mx-auto h-auto w-full max-w-[280px]'
      : variant === 'sidebar'
        ? 'h-auto w-full max-w-[220px]'
        : variant === 'header'
          ? 'h-8 w-auto max-w-[140px] sm:max-w-[160px]'
          : '';

  return (
    <img
      src={BRAND_LOGO_PATH}
      alt="Nervia AI — Neural Intelligence for Scalable Systems"
      className={cn(
        'object-contain object-left select-none',
        'dark:invert',
        variantClass,
        className
      )}
      decoding="async"
    />
  );
}
