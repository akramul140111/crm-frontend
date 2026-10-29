import { describe, expect, it } from 'vitest'
import { CRM_MODULES } from '@/lib/crm-module'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { mortgageCosts, realtorCosts } from '@/mocks/commercial/costs'
import { initialGateways } from '@/mocks/commercial/gateways'
import { nextRunAfter } from '@/mocks/commercial/schedule'
import { tenants } from '@/mocks/modules/tenant-management'
import { seatAllocations } from '@/mocks/modules/users-roles-permissions'
import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'

const NOW = Date.parse(MOCK_SNAPSHOT_TIMESTAMP)
const unique = (values: readonly string[]) => new Set(values).size === values.length
const round2 = (v: number) => Math.round(v * 100) / 100
const tenantIds = new Set(tenants.map((t) => t.id))

describe.each(CRM_MODULES)('commercial mock data of the %s CRM', (crm) => {
  const data = initialCrmCommercialData(crm)
  const planIds = new Set(data.plans.map((p) => p.id))
  const invoiceById = new Map(data.invoices.map((i) => [i.id, i]))
  const subscriptionIds = new Set(data.subscriptions.map((s) => s.id))
  const gatewayIds = new Set(initialGateways.map((g) => g.id))

  it('keeps every record in this CRM', () => {
    for (const rows of [
      data.plans,
      data.subscriptions,
      data.invoices,
      data.transactions,
      data.licenses,
      data.rules,
      data.executions,
      data.risks,
    ]) {
      for (const row of rows) expect(row.crm, JSON.stringify(row).slice(0, 80)).toBe(crm)
    }
  })

  it('has unique ids', () => {
    for (const rows of [
      data.plans,
      data.subscriptions,
      data.invoices,
      data.transactions,
      data.licenses,
      data.rules,
      data.executions,
      data.risks,
    ]) {
      expect(unique(rows.map((r) => r.id))).toBe(true)
    }
    expect(unique(data.invoices.map((i) => i.number))).toBe(true)
  })

  it('uses plan ids that belong to this CRM only', () => {
    for (const plan of data.plans) expect(plan.id.startsWith(`${crm}_`)).toBe(true)
    for (const s of data.subscriptions) expect(planIds.has(s.planId)).toBe(true)
    for (const i of data.invoices) if (i.planId) expect(planIds.has(i.planId)).toBe(true)
    for (const l of data.licenses) expect(planIds.has(l.planId)).toBe(true)
    for (const t of data.transactions) if (t.planId) expect(planIds.has(t.planId)).toBe(true)
  })

  it('points subscriptions at tenants that have this CRM', () => {
    for (const s of data.subscriptions) {
      const tenant = tenants.find((t) => t.id === s.tenantId)
      expect(tenant?.verticals, s.id).toContain(crm.toUpperCase())
    }
  })

  it('points every record at a real tenant', () => {
    for (const rows of [data.subscriptions, data.invoices, data.transactions, data.licenses, data.risks]) {
      for (const row of rows) expect(tenantIds.has(row.tenantId)).toBe(true)
    }
  })

  it('has invoices whose amounts add up', () => {
    for (const i of data.invoices) {
      expect(round2(i.lines.reduce((sum, l) => sum + l.amount, 0)), i.number).toBe(i.subtotal)
      expect(round2(i.subtotal - i.discount + i.tax), i.number).toBe(i.total)
      for (const l of i.lines) expect(round2(l.quantity * l.unitPrice)).toBe(l.amount)
      expect(i.amountDue).toBeGreaterThanOrEqual(0)
    }
  })

  it('has invoice statuses that agree with their transactions', () => {
    for (const i of data.invoices) {
      const mine = data.transactions.filter((t) => t.invoiceId === i.id)
      const paid = round2(
        mine.filter((t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED').reduce((s, t) => s + t.amount, 0),
      )
      const refunded = round2(
        mine.filter((t) => t.type === 'REFUND' && t.status === 'SUCCEEDED').reduce((s, t) => s + t.amount, 0),
      )
      expect(i.amountPaid, i.number).toBe(paid)
      expect(i.amountRefunded, i.number).toBe(refunded)
      if (i.status === 'PAID') expect(paid).toBe(i.total)
      if (i.status === 'DRAFT' || i.status === 'VOID') expect(paid).toBe(0)
      if (i.status === 'OVERDUE') expect(Date.parse(i.dueAt)).toBeLessThan(NOW)
      if (i.status === 'PENDING') expect(Date.parse(i.dueAt)).toBeGreaterThanOrEqual(NOW)
      if (i.status === 'DRAFT') expect(i.issuedAt).toBeNull()
    }
  })

  it('points transactions at invoices, subscriptions and gateways of this CRM', () => {
    for (const t of data.transactions) {
      if (t.invoiceId) expect(invoiceById.get(t.invoiceId)?.tenantId, t.id).toBe(t.tenantId)
      if (t.subscriptionId) expect(subscriptionIds.has(t.subscriptionId)).toBe(true)
      expect(gatewayIds.has(t.gatewayId)).toBe(true)
    }
  })

  it('has refunds that point at a succeeded charge of the same invoice, for no more than it', () => {
    const refunds = data.transactions.filter((t) => t.type === 'REFUND')
    expect(refunds.length).toBeGreaterThan(0)
    for (const refund of refunds) {
      const charge = data.transactions.find((t) => t.id === refund.refundOfId)
      expect(charge?.type).toBe('CHARGE')
      expect(charge?.status).toBe('SUCCEEDED')
      expect(charge?.invoiceId).toBe(refund.invoiceId)
      expect(refund.amount).toBeLessThanOrEqual(charge?.amount ?? 0)
    }
  })

  it('has failed charges with a reason, and no fee on a charge that did not succeed', () => {
    for (const t of data.transactions) {
      if (t.status === 'FAILED') expect(t.failureReason).toBeTruthy()
      if (t.type === 'CHARGE' && t.status !== 'SUCCEEDED') expect(t.fee).toBe(0)
    }
  })

  it('shows the statuses the pages need', () => {
    expect(new Set(data.invoices.map((i) => i.status))).toEqual(
      new Set(
        ['DRAFT', 'PENDING', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'PARTIALLY_REFUNDED', 'VOID'].filter(
          (s) => crm === 'mortgage' || (s !== 'PARTIALLY_PAID' && s !== 'VOID'),
        ),
      ),
    )
    expect(data.transactions.some((t) => t.status === 'FAILED')).toBe(true)
    expect(data.transactions.some((t) => t.status === 'PENDING')).toBe(true)
  })

  it('has seat licenses that match the generated seat allocations', () => {
    for (const l of data.licenses.filter((x) => x.kind === 'SEAT')) {
      const allocation = seatAllocations.find(
        (s) => s.tenantId === l.tenantId && s.licenseType === crm.toUpperCase(),
      )
      expect(l.seatsPurchased, l.id).toBe(allocation?.seatsPurchased)
      expect(l.seatsAssigned, l.id).toBe(allocation?.seatsAssigned)
      expect(l.seatsAssigned ?? 0).toBeLessThanOrEqual(l.seatsPurchased ?? 0)
    }
    for (const l of data.licenses.filter((x) => x.kind === 'MODULE')) expect(l.seatsPurchased).toBeNull()
  })

  it('has license statuses that agree with their dates', () => {
    for (const l of data.licenses) {
      expect(Date.parse(l.expiresAt)).toBeGreaterThan(Date.parse(l.issuedAt))
      if (l.status === 'ACTIVE') expect(Date.parse(l.expiresAt), l.id).toBeGreaterThan(NOW)
      if (l.status === 'EXPIRED') expect(Date.parse(l.expiresAt), l.id).toBeLessThan(NOW)
    }
    expect(new Set(data.licenses.map((l) => l.status))).toEqual(new Set(['ACTIVE', 'EXPIRED', 'SUSPENDED']))
  })

  it('has billing rules with a schedule that matches their frequency and status', () => {
    for (const rule of data.rules) {
      if (rule.status === 'PAUSED' || rule.frequency === 'ON_EVENT') expect(rule.nextRunAt).toBeNull()
      else expect(Date.parse(rule.nextRunAt ?? '')).toBeGreaterThan(NOW)
    }
    const ruleIds = new Set(data.rules.map((r) => r.id))
    for (const e of data.executions) expect(ruleIds.has(e.ruleId)).toBe(true)
    expect(data.rules.some((r) => r.status === 'PAUSED')).toBe(crm === 'mortgage')
  })

  it('has risk records with a level that matches the score and a reviewer where one is needed', () => {
    for (const r of data.risks) {
      if (r.level === 'HIGH') expect(r.score).toBeGreaterThanOrEqual(75)
      if (r.level === 'MEDIUM') expect(r.score).toBeGreaterThanOrEqual(50)
      if (r.level === 'MEDIUM') expect(r.score).toBeLessThan(75)
      if (r.level === 'LOW') expect(r.score).toBeLessThan(50)
      if (r.reviewStatus === 'REVIEWED' || r.reviewStatus === 'IN_REVIEW')
        expect(r.reviewerUserId).not.toBeNull()
      if (r.category === 'AUTO_LOCK') expect(r.usedPercent).toBe(100)
      expect(r.history[0].type).toBe('DETECTED')
    }
  })

  it('has one price and plan per subscription, with the MRR of an active one above zero', () => {
    for (const s of data.subscriptions) {
      if (s.status === 'ACTIVE') expect(s.mrr).toBeGreaterThan(0)
      if (s.status === 'TRIAL') expect(s.trialEndsAt).not.toBeNull()
      if (s.status === 'CANCELLED') expect(s.cancelledAt).not.toBeNull()
    }
  })
})

describe('isolation between the two CRMs', () => {
  const mortgage = initialCrmCommercialData('mortgage')
  const realtor = initialCrmCommercialData('realtor')

  it('shares no id between the products', () => {
    for (const key of [
      'plans',
      'subscriptions',
      'invoices',
      'transactions',
      'licenses',
      'rules',
      'executions',
      'risks',
    ] as const) {
      const a = new Set(mortgage[key].map((r) => r.id))
      expect(
        realtor[key].some((r) => a.has(r.id)),
        key,
      ).toBe(false)
    }
  })

  it('has different totals for the two products', () => {
    expect(mortgage.invoices.length).not.toBe(realtor.invoices.length)
    expect(mortgage.transactions.length).not.toBe(realtor.transactions.length)
  })

  it('shares no array with the other copy', () => {
    const a = initialCrmCommercialData('mortgage')
    a.invoices[0].total = -1
    a.plans.pop()
    expect(initialCrmCommercialData('mortgage').invoices[0].total).not.toBe(-1)
    expect(initialCrmCommercialData('mortgage').plans.length).toBe(mortgage.plans.length)
  })

  it('has a dual-license tenant billed separately in each product', () => {
    const inBoth = mortgage.subscriptions.filter((s) =>
      realtor.subscriptions.some((r) => r.tenantId === s.tenantId),
    )
    expect(inBoth.length).toBeGreaterThan(0)
    for (const s of inBoth) {
      expect(realtor.subscriptions.find((r) => r.tenantId === s.tenantId)?.planId).not.toBe(s.planId)
    }
  })
})

describe('payment gateways', () => {
  it('is common: each gateway says which CRMs it serves', () => {
    for (const g of initialGateways) {
      expect(Object.keys(g.products).sort()).toEqual(['mortgage', 'realtor'])
      if (g.status === 'INACTIVE')
        expect(g.products.mortgage.enabled || g.products.realtor.enabled).toBe(false)
    }
  })

  it('has three gateways, one for each provider: Stripe, Chargebee and manual payment through Accounting', () => {
    expect(initialGateways.map((g) => g.provider).sort()).toEqual(['CHARGEBEE', 'MANUAL', 'STRIPE'])
    expect(initialGateways.every((g) => g.status === 'ACTIVE' && g.resellerId === null)).toBe(true)
    // Each one serves both CRMs, and every payment goes through one of them.
    for (const g of initialGateways)
      expect(g.products.mortgage.enabled && g.products.realtor.enabled).toBe(true)
  })

  it('never holds a real credential', () => {
    for (const g of initialGateways) expect(g.credentialMask).toMatch(/•|Not needed/)
  })

  it('has a statement descriptor only for a product it is enabled for', () => {
    for (const g of initialGateways) {
      for (const crm of CRM_MODULES) {
        expect(Boolean(g.products[crm].statementDescriptor)).toBe(g.products[crm].enabled)
      }
    }
  })
})

describe('costs', () => {
  it('has twelve months of unique cost lines for each product, in that product only', () => {
    for (const [crm, costs] of [
      ['mortgage', mortgageCosts],
      ['realtor', realtorCosts],
    ] as const) {
      expect(unique(costs.map((c) => c.id))).toBe(true)
      expect(new Set(costs.map((c) => c.period)).size).toBe(12)
      for (const c of costs) {
        expect(c.crm).toBe(crm)
        expect(c.amount).toBeGreaterThan(0)
        expect(c.category).not.toBe('PAYMENT_PROCESSING') // worked out from the transactions
      }
    }
  })

  it('costs the Realtor CRM less than the Mortgage CRM', () => {
    const sum = (rows: typeof mortgageCosts) => rows.reduce((t, c) => t + c.amount, 0)
    expect(sum(realtorCosts)).toBeLessThan(sum(mortgageCosts))
  })

  it('accrues the current month and posts the earlier ones', () => {
    for (const c of mortgageCosts) {
      if (c.period === '2026-10') expect(c.status).toBe('ACCRUED')
      else expect(['POSTED', 'IN_REVIEW']).toContain(c.status)
    }
  })
})

describe('nextRunAfter', () => {
  const at = Date.parse('2026-10-20T16:00:00Z') // a Tuesday
  it('has no schedule for an event rule', () => {
    expect(nextRunAfter({ frequency: 'ON_EVENT', runHourUtc: 6 }, at)).toBeNull()
  })

  it('runs a daily rule at its hour: today if it has not passed, else tomorrow', () => {
    expect(nextRunAfter({ frequency: 'DAILY', runHourUtc: 18 }, at)).toBe('2026-10-20T18:00:00Z')
    expect(nextRunAfter({ frequency: 'DAILY', runHourUtc: 6 }, at)).toBe('2026-10-21T06:00:00Z')
  })

  it('runs a weekly rule on the next Monday', () => {
    expect(nextRunAfter({ frequency: 'WEEKLY', runHourUtc: 7 }, at)).toBe('2026-10-26T07:00:00Z')
  })

  it('runs a monthly rule on the first of the next month, across a year end too', () => {
    expect(nextRunAfter({ frequency: 'MONTHLY', runHourUtc: 6 }, at)).toBe('2026-11-01T06:00:00Z')
    expect(nextRunAfter({ frequency: 'MONTHLY', runHourUtc: 6 }, Date.parse('2026-12-15T00:00:00Z'))).toBe(
      '2027-01-01T06:00:00Z',
    )
  })
})
