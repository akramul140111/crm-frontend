import type { NextRequest } from 'next/server';
import { gatewayPaths } from '@/lib/endpoints';
import { exchangeForSession } from '@/lib/server/token-route';

/** Accept an invitation and sign in: body is `{ token, password, firstName?, lastName? }`. */
export function POST(req: NextRequest) {
  return exchangeForSession(req, gatewayPaths.acceptInvitation);
}
