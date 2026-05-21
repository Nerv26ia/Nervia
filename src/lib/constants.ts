/**
 * Nervia brand and contact info.
 * - appUrl: this SaaS platform (app.nervia.io)
 * - site: company website (nervia.io)
 */
export const BRAND = {
  /** This app's canonical URL (SaaS platform). */
  appUrl: 'https://app.nervia.io',
  /** Company website. */
  site: 'https://nervia.io',
  /** Shown in UI; same mailbox as mailto/Gmail links (local-part casing is cosmetic). */
  supportEmail: 'Hola@nervia.io',
  /** Opens the user’s default mail app (can be blocked inside some nested UI handlers). */
  supportMailto: 'mailto:Hola@nervia.io',
  /** Gmail web “Compose” with To: set to support (works reliably in browser + from menus). */
  supportGmailComposeUrl: 'https://mail.google.com/mail/?view=cm&fs=1&to=hola%40nervia.io',
  instagram: 'https://instagram.com/nervia.io',
  linkedin: 'https://linkedin.com/company/nervia-io',
} as const;

/** Gmail web compose with To: set to the given address (empty falls back to NERVIA support). */
export function gmailComposeTo(toEmail: string): string {
  const to = toEmail.trim();
  if (!to) return BRAND.supportGmailComposeUrl;
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}`;
}
