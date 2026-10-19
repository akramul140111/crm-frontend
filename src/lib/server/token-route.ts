import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { gatewayRequest, problemBody } from './gateway';
import { requestHost, setSessionCookies, type TokenResponse } from './session';

/**
 * Posts the request body to an identity endpoint that returns tokens (login, accept invitation),
 * stores the tokens in cookies and returns only `{ ok: true }` to the browser.
 */
export async function exchangeForSession(req: NextRequest, gatewayPath: string) {
  try {
    const upstream = await gatewayRequest({
      method: 'POST',
      path: gatewayPath,
      host: requestHost(req),
      correlationId: req.headers.get('x-correlation-id'),
      body: Buffer.from(await req.arrayBuffer()),
    });
    if (upstream.status !== 200) {
      return new NextResponse(new Uint8Array(upstream.body), {
        status: upstream.status,
        headers: { 'content-type': String(upstream.headers['content-type'] ?? 'application/json') },
      });
    }
    const tokens = JSON.parse(upstream.body.toString('utf8')) as TokenResponse;
    const res = NextResponse.json({ ok: true });
    setSessionCookies(res, tokens);
    return res;
  } catch {
    return NextResponse.json(problemBody(502, 'The API gateway is unreachable'), { status: 502 });
  }
}
