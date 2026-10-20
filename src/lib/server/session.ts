import 'server-only';
import type { NextRequest, NextResponse } from 'next/server';
import { gatewayPaths } from '../endpoints';
import { serverConfig } from './config';
import { gatewayRequest } from './gateway';

/** Tokens never reach browser JavaScript: both live in httpOnly cookies. */
export const ACCESS_COOKIE = 'cliq_at';
export const REFRESH_COOKIE = 'cliq_rt';
/** Permits local UI review without creating a credential-bearing session. */
export const PREVIEW_COOKIE = 'cliq_preview';
/** Matches identity's default REFRESH_TOKEN_TTL_SECONDS (30 days). */
const REFRESH_MAX_AGE = 30 * 24 * 3600;
/** Expire the access cookie a little early so we refresh before the gateway rejects it. */
const ACCESS_SKEW_SECONDS = 30;

export interface TokenResponse {
  tokenType: string;
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

export function requestHost(req: NextRequest): string {
  return req.headers.get('host') ?? 'localhost';
}

export function setSessionCookies(res: NextResponse, tokens: TokenResponse) {
  const secure = serverConfig().cookieSecure;
  const base = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
  res.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...base,
    maxAge: Math.max(tokens.expiresIn - ACCESS_SKEW_SECONDS, 1),
  });
  res.cookies.set(REFRESH_COOKIE, tokens.refreshToken, { ...base, maxAge: REFRESH_MAX_AGE });
}

export function clearSessionCookies(res: NextResponse) {
  res.cookies.delete(ACCESS_COOKIE);
  res.cookies.delete(REFRESH_COOKIE);
  res.cookies.delete(PREVIEW_COOKIE);
}

export function setPreviewCookie(res: NextResponse) {
  const secure = serverConfig().cookieSecure;
  res.cookies.set(PREVIEW_COOKIE, '1', { httpOnly: true, secure, sameSite: 'lax', path: '/' });
}

/**
 * Identity rotates the refresh token on every use, and a second use within 15 s is rejected.
 * Share one in-flight refresh per token so parallel requests from the same page don't race.
 */
const inflight = new Map<string, Promise<TokenResponse | null>>();

export function refreshSession(host: string, refreshToken: string): Promise<TokenResponse | null> {
  let pending = inflight.get(refreshToken);
  if (!pending) {
    pending = (async () => {
      try {
        const res = await gatewayRequest({
          method: 'POST',
          path: gatewayPaths.refresh,
          host,
          body: Buffer.from(JSON.stringify({ refreshToken })),
        });
        return res.status === 200 ? (JSON.parse(res.body.toString('utf8')) as TokenResponse) : null;
      } catch {
        return null;
      }
    })();
    inflight.set(refreshToken, pending);
    // Keep the result briefly so requests that arrive just after still reuse it.
    void pending.finally(() => setTimeout(() => inflight.delete(refreshToken), 10_000));
  }
  return pending;
}
