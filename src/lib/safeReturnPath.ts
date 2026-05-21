/** Key for remembering where to send the user after browser OAuth completes. */
export const OAUTH_POST_CONNECT_RETURN_KEY = 'nervia_oauth_post_connect_return';

export type OauthPostConnectReturn = { path: string; clientId: string };

/**
 * Returns a safe in-app path for redirects, or null.
 * Rejects protocol-relative URLs, schemes, and other open-redirect patterns.
 */
export function isSafeInternalReturnPath(raw: string | null | undefined): string | null {
  if (raw == null || raw === '') return null;
  let s: string;
  try {
    s = decodeURIComponent(raw.trim());
  } catch {
    return null;
  }
  if (!s.startsWith('/') || s.startsWith('//')) return null;
  if (s.includes('://') || s.includes('\\')) return null;
  if (s.length > 1024 || s.includes('\0')) return null;
  return s;
}

export function writeOauthPostConnectReturn(path: string, clientId: string): void {
  const safePath = isSafeInternalReturnPath(path);
  if (!safePath || !clientId.trim()) return;
  try {
    sessionStorage.setItem(
      OAUTH_POST_CONNECT_RETURN_KEY,
      JSON.stringify({ path: safePath, clientId: clientId.trim() } satisfies OauthPostConnectReturn)
    );
  } catch {
    // storage full or disabled
  }
}

/**
 * Reads and clears stored post-OAuth navigation intent.
 * Only returns a path when client id matches the OAuth callback client (prevents stale cross-client jumps).
 */
export function readConsumeOauthPostConnectReturn(expectedClientId: string | null | undefined): string | null {
  if (!expectedClientId) return null;
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(OAUTH_POST_CONNECT_RETURN_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    sessionStorage.removeItem(OAUTH_POST_CONNECT_RETURN_KEY);
  } catch {
    /* ignore */
  }
  try {
    const o = JSON.parse(raw) as { path?: string; clientId?: string };
    if (!o.path || !o.clientId || o.clientId !== expectedClientId) return null;
    return isSafeInternalReturnPath(o.path);
  } catch {
    return null;
  }
}
