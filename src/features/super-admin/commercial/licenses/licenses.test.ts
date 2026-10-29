import { describe, expect, it } from 'vitest'
import {
  daysToExpiry,
  emptyLicenseForm,
  isExpiringSoon,
  licenseSchema,
  licenseToForm,
  seatUsage,
  summarizeLicenses,
} from '@/features/super-admin/commercial/licenses/licenses'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')
const NOW = Date.parse('2026-10-20T16:00:00Z')

describe('summarizeLicenses', () => {
  it('counts licenses by status and the ones expiring soon', () => {
    const s = summarizeLicenses(mortgage.licenses)
    expect(s.total).toBe(mortgage.licenses.length)
    expect(s.active + s.expired + s.suspended).toBe(s.total)
    expect(s.expired).toBe(mortgage.licenses.filter((l) => l.status === 'EXPIRED').length)
    expect(s.suspended).toBeGreaterThan(0)
    expect(s.expiringSoon).toBe(
      mortgage.licenses.filter(
        (l) => l.status === 'ACTIVE' && Date.parse(l.expiresAt) - NOW <= 45 * 86_400_000,
      ).length,
    )
  })

  it('adds up the seats of active seat licenses only', () => {
    const s = summarizeLicenses(mortgage.licenses)
    const active = mortgage.licenses.filter((l) => l.kind === 'SEAT' && l.status === 'ACTIVE')
    expect(s.seatCapacity).toBe(active.reduce((sum, l) => sum + (l.seatsPurchased ?? 0), 0))
    expect(s.seatsUsed).toBe(active.reduce((sum, l) => sum + (l.seatsAssigned ?? 0), 0))
    expect(s.seatsAvailable).toBe(s.seatCapacity - s.seatsUsed)
    expect(s.seatsAvailable).toBeGreaterThan(0)
  })

  it('has separate figures for each CRM', () => {
    expect(summarizeLicenses(realtor.licenses).total).not.toBe(summarizeLicenses(mortgage.licenses).total)
    expect(summarizeLicenses(realtor.licenses).seatCapacity).not.toBe(
      summarizeLicenses(mortgage.licenses).seatCapacity,
    )
  })

  it('is all zero for no licenses', () => {
    expect(summarizeLicenses([])).toEqual({
      total: 0,
      active: 0,
      expired: 0,
      suspended: 0,
      expiringSoon: 0,
      seatCapacity: 0,
      seatsUsed: 0,
      seatsAvailable: 0,
    })
  })
})

describe('isExpiringSoon', () => {
  const active = mortgage.licenses.find((l) => l.status === 'ACTIVE')!

  it('is true for an active license that expires within 45 days, false further out', () => {
    expect(isExpiringSoon({ ...active, expiresAt: '2026-11-19T23:59:00Z' }, NOW)).toBe(true)
    expect(isExpiringSoon({ ...active, expiresAt: '2026-12-31T23:59:00Z' }, NOW)).toBe(false)
  })

  it('is false for a license that has expired, is suspended or expires exactly now', () => {
    expect(isExpiringSoon({ ...active, expiresAt: '2026-10-19T23:59:00Z' }, NOW)).toBe(false)
    expect(isExpiringSoon({ ...active, status: 'SUSPENDED', expiresAt: '2026-11-01T23:59:00Z' }, NOW)).toBe(
      false,
    )
    expect(isExpiringSoon({ ...active, expiresAt: '2026-10-20T16:00:00Z' }, NOW)).toBe(true)
  })

  it('counts the days to expiry, negative once passed', () => {
    expect(daysToExpiry({ ...active, expiresAt: '2026-10-30T16:00:00Z' }, NOW)).toBe(10)
    expect(daysToExpiry({ ...active, expiresAt: '2026-10-10T16:00:00Z' }, NOW)).toBe(-10)
  })
})

describe('seatUsage', () => {
  it('is the share of purchased seats that are assigned, and null for a module license', () => {
    const seat = mortgage.licenses.find((l) => l.kind === 'SEAT')!
    expect(seatUsage(seat)).toBeCloseTo(((seat.seatsAssigned ?? 0) / (seat.seatsPurchased ?? 1)) * 100, 5)
    expect(seatUsage(mortgage.licenses.find((l) => l.kind === 'MODULE')!)).toBeNull()
  })

  it('is null for a license with no seats bought, not a division by zero', () => {
    expect(seatUsage({ ...mortgage.licenses[0], seatsPurchased: 0, seatsAssigned: 0 })).toBeNull()
  })
})

describe('licenseSchema', () => {
  const valid = {
    ...emptyLicenseForm('2026-10-20'),
    name: 'Mortgage CRM seat license',
    tenantId: 'tenant_001',
    planId: 'mortgage_plan_gold',
    scope: 'Whole tenant',
    expiresOn: '2027-10-20',
    seatsPurchased: 5,
  }

  it('accepts a complete license', () => {
    expect(licenseSchema(0).safeParse(valid).success).toBe(true)
  })

  it.each([
    ['no name', { name: '' }],
    ['no customer', { tenantId: '' }],
    ['no plan', { planId: '' }],
    ['no scope', { scope: '' }],
    ['an expiry on the issue date', { expiresOn: '2026-10-20' }],
    ['an expiry before the issue date', { expiresOn: '2026-01-01' }],
    ['no seats on a seat license', { seatsPurchased: 0 }],
    ['negative seats', { seatsPurchased: -3 }],
    ['fractional seats', { seatsPurchased: 2.5 }],
  ])('rejects %s', (_label, change) => {
    expect(licenseSchema(0).safeParse({ ...valid, ...change }).success).toBe(false)
  })

  it('does not ask for seats on a module license', () => {
    expect(licenseSchema(0).safeParse({ ...valid, kind: 'MODULE', seatsPurchased: 0 }).success).toBe(true)
  })

  it('does not let a license go below the seats already assigned', () => {
    expect(licenseSchema(7).safeParse({ ...valid, seatsPurchased: 6 }).success).toBe(false)
    expect(licenseSchema(7).safeParse({ ...valid, seatsPurchased: 7 }).success).toBe(true)
  })

  it('turns a license into a form', () => {
    const lic = mortgage.licenses[0]
    expect(licenseToForm(lic)).toMatchObject({
      name: lic.name,
      issuedOn: lic.issuedAt.slice(0, 10),
      expiresOn: lic.expiresAt.slice(0, 10),
      seatsPurchased: lic.seatsPurchased,
    })
  })
})
