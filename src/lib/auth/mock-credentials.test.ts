import { describe, expect, it, vi } from 'vitest'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/features/auth/demo-accounts'
import { LOGIN_ERROR_MESSAGES, verifyLogin, type LoginError } from '@/lib/auth/mock-credentials'

// `server-only` throws when imported outside a server bundle.
vi.mock('server-only', () => ({}))

describe('verifyLogin: success', () => {
  it.each(DEMO_ACCOUNTS)('signs in the $label demo account', ({ email, role }) => {
    const result = verifyLogin(email, DEMO_PASSWORD)
    expect(result).toMatchObject({ ok: true, user: { email, role } })
  })

  it('ignores email case and surrounding spaces', () => {
    const result = verifyLogin('  AVERY.Lindqvist@CRM-Platform.example.com ', DEMO_PASSWORD)
    expect(result).toMatchObject({ ok: true, user: { id: 'user_001' } })
  })

  it('returns only the safe session fields', () => {
    const result = verifyLogin(DEMO_ACCOUNTS[0].email, DEMO_PASSWORD)
    expect(JSON.stringify(result)).not.toMatch(/hash|password/i)
  })
})

describe('verifyLogin: bad credentials', () => {
  it('rejects a wrong password', () => {
    expect(verifyLogin(DEMO_ACCOUNTS[0].email, 'wrong-password')).toEqual({
      ok: false,
      error: 'INVALID_CREDENTIALS',
    })
  })

  it('gives an unknown email the same error as a wrong password', () => {
    expect(verifyLogin('nobody@example.com', DEMO_PASSWORD)).toEqual({
      ok: false,
      error: 'INVALID_CREDENTIALS',
    })
  })

  it('rejects empty input and near-miss passwords', () => {
    expect(verifyLogin('', '')).toEqual({ ok: false, error: 'INVALID_CREDENTIALS' })
    expect(verifyLogin(DEMO_ACCOUNTS[0].email, '')).toEqual({ ok: false, error: 'INVALID_CREDENTIALS' })
    expect(verifyLogin(DEMO_ACCOUNTS[0].email, DEMO_PASSWORD.toLowerCase())).toEqual({
      ok: false,
      error: 'INVALID_CREDENTIALS',
    })
    expect(verifyLogin(DEMO_ACCOUNTS[0].email, `${DEMO_PASSWORD} `)).toEqual({
      ok: false,
      error: 'INVALID_CREDENTIALS',
    })
  })

  it('does not accept portal (customer) accounts at the staff login', () => {
    expect(verifyLogin('michael.turner@example.com', DEMO_PASSWORD)).toEqual({
      ok: false,
      error: 'INVALID_CREDENTIALS',
    })
  })
})

describe('verifyLogin: account states', () => {
  it('blocks a disabled account even with the right password', () => {
    // A White Label Admin whose reseller is suspended.
    expect(verifyLogin('hannah.brooks@reseller003.example.com', DEMO_PASSWORD)).toEqual({
      ok: false,
      error: 'ACCOUNT_DISABLED',
    })
    // A deactivated realtor.
    expect(verifyLogin('chloe.bennett@keystonerealty.example.com', DEMO_PASSWORD)).toEqual({
      ok: false,
      error: 'ACCOUNT_DISABLED',
    })
  })

  it('reports an invited account that has no password yet', () => {
    expect(verifyLogin('olivia.grant@bluepeak.example.com', 'anything')).toEqual({
      ok: false,
      error: 'ACCOUNT_NOT_ACTIVATED',
    })
  })

  it('rejects an active user whose role has no dashboard yet', () => {
    expect(verifyLogin('sofia.martinez@bluepeak.example.com', DEMO_PASSWORD)).toEqual({
      ok: false,
      error: 'ROLE_NOT_SUPPORTED',
    })
  })
})

describe('LOGIN_ERROR_MESSAGES', () => {
  it('has a message for every error code', () => {
    const codes: LoginError[] = [
      'INVALID_CREDENTIALS',
      'ACCOUNT_DISABLED',
      'ACCOUNT_NOT_ACTIVATED',
      'ROLE_NOT_SUPPORTED',
    ]
    for (const code of codes) expect(LOGIN_ERROR_MESSAGES[code].length).toBeGreaterThan(0)
  })
})
