import type { NextRequest } from 'next/server';
import { exchangeForSession } from '@/lib/server/token-route';

/** Accept an invitation and sign in: body is `{ token, password, firstName?, lastName? }`. */
export function POST(req: NextRequest) {
  return exchangeForSession(req, '/api/v1/auth/invitations/accept');
}
