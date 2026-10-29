/**
 * Sample revenue entries that are not subscription charges, one dataset per CRM: payments a tenant made on top
 * of its subscription, white-label partner fees, and purchases of add-on modules, optional modules and AI
 * credit. The module names are the ones in the generated module catalog (`01-platform-administration/modules.json`,
 * categories ADD_ON and OPTIONAL). Subscription revenue itself comes from the transactions in `billing.ts`.
 *
 * There is at least one entry on every one of the last 30 days, so the Daily view of the Revenue Overview is
 * never empty. Nothing is random: a fixed generator makes the same entries on the server and in the browser.
 * The amounts, counts and the roughly seven percent of failed payments are illustrative, not real figures.
 */
import type { CrmModule } from '@/lib/crm-module'
import type { RevenueStream, RevenueStreamCategory } from '@/mocks/commercial/types'

const DAY = 86_400_000
/** The first day of the sample data, the same as the billing history. */
export const STREAMS_START = '2025-11-01'
/** The last day: the sample moment. */
export const STREAMS_END = '2026-10-20'

/** A small deterministic generator (mulberry32). */
function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface TenantSpec {
  id: string
  /** The first and last day the tenant buys things. */
  from: string
  to?: string
  weight: number
}

interface CrmSpec {
  seed: number
  /** Entries per day: at least `min`, up to `min + extra`. */
  min: number
  extra: number
  /** Multiplies every amount, so the smaller Realtor CRM earns less. */
  scale: number
  tenants: TenantSpec[]
  partners: Array<{ id: string; from: string; to?: string }>
}

const SPECS: Record<CrmModule, CrmSpec> = {
  mortgage: {
    seed: 4101,
    min: 1,
    extra: 2,
    scale: 1,
    tenants: [
      { id: 'tenant_001', from: '2025-11-01', weight: 3 },
      { id: 'tenant_003', from: '2025-11-20', weight: 4 },
      { id: 'tenant_004', from: '2026-01-15', weight: 2 },
      { id: 'tenant_006', from: '2025-11-01', weight: 1 },
      { id: 'tenant_007', from: '2026-03-01', to: '2026-09-30', weight: 1 },
    ],
    partners: [
      { id: 'reseller_001', from: '2025-11-01' },
      { id: 'reseller_002', from: '2025-11-01' },
      { id: 'reseller_003', from: '2026-04-08', to: '2026-09-30' },
    ],
  },
  realtor: {
    seed: 7302,
    min: 0,
    extra: 2,
    scale: 0.55,
    tenants: [
      { id: 'tenant_002', from: '2025-12-01', weight: 3 },
      { id: 'tenant_004', from: '2026-01-15', weight: 2 },
      { id: 'tenant_005', from: '2026-10-01', weight: 1 },
    ],
    partners: [
      { id: 'reseller_001', from: '2025-12-01' },
      { id: 'reseller_002', from: '2026-01-19' },
    ],
  },
}

/** What a category sells, with the usual price of each item. */
const CATALOG: Record<Exclude<RevenueStreamCategory, 'WHITE_LABEL_PARTNER'>, Array<[string, number]>> = {
  TENANT_PAYMENT: [
    ['Extra seat purchase', 29],
    ['Usage overage payment', 45],
    ['Onboarding service fee', 120],
    ['Late invoice settlement', 60],
  ],
  ADD_ON: [
    ['AI Drafting & Recommendations add-on', 49],
    ['AI Nurture Bot add-on', 59],
    ['Bulk DNC Scrubber add-on', 25],
    ['Email Marketing & Newsletter add-on', 39],
    ['E-Signature add-on', 35],
    ['Marketing & Social Media add-on', 45],
  ],
  OPTIONAL_MODULE: [
    ['AI Voice module', 79],
    ['Live Transfer module', 65],
    ['Outbound Dialing module', 55],
    ['Customer Screen Sharing module', 49],
  ],
  AI_CREDIT: [
    ['AI tokens 1,000,000 pack', 120],
    ['AI drafting credits', 40],
    ['AI voice minutes', 60],
  ],
}

const PARTNER_ITEMS: Array<[string, number]> = [
  ['Revenue share accrual', 34],
  ['White-label licence fee', 90],
  ['Partner setup fee', 150],
]

/** The share of entries that fall in each category. */
const WEIGHTS: Array<[RevenueStreamCategory, number]> = [
  ['TENANT_PAYMENT', 0.28],
  ['WHITE_LABEL_PARTNER', 0.14],
  ['ADD_ON', 0.22],
  ['OPTIONAL_MODULE', 0.16],
  ['AI_CREDIT', 0.2],
]

const pick = <T>(items: readonly T[], random: () => number) => items[Math.floor(random() * items.length)]
const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')
const inWindow = (day: string, from: string, to?: string) => day >= from && (!to || day <= to)

function build(crm: CrmModule): RevenueStream[] {
  const spec = SPECS[crm]
  const random = seeded(spec.seed)
  const entries: RevenueStream[] = []
  const last = Date.parse(`${STREAMS_END}T00:00:00Z`)
  const lastThirty = last - 29 * DAY

  for (let dayMs = Date.parse(`${STREAMS_START}T00:00:00Z`); dayMs <= last; dayMs += DAY) {
    const day = iso(dayMs).slice(0, 10)
    // Every one of the last 30 days has at least one entry.
    const minimum = dayMs >= lastThirty ? Math.max(1, spec.min) : spec.min
    const count = minimum + Math.floor(random() * (spec.extra + 1))
    for (let n = 0; n < count; n += 1) {
      let roll = random()
      let category: RevenueStreamCategory = 'TENANT_PAYMENT'
      for (const [name, weight] of WEIGHTS) {
        if (roll < weight) {
          category = name
          break
        }
        roll -= weight
      }

      let tenantId: string | null = null
      let resellerId: string | null = null
      let item: [string, number]
      if (category === 'WHITE_LABEL_PARTNER') {
        const partners = spec.partners.filter((p) => inWindow(day, p.from, p.to))
        if (partners.length === 0) continue
        resellerId = pick(partners, random).id
        item = pick(PARTNER_ITEMS, random)
      } else {
        const eligible = spec.tenants.filter((t) => inWindow(day, t.from, t.to))
        if (eligible.length === 0) continue
        const total = eligible.reduce((sum, t) => sum + t.weight, 0)
        let point = random() * total
        tenantId = eligible[eligible.length - 1].id
        for (const t of eligible) {
          if (point < t.weight) {
            tenantId = t.id
            break
          }
          point -= t.weight
        }
        item = pick(CATALOG[category], random)
      }

      const hour = 6 + Math.floor(random() * 14)
      const minute = Math.floor(random() * 60)
      const failed = random() < 0.07
      entries.push({
        id: `rs_${crm[0]}_${String(entries.length + 1).padStart(5, '0')}`,
        crm,
        category,
        tenantId,
        resellerId,
        description: item[0],
        amount: Math.round(item[1] * spec.scale * (0.85 + random() * 0.3) * 100) / 100,
        currency: 'USD',
        status: failed ? 'FAILED' : 'SUCCEEDED',
        occurredAt: iso(dayMs + hour * 3_600_000 + minute * 60_000),
      })
    }
  }
  return entries
}

export const mortgageRevenueStreams: RevenueStream[] = build('mortgage')
export const realtorRevenueStreams: RevenueStream[] = build('realtor')
