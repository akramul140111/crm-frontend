import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import credentials from '@/mocks/27-authentication/auth-credentials.json'
import users from '@/mocks/04-users-roles-permissions/users.json'
import { getSessionUser, type SessionUser } from '@/lib/auth/mock-users'

export type LoginError =
  'INVALID_CREDENTIALS' | 'ACCOUNT_DISABLED' | 'ACCOUNT_NOT_ACTIVATED' | 'ROLE_NOT_SUPPORTED'

export type LoginResult = { ok: true; user: SessionUser } | { ok: false; error: LoginError }

export const LOGIN_ERROR_MESSAGES: Record<LoginError, string> = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  ACCOUNT_DISABLED: 'This account is disabled. Contact your administrator.',
  ACCOUNT_NOT_ACTIVATED: 'This account has not been activated yet. Use the invitation link in your email.',
  ROLE_NOT_SUPPORTED: 'Your role does not have a dashboard yet.',
}

/** `mock-sha256$<salt>$<hex>`, where hex = sha256(`<salt>:<password>`). Demo fixtures only, never a real scheme. */
function matchesMockHash(password: string, stored: string): boolean {
  const [scheme, salt, expected] = stored.split('$')
  if (scheme !== 'mock-sha256' || !salt || !expected) return false
  const actual = createHash('sha256').update(`${salt}:${password}`).digest('hex')
  return actual.length === expected.length && timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
}

/**
 * Checks an email and password against the mock credentials (see src/mocks/27-authentication).
 * Wrong email and wrong password give the same error, so it can't be used to discover accounts.
 */
export function verifyLogin(email: string, password: string): LoginResult {
  const credential = credentials.find(
    (c) => c.subjectType === 'USER' && c.loginEmail.toLowerCase() === email.trim().toLowerCase(),
  )
  if (!credential?.passwordHash || !matchesMockHash(password, credential.passwordHash)) {
    // A pending account has no password, so it can only be reported after the email matches.
    if (credential?.status === 'PENDING_ACTIVATION' && !credential.passwordHash) {
      return { ok: false, error: 'ACCOUNT_NOT_ACTIVATED' }
    }
    return { ok: false, error: 'INVALID_CREDENTIALS' }
  }
  if (credential.status === 'DISABLED') return { ok: false, error: 'ACCOUNT_DISABLED' }
  if (credential.status !== 'ACTIVE') return { ok: false, error: 'ACCOUNT_NOT_ACTIVATED' }

  const user = getSessionUser(credential.subjectId)
  if (user) return { ok: true, user }

  // Right password, but no session: either the user record is inactive or their role has no dashboard.
  const record = users.find((u) => u.id === credential.subjectId)
  if (record && record.status !== 'ACTIVE') return { ok: false, error: 'ACCOUNT_DISABLED' }
  return { ok: false, error: 'ROLE_NOT_SUPPORTED' }
}
