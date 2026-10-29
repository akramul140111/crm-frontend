/**
 * Operating costs of each CRM product, one record per cost line and month for the twelve months to
 * October 2026. The cost lines follow the features PDF (1.5 "Consumption Ledger": SMS credit, call-minute
 * and AI-token consumption) plus hosting and the other running costs of a SaaS product. Every provider is a
 * made-up "Mock ..." name and every amount is generated from a fixed table: none of it is a real provider
 * invoice or a live infrastructure expense. Payment processing fees are not stored here: the Cost Overview
 * works them out from the transactions, so they always match the Transaction Ledger.
 */
import type { CrmModule } from '@/lib/crm-module'
import type { CostCategory, CostRecord, CostStatus } from '@/mocks/commercial/types'

interface Line {
  category: Exclude<CostCategory, 'PAYMENT_PROCESSING'>
  description: string
  provider: string
  /** Monthly cost in November 2025 for the Mortgage CRM, in dollars. */
  base: number
  /** Growth per month. */
  growth: number
  /** Only the product it names has the line. */
  only?: CrmModule
  /** A line that is billed in some months only: it appears when (month index) % every === 0. */
  every?: number
}

const LINES: Line[] = [
  {
    category: 'INFRASTRUCTURE',
    description: 'Application hosting',
    provider: 'Mock Cloud Hosting',
    base: 260,
    growth: 0.018,
  },
  {
    category: 'INFRASTRUCTURE',
    description: 'Database cluster',
    provider: 'Mock Cloud Hosting',
    base: 175,
    growth: 0.015,
  },
  {
    category: 'AI_USAGE',
    description: 'AI drafting and recommendations (tokens)',
    provider: 'Mock LLM Provider',
    base: 140,
    growth: 0.04,
  },
  { category: 'AI_USAGE', description: 'AI voice calls', provider: 'Mock Voice AI', base: 90, growth: 0.06 },
  {
    category: 'COMMUNICATIONS',
    description: 'SMS delivery',
    provider: 'Mock SMS Carrier',
    base: 100,
    growth: 0.022,
  },
  {
    category: 'COMMUNICATIONS',
    description: 'Call minutes',
    provider: 'Mock Telephony Carrier',
    base: 80,
    growth: 0.02,
  },
  {
    category: 'STORAGE_BANDWIDTH',
    description: 'Document storage and transfer',
    provider: 'Mock Object Storage',
    base: 60,
    growth: 0.03,
  },
  {
    category: 'THIRD_PARTY',
    description: 'Credit report and verification APIs',
    provider: 'Mock Credit Data Provider',
    base: 125,
    growth: 0.012,
    only: 'mortgage',
  },
  {
    category: 'THIRD_PARTY',
    description: 'Listing and market data feed',
    provider: 'Mock MLS Data Feed',
    base: 125,
    growth: 0.012,
    only: 'realtor',
  },
  {
    category: 'THIRD_PARTY',
    description: 'E-signature envelopes',
    provider: 'Mock E-sign Service',
    base: 45,
    growth: 0.01,
  },
  {
    category: 'SUPPORT_OPERATIONS',
    description: 'Customer support and onboarding',
    provider: 'Internal operations',
    base: 200,
    growth: 0.008,
  },
  {
    category: 'OTHER',
    description: 'Compliance and audit tooling',
    provider: 'Mock GRC Suite',
    base: 70,
    growth: 0,
    every: 3,
  },
]

const SCALE: Record<CrmModule, number> = { mortgage: 1, realtor: 0.22 }

export const COST_MONTHS = [
  '2025-11',
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
] as const

/** A small, fixed wobble (about plus or minus six percent) so the months are not all alike. */
const wobble = (monthIndex: number, lineIndex: number) => 0.94 + ((monthIndex * 7 + lineIndex * 3) % 13) / 100

function build(crm: CrmModule): CostRecord[] {
  const records: CostRecord[] = []
  const lines = LINES.filter((line) => !line.only || line.only === crm)
  COST_MONTHS.forEach((period, monthIndex) => {
    lines.forEach((line, lineIndex) => {
      if (line.every && monthIndex % line.every !== 0) return
      const amount =
        Math.round(
          line.base * SCALE[crm] * (1 + line.growth) ** monthIndex * wobble(monthIndex, lineIndex) * 100,
        ) / 100
      const current = period === '2026-10'
      // One line is under review: the September AI voice invoice was higher than the usage log showed.
      const status: CostStatus = current
        ? 'ACCRUED'
        : period === '2026-09' && line.description === 'AI voice calls'
          ? 'IN_REVIEW'
          : 'POSTED'
      const [year, month] = period.split('-').map(Number)
      records.push({
        id: `cost_${crm[0]}_${period}_${String(lineIndex + 1).padStart(2, '0')}`,
        crm,
        category: line.category,
        description: line.description,
        provider: line.provider,
        amount,
        currency: 'USD',
        period,
        status,
        recordedAt: new Date(Date.UTC(year, current ? month - 1 : month, current ? 20 : 3, 9))
          .toISOString()
          .replace('.000Z', 'Z'),
        tenantId: null,
      })
    })
  })
  return records
}

export const mortgageCosts: CostRecord[] = build('mortgage')
export const realtorCosts: CostRecord[] = build('realtor')
