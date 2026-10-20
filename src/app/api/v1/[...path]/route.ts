import { NextResponse, type NextRequest } from 'next/server';
import { gatewayRequest, problemBody, type GatewayResponse } from '@/lib/server/gateway';
import {
  ACCESS_COOKIE,
  PREVIEW_COOKIE,
  REFRESH_COOKIE,
  refreshSession,
  requestHost,
  setSessionCookies,
  type TokenResponse,
} from '@/lib/server/session';

/** Response headers worth passing back to the browser. */
const PASS_HEADERS = [
  'content-type',
  'x-correlation-id',
  'retry-after',
  'ratelimit-limit',
  'ratelimit-remaining',
];

/**
 * Backend-for-frontend: forwards /api/v1/* to the API gateway with the bearer token from the
 * httpOnly cookie, and refreshes the session once when the access token is missing or rejected.
 */
async function handle(req: NextRequest, ctx: RouteContext<'/api/v1/[...path]'>) {
  if (req.cookies.has(PREVIEW_COOKIE)) {
    return NextResponse.json(problemBody(503, 'API data is unavailable in local UI preview mode'), {
      status: 503,
    });
  }
  const { path } = await ctx.params;
  const target = `/api/v1/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const host = requestHost(req);
  const body =
    req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.from(await req.arrayBuffer());
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  let accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  let refreshed: TokenResponse | null = null;

  const send = (token?: string) =>
    gatewayRequest({
      method: req.method,
      path: target,
      host,
      accessToken: token,
      correlationId: req.headers.get('x-correlation-id'),
      contentType: req.headers.get('content-type'),
      body,
    });

  let upstream: GatewayResponse;
  try {
    if (!accessToken && refreshToken) {
      refreshed = await refreshSession(host, refreshToken);
      accessToken = refreshed?.accessToken;
    }
    upstream = await send(accessToken);
    if (upstream.status === 401 && refreshToken && !refreshed) {
      refreshed = await refreshSession(host, refreshToken);
      if (refreshed) upstream = await send(refreshed.accessToken);
    }
  } catch {
    return NextResponse.json(problemBody(502, 'The API gateway is unreachable'), { status: 502 });
  }

  const headers = new Headers();
  for (const name of PASS_HEADERS) {
    const value = upstream.headers[name];
    if (typeof value === 'string') headers.set(name, value);
  }
  const res = new NextResponse(
    upstream.status === 204 || upstream.status === 304 ? null : new Uint8Array(upstream.body),
    {
      status: upstream.status,
      headers,
    },
  );
  if (refreshed) setSessionCookies(res, refreshed);
  return res;
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
