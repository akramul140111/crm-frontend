import { NextResponse, type NextRequest } from 'next/server';
import { gatewayPaths } from '@/lib/endpoints';
import { gatewayRequest } from '@/lib/server/gateway';
import { ACCESS_COOKIE, clearSessionCookies, requestHost } from '@/lib/server/session';
import { exchangeForSession } from '@/lib/server/token-route';

/** Log in: body is `{ email, password }`. */
export function POST(req: NextRequest) {
  return exchangeForSession(req, gatewayPaths.login);
}

/** Log out: revoke the session in identity (best effort) and drop the cookies. */
export async function DELETE(req: NextRequest) {
  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  if (accessToken) {
    await gatewayRequest({
      method: 'POST',
      path: gatewayPaths.logout,
      host: requestHost(req),
      accessToken,
    }).catch(() => undefined);
  }
  const res = new NextResponse(null, { status: 204 });
  clearSessionCookies(res);
  return res;
}
