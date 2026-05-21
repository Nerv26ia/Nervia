/**
 * Server stores UTC instants; JSON may omit "Z" or ±offset (ambiguous in JS).
 * Without a suffix, ECMAScript parses ISO-like strings as *local* wall time — wrong for UTC rows.
 * Append Z when only a naive UTC timestamp is present so Date reflects the correct instant,
 * then Intl formats in the user's actual timezone (e.g. America/Mexico_City).
 */

const NAIVE_ISO_INSTANT =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?$/;

export function parseUtcInstantFromApi(raw: string | null | undefined): Date | null {
  if (raw == null || typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s) return null;

  if (/^\d{4}-\d{2}-\d{2} \d/.test(s)) {
    s = s.replace(' ', 'T');
  }

  if (NAIVE_ISO_INSTANT.test(s)) {
    const d = new Date(`${s}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Maps app language to BCP 47 locale for formatting (Mexico-focused Spanish). */
export function localeTagFromLanguage(language: 'es' | 'en'): string {
  return language === 'es' ? 'es-MX' : 'en-US';
}

export function formatLocalDateTimeFromApi(
  raw: string | null | undefined,
  localeTag: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = parseUtcInstantFromApi(raw);
  if (!d) return '—';
  return d.toLocaleString(localeTag, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  });
}

export function formatLocalDateFromApi(
  raw: string | null | undefined,
  localeTag: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = parseUtcInstantFromApi(raw);
  if (!d) return '—';
  return d.toLocaleDateString(localeTag, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  });
}

export function formatLocalTimeFromApi(
  raw: string | null | undefined,
  localeTag: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = parseUtcInstantFromApi(raw);
  if (!d) return '—';
  return d.toLocaleTimeString(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  });
}

/** `YYYY-MM-DD` for `<input type="date">` using local calendar date of the instant. */
export function localDateInputFromApi(raw: string | null | undefined): string | null {
  const d = parseUtcInstantFromApi(raw ?? null);
  if (!d) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** `HH:MM` for `<input type="time">` using local clock time of the instant. */
export function localTimeInputFromApi(raw: string | null | undefined): string | null {
  const d = parseUtcInstantFromApi(raw ?? null);
  if (!d) return null;
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}
