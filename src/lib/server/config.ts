import 'server-only';

/** Server-only settings. Read lazily so `next build` works without them. */
export function serverConfig() {
  const gatewayUrl = process.env.GATEWAY_URL ?? 'http://localhost:8080';
  return {
    gatewayUrl: new URL(gatewayUrl),
    /** Secure cookies need HTTPS; off for plain-HTTP local development. */
    cookieSecure:
      (process.env.COOKIE_SECURE ?? (process.env.NODE_ENV === 'production' ? 'true' : 'false')) === 'true',
    /** Upstream timeout. The gateway itself gives up after 15 s. */
    timeoutMs: Number(process.env.GATEWAY_TIMEOUT_MS ?? 20_000),
    /** Local UI preview only; deliberately impossible to enable in production. */
    uiPreviewMode: process.env.NODE_ENV !== 'production' && process.env.UI_PREVIEW_MODE === 'true',
  };
}
