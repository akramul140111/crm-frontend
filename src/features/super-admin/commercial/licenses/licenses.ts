import { z } from 'zod'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { LICENSE_KINDS, type License } from '@/mocks/commercial/types'

const DAY_MS = 86_400_000

/** A license that expires within this many days counts as "expiring soon". */
export const EXPIRING_SOON_DAYS = 45

/** Whether an active license expires within the next 45 days. */
export const isExpiringSoon = (license: License, now = MOCK_NOW) => {
  if (license.status !== 'ACTIVE') return false
  const remaining = Date.parse(license.expiresAt) - now
  return remaining >= 0 && remaining <= EXPIRING_SOON_DAYS * DAY_MS
}

/** Days from the sample moment to the expiry; negative once it has passed. */
export const daysToExpiry = (license: License, now = MOCK_NOW) =>
  Math.ceil((Date.parse(license.expiresAt) - now) / DAY_MS)

export interface LicenseSummary {
  total: number
  active: number
  expired: number
  suspended: number
  expiringSoon: number
  /** Seats bought on active seat licenses. */
  seatCapacity: number
  seatsUsed: number
  seatsAvailable: number
}

export function summarizeLicenses(licenses: readonly License[], now = MOCK_NOW): LicenseSummary {
  const seatLicenses = licenses.filter((l) => l.kind === 'SEAT' && l.status === 'ACTIVE')
  const capacity = seatLicenses.reduce((sum, l) => sum + (l.seatsPurchased ?? 0), 0)
  const used = seatLicenses.reduce((sum, l) => sum + (l.seatsAssigned ?? 0), 0)
  return {
    total: licenses.length,
    active: licenses.filter((l) => l.status === 'ACTIVE').length,
    expired: licenses.filter((l) => l.status === 'EXPIRED').length,
    suspended: licenses.filter((l) => l.status === 'SUSPENDED').length,
    expiringSoon: licenses.filter((l) => isExpiringSoon(l, now)).length,
    seatCapacity: capacity,
    seatsUsed: used,
    seatsAvailable: capacity - used,
  }
}

/** The share of purchased seats that are assigned, in percent; null for a license with no seats. */
export const seatUsage = (license: License): number | null =>
  license.seatsPurchased ? ((license.seatsAssigned ?? 0) / license.seatsPurchased) * 100 : null

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The fields of the license form. `minSeats` is how many seats are assigned already (a license cannot go below). */
export const licenseSchema = (minSeats: number) =>
  z
    .object({
      name: z.string().trim().min(1, 'Enter a license name').max(80, 'Use 80 characters or fewer'),
      kind: z.enum(LICENSE_KINDS),
      tenantId: z.string().min(1, 'Choose a customer'),
      planId: z.string().min(1, 'Choose a plan'),
      scope: z.string().trim().min(1, 'Say what the license covers').max(140, 'Use 140 characters or fewer'),
      issuedOn: z.string().regex(DATE, 'Enter the issue date'),
      expiresOn: z.string().regex(DATE, 'Enter the expiry date'),
      seatsPurchased: z.coerce
        .number()
        .int('Use a whole number')
        .min(0, 'Cannot be negative')
        .max(10_000, 'Use 10,000 or fewer'),
    })
    .superRefine((value, ctx) => {
      if (DATE.test(value.issuedOn) && DATE.test(value.expiresOn) && value.expiresOn <= value.issuedOn) {
        ctx.addIssue({
          code: 'custom',
          path: ['expiresOn'],
          message: 'The license must expire after it is issued',
        })
      }
      if (value.kind === 'SEAT' && value.seatsPurchased < Math.max(1, minSeats)) {
        ctx.addIssue({
          code: 'custom',
          path: ['seatsPurchased'],
          message:
            minSeats > 0 ? `${minSeats} seats are assigned: buy at least that many` : 'Buy at least 1 seat',
        })
      }
    })

export type LicenseFormValues = z.infer<ReturnType<typeof licenseSchema>>
export type LicenseFormInput = z.input<ReturnType<typeof licenseSchema>>

export const emptyLicenseForm = (today: string): LicenseFormInput => ({
  name: '',
  kind: 'SEAT',
  tenantId: '',
  planId: '',
  scope: '',
  issuedOn: today,
  expiresOn: today,
  seatsPurchased: 1,
})

export const licenseToForm = (license: License): LicenseFormInput => ({
  name: license.name,
  kind: license.kind,
  tenantId: license.tenantId,
  planId: license.planId,
  scope: license.scope,
  issuedOn: license.issuedAt.slice(0, 10),
  expiresOn: license.expiresAt.slice(0, 10),
  seatsPurchased: license.seatsPurchased ?? 0,
})
