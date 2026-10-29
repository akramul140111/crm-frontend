import { shortDate } from '@/features/notifications/notifications'
import leads from '@/mocks/05-lead-management/leads.json'
import borrowers from '@/mocks/06-mortgage-crm/borrowers.json'
import loans from '@/mocks/06-mortgage-crm/mortgage-loans.json'
import listings from '@/mocks/12-property-management/property-listings.json'

/**
 * Numbers for the CRM preview beside the login form, all computed from the mock data (src/mocks) so
 * they stay consistent with it: Mortgage loans, Realtor listings and leads. Decoration only, sample data.
 */

/** Loans that have ended, one way or another: they are not part of the pipeline. */
const FINISHED = new Set(['CLOSED', 'WITHDRAWN', 'DENIED', 'SUSPENDED'])
const CLOSED = new Set(['CLOSED'])
const STOPPED = new Set(['WITHDRAWN', 'DENIED', 'SUSPENDED'])

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** `CONDITIONALLY_APPROVED` as "Conditionally approved". */
export function statusLabel(status: string): string {
  const words = status.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export interface ShowcaseLoan {
  id: string
  loanNumber: string
  borrower: string
  status: string
  statusLabel: string
  /** Estimated closing date, as "Oct 28". */
  closing: string
}

export interface DonutSegment {
  label: string
  count: number
  /** Share of the whole, 0 to 1. */
  share: number
  /** Where the segment starts around the ring, 0 to 1. */
  start: number
}

export interface LeadBar {
  label: string
  count: number
  /** Height as a percentage of the tallest bar. */
  height: number
}

export function showcaseData(limit = 4) {
  const borrowerName = new Map(borrowers.map((b) => [b.id, b.fullName]))

  const openLoans = loans.filter((l) => !FINISHED.has(l.status))
  const pipelineVolume = openLoans.reduce((sum, l) => sum + l.loanAmount, 0)

  const activeListings = listings.filter((l) => l.status === 'ACTIVE').length
  const activeListingShare = listings.length === 0 ? 0 : Math.round((activeListings / listings.length) * 100)

  const temperatures = ['HOT', 'WARM', 'COLD', 'DEAD'] as const
  const counts = temperatures.map((t) => leads.filter((l) => l.temperature === t).length)
  const tallest = Math.max(...counts, 1)
  const leadBars: LeadBar[] = temperatures.map((temperature, index) => ({
    label: temperature.charAt(0) + temperature.slice(1).toLowerCase(),
    count: counts[index],
    height: Math.max(Math.round((counts[index] / tallest) * 100), 8),
  }))

  const closingSoon: ShowcaseLoan[] = openLoans
    .filter((l) => l.expectedClosingDate)
    .sort((a, b) => String(a.expectedClosingDate).localeCompare(String(b.expectedClosingDate)))
    .slice(0, Math.max(limit, 0))
    .map((l) => ({
      id: l.id,
      loanNumber: l.loanNumber,
      borrower: borrowerName.get(l.primaryBorrowerId) ?? 'Borrower',
      status: l.status,
      statusLabel: statusLabel(l.status),
      closing: shortDate(`${l.expectedClosingDate}T00:00:00Z`),
    }))

  const groups = [
    { label: 'Closed', matches: (status: string) => CLOSED.has(status) },
    { label: 'In process', matches: (status: string) => !FINISHED.has(status) },
    { label: 'Stopped', matches: (status: string) => STOPPED.has(status) },
  ]
  const groupCounts = groups.map((g) => loans.filter((l) => g.matches(l.status)).length)
  const total = groupCounts.reduce((sum, n) => sum + n, 0)
  let start = 0
  const segments: DonutSegment[] = groups.map((g, index) => {
    const share = total === 0 ? 0 : groupCounts[index] / total
    const segment = { label: g.label, count: groupCounts[index], share, start }
    start += share
    return segment
  })

  return {
    pipelineVolume: money.format(pipelineVolume),
    pipelineVolumeValue: pipelineVolume,
    openLoans: openLoans.length,
    activeListings,
    totalListings: listings.length,
    activeListingShare,
    totalLeads: leads.length,
    leadBars,
    closingSoon,
    loanStatus: { total, segments },
  }
}
