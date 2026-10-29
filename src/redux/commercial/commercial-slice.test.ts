import { describe, expect, it } from 'vitest'
import {
  billingRuleAdded,
  billingRuleRunNow,
  billingRuleStatusChanged,
  billingRuleUpdated,
  commercialReducer,
  gatewayAdded,
  gatewayStatusChanged,
  gatewayUpdated,
  invoiceAdded,
  invoiceIssued,
  invoiceMarkedPaid,
  invoiceUpdated,
  licenseAdded,
  licenseStatusChanged,
  licenseUpdated,
  makeInitialCommercialState,
  costAdded,
  planAdded,
  planStatusChanged,
  planUpdated,
  riskAssigned,
  riskEscalated,
  riskNoteAdded,
  riskReopened,
  riskReviewed,
  selectBillingRules,
  selectCosts,
  selectGateways,
  selectInvoices,
  selectLicenses,
  selectPlans,
  selectRiskRecords,
  selectSubscriptions,
  selectTransactions,
  invoiceTotals,
} from '@/redux/commercial/commercial-slice'
import { makeStore } from '@/redux/store'

const AT = '2026-10-21T09:00:00.000Z'
const NOW = Date.parse('2026-10-20T16:00:00Z')
const state = () => makeInitialCommercialState()

const draft = (s: ReturnType<typeof state>, crm: 'mortgage' | 'realtor') =>
  s.byCrm[crm].invoices.find((i) => i.status === 'DRAFT')!

describe('the commercial slice', () => {
  it('starts with both products’ data and the shared gateways', () => {
    const s = state()
    expect(s.gateways).toHaveLength(3)
    expect(s.byCrm.mortgage.invoices.length).toBeGreaterThan(s.byCrm.realtor.invoices.length)
    expect(s.byCrm.mortgage.plans[0].crm).toBe('mortgage')
    expect(s.byCrm.realtor.plans[0].crm).toBe('realtor')
  })

  it('starts each store from fresh data', () => {
    const a = state()
    a.byCrm.mortgage.invoices[0].total = -1
    a.gateways.pop()
    expect(state().byCrm.mortgage.invoices[0].total).not.toBe(-1)
    expect(state().gateways).toHaveLength(3)
  })

  it('is read through the store', () => {
    const store = makeStore()
    expect(selectGateways(store.getState())).toHaveLength(3)
    expect(selectPlans(store.getState(), 'mortgage').length).toBeGreaterThan(0)
    expect(selectSubscriptions(store.getState(), 'realtor').length).toBe(3)
    expect(selectInvoices(store.getState(), 'mortgage')[0].crm).toBe('mortgage')
    expect(selectTransactions(store.getState(), 'realtor')[0].crm).toBe('realtor')
    expect(selectLicenses(store.getState(), 'realtor')[0].crm).toBe('realtor')
    expect(selectBillingRules(store.getState(), 'mortgage')[0].crm).toBe('mortgage')
    expect(selectRiskRecords(store.getState(), 'realtor')[0].crm).toBe('realtor')
  })

  describe('gateways', () => {
    it('adds, edits and switches a gateway, which is common to both CRMs', () => {
      let s = commercialReducer(state(), gatewayAdded({ ...state().gateways[0], id: 'gw_new', name: 'New' }))
      expect(s.gateways.at(-1)?.id).toBe('gw_new')
      s = commercialReducer(
        s,
        gatewayUpdated({ id: 'gw_new', changes: { name: 'Renamed', methods: ['WIRE'] }, at: AT }),
      )
      s = commercialReducer(s, gatewayStatusChanged({ id: 'gw_new', status: 'INACTIVE', at: AT }))
      expect(s.gateways.at(-1)).toMatchObject({
        name: 'Renamed',
        methods: ['WIRE'],
        status: 'INACTIVE',
        updatedAt: AT,
      })
    })

    it('ignores an unknown gateway', () => {
      const s = state()
      expect(commercialReducer(s, gatewayStatusChanged({ id: 'nope', status: 'INACTIVE', at: AT }))).toEqual(
        s,
      )
    })
  })

  describe('costs', () => {
    it('starts with the sample cost lines of each CRM, as copies', () => {
      const s = state()
      expect(selectCosts({ commercial: s }, 'mortgage').length).toBeGreaterThan(0)
      expect(selectCosts({ commercial: s }, 'realtor').length).toBeGreaterThan(0)
      expect(selectCosts({ commercial: s }, 'mortgage')).not.toBe(
        selectCosts({ commercial: state() }, 'mortgage'),
      )
      expect(selectCosts({ commercial: s }, 'mortgage').every((c) => c.crm === 'mortgage')).toBe(true)
    })

    it('adds a cost to one CRM only', () => {
      const before = state()
      const cost = {
        ...selectCosts({ commercial: before }, 'mortgage')[0],
        id: 'cost_m_added_1',
        category: 'AWS' as const,
      }
      const s = commercialReducer(before, costAdded(cost))
      expect(selectCosts({ commercial: s }, 'mortgage').at(-1)).toEqual(cost)
      expect(selectCosts({ commercial: s }, 'mortgage')).toHaveLength(
        selectCosts({ commercial: before }, 'mortgage').length + 1,
      )
      expect(selectCosts({ commercial: s }, 'realtor')).toEqual(
        selectCosts({ commercial: before }, 'realtor'),
      )
    })
  })

  describe('plans', () => {
    it('adds a plan to one CRM only', () => {
      const before = state()
      const plan = { ...before.byCrm.mortgage.plans[0], id: 'mortgage_plan_new', name: 'New' }
      const s = commercialReducer(before, planAdded(plan))
      expect(s.byCrm.mortgage.plans.at(-1)?.id).toBe('mortgage_plan_new')
      expect(s.byCrm.realtor.plans).toEqual(before.byCrm.realtor.plans)
    })

    it('edits and switches a plan, and does not touch the same plan of the other CRM', () => {
      const before = state()
      const id = 'mortgage_plan_gold'
      let s = commercialReducer(
        before,
        planUpdated({ crm: 'mortgage', id, changes: { priceMonthly: 399 }, at: AT }),
      )
      s = commercialReducer(s, planStatusChanged({ crm: 'mortgage', id, status: 'INACTIVE', at: AT }))
      expect(s.byCrm.mortgage.plans.find((p) => p.id === id)).toMatchObject({
        priceMonthly: 399,
        status: 'INACTIVE',
        updatedAt: AT,
      })
      expect(s.byCrm.realtor.plans.find((p) => p.id === 'realtor_plan_gold')?.priceMonthly).toBe(349)
    })
  })

  describe('invoices', () => {
    it('adds a draft to one CRM only', () => {
      const before = state()
      const invoice = { ...draft(before, 'realtor'), id: 'inv_r_900', number: 'RLT-INV-0900' }
      const s = commercialReducer(before, invoiceAdded(invoice))
      expect(s.byCrm.realtor.invoices.at(-1)?.id).toBe('inv_r_900')
      expect(s.byCrm.mortgage.invoices).toEqual(before.byCrm.mortgage.invoices)
    })

    it('recomputes the totals when a draft is edited', () => {
      const before = state()
      const d = draft(before, 'mortgage')
      const lines = [
        { id: 'l1', kind: 'OTHER' as const, description: 'Setup', quantity: 2, unitPrice: 50, amount: 100 },
      ]
      const s = commercialReducer(
        before,
        invoiceUpdated({ crm: 'mortgage', id: d.id, changes: { lines, discount: 10, tax: 5 }, at: AT }),
      )
      expect(s.byCrm.mortgage.invoices.find((i) => i.id === d.id)).toMatchObject({
        subtotal: 100,
        total: 95,
        amountDue: 95,
      })
    })

    it('does not edit an invoice that was issued', () => {
      const before = state()
      const issued = before.byCrm.mortgage.invoices.find((i) => i.status === 'PAID')!
      const s = commercialReducer(
        before,
        invoiceUpdated({ crm: 'mortgage', id: issued.id, changes: { discount: 99 }, at: AT }),
      )
      expect(s.byCrm.mortgage.invoices.find((i) => i.id === issued.id)?.discount).toBe(issued.discount)
    })

    it('issues a draft, and only a draft', () => {
      const before = state()
      const d = draft(before, 'mortgage')
      let s = commercialReducer(before, invoiceIssued({ crm: 'mortgage', id: d.id, at: AT }))
      expect(s.byCrm.mortgage.invoices.find((i) => i.id === d.id)).toMatchObject({
        status: 'PENDING',
        issuedAt: AT,
      })
      const paid = before.byCrm.mortgage.invoices.find((i) => i.status === 'PAID')!
      s = commercialReducer(s, invoiceIssued({ crm: 'mortgage', id: paid.id, at: AT }))
      expect(s.byCrm.mortgage.invoices.find((i) => i.id === paid.id)?.status).toBe('PAID')
    })

    it('marks an overdue invoice as paid and adds a matching manual payment to the same CRM', () => {
      const before = state()
      const inv = before.byCrm.mortgage.invoices.find((i) => i.status === 'OVERDUE')!
      const s = commercialReducer(before, invoiceMarkedPaid({ crm: 'mortgage', id: inv.id, at: AT }))
      const after = s.byCrm.mortgage.invoices.find((i) => i.id === inv.id)!
      expect(after).toMatchObject({ status: 'PAID', amountDue: 0, amountPaid: inv.total, paidAt: AT })
      const txn = s.byCrm.mortgage.transactions.at(-1)!
      expect(txn).toMatchObject({
        invoiceId: inv.id,
        type: 'CHARGE',
        status: 'SUCCEEDED',
        amount: inv.amountDue,
        fee: 0,
        gatewayId: 'gw_manual_accounting',
        crm: 'mortgage',
      })
      expect(s.byCrm.mortgage.transactions).toHaveLength(before.byCrm.mortgage.transactions.length + 1)
      expect(s.byCrm.realtor).toEqual(before.byCrm.realtor)
    })

    it('pays only what is left on a part-paid invoice', () => {
      const before = state()
      const inv = before.byCrm.mortgage.invoices.find((i) => i.status === 'PARTIALLY_PAID')!
      const s = commercialReducer(before, invoiceMarkedPaid({ crm: 'mortgage', id: inv.id, at: AT }))
      expect(s.byCrm.mortgage.transactions.at(-1)?.amount).toBe(inv.amountDue)
      expect(s.byCrm.mortgage.invoices.find((i) => i.id === inv.id)?.amountPaid).toBe(inv.total)
    })

    it('does not mark a draft, a paid or a void invoice as paid', () => {
      const before = state()
      for (const status of ['DRAFT', 'PAID', 'VOID'] as const) {
        const inv = before.byCrm.mortgage.invoices.find((i) => i.status === status)!
        const s = commercialReducer(before, invoiceMarkedPaid({ crm: 'mortgage', id: inv.id, at: AT }))
        expect(s.byCrm.mortgage.transactions, status).toHaveLength(before.byCrm.mortgage.transactions.length)
      }
    })

    it('adds up lines, discount and tax', () => {
      expect(
        invoiceTotals(
          [
            { id: 'a', kind: 'OTHER', description: 'x', quantity: 1, unitPrice: 10.1, amount: 10.1 },
            { id: 'b', kind: 'OTHER', description: 'y', quantity: 1, unitPrice: 20.2, amount: 20.2 },
          ],
          3,
          1.5,
        ),
      ).toEqual({ subtotal: 30.3, total: 28.8 })
    })
  })

  describe('licenses', () => {
    it('assigns a license to one CRM', () => {
      const before = state()
      const lic = { ...before.byCrm.realtor.licenses[0], id: 'lic_r_900' }
      const s = commercialReducer(before, licenseAdded(lic))
      expect(s.byCrm.realtor.licenses.at(-1)?.id).toBe('lic_r_900')
      expect(s.byCrm.mortgage.licenses).toEqual(before.byCrm.mortgage.licenses)
    })

    it('records a seat change in the history', () => {
      const before = state()
      const lic = before.byCrm.mortgage.licenses.find((l) => l.kind === 'SEAT' && l.status === 'ACTIVE')!
      const s = commercialReducer(
        before,
        licenseUpdated({ crm: 'mortgage', id: lic.id, changes: { seatsPurchased: 99 }, at: AT, now: NOW }),
      )
      const after = s.byCrm.mortgage.licenses.find((l) => l.id === lic.id)!
      expect(after.seatsPurchased).toBe(99)
      expect(after.history.at(-1)).toMatchObject({ type: 'SEATS_CHANGED', at: AT })
      expect(after.history).toHaveLength(lic.history.length + 1)
    })

    it('renews an expired license when it gets a future expiry, and not when the new date is past', () => {
      const before = state()
      const expired = before.byCrm.mortgage.licenses.find((l) => l.status === 'EXPIRED')!
      const past = commercialReducer(
        before,
        licenseUpdated({
          crm: 'mortgage',
          id: expired.id,
          changes: { expiresAt: '2026-01-01T23:59:00Z' },
          at: AT,
          now: NOW,
        }),
      )
      expect(past.byCrm.mortgage.licenses.find((l) => l.id === expired.id)?.status).toBe('EXPIRED')
      const renewed = commercialReducer(
        before,
        licenseUpdated({
          crm: 'mortgage',
          id: expired.id,
          changes: { expiresAt: '2027-10-01T23:59:00Z' },
          at: AT,
          now: NOW,
        }),
      )
      const after = renewed.byCrm.mortgage.licenses.find((l) => l.id === expired.id)!
      expect(after.status).toBe('ACTIVE')
      expect(after.history.at(-1)?.type).toBe('RENEWED')
    })

    it('suspends and reactivates, leaving the subscription alone', () => {
      const before = state()
      const lic = before.byCrm.mortgage.licenses.find((l) => l.status === 'ACTIVE' && l.subscriptionId)!
      let s = commercialReducer(
        before,
        licenseStatusChanged({ crm: 'mortgage', id: lic.id, status: 'SUSPENDED', note: 'Test', at: AT }),
      )
      expect(s.byCrm.mortgage.licenses.find((l) => l.id === lic.id)?.status).toBe('SUSPENDED')
      expect(s.byCrm.mortgage.subscriptions).toEqual(before.byCrm.mortgage.subscriptions)
      s = commercialReducer(
        s,
        licenseStatusChanged({ crm: 'mortgage', id: lic.id, status: 'ACTIVE', note: 'Back', at: AT }),
      )
      expect(
        s.byCrm.mortgage.licenses
          .find((l) => l.id === lic.id)
          ?.history.map((h) => h.type)
          .slice(-2),
      ).toEqual(['SUSPENDED', 'REACTIVATED'])
    })
  })

  describe('billing rules', () => {
    const rule = (s: ReturnType<typeof state>) =>
      s.byCrm.mortgage.rules.find((r) => r.status === 'ACTIVE' && r.frequency === 'DAILY')!

    it('adds a rule to one CRM', () => {
      const before = state()
      const s = commercialReducer(before, billingRuleAdded({ ...rule(before), id: 'rule_m_99' }))
      expect(s.byCrm.mortgage.rules.at(-1)?.id).toBe('rule_m_99')
      expect(s.byCrm.realtor.rules).toEqual(before.byCrm.realtor.rules)
    })

    it('recomputes the next run when the schedule changes', () => {
      const before = state()
      const r = rule(before)
      const s = commercialReducer(
        before,
        billingRuleUpdated({
          crm: 'mortgage',
          id: r.id,
          changes: { frequency: 'WEEKLY', runHourUtc: 7 },
          at: AT,
          now: NOW,
        }),
      )
      expect(s.byCrm.mortgage.rules.find((x) => x.id === r.id)?.nextRunAt).toBe('2026-10-26T07:00:00Z')
    })

    it('has no next run once paused, and one again when enabled', () => {
      const before = state()
      const r = rule(before)
      let s = commercialReducer(
        before,
        billingRuleStatusChanged({ crm: 'mortgage', id: r.id, status: 'PAUSED', at: AT, now: NOW }),
      )
      expect(s.byCrm.mortgage.rules.find((x) => x.id === r.id)).toMatchObject({
        status: 'PAUSED',
        nextRunAt: null,
      })
      s = commercialReducer(
        s,
        billingRuleStatusChanged({ crm: 'mortgage', id: r.id, status: 'ACTIVE', at: AT, now: NOW }),
      )
      expect(s.byCrm.mortgage.rules.find((x) => x.id === r.id)?.nextRunAt).not.toBeNull()
    })

    it('simulates a run: a manual entry in the history, and nothing else changes', () => {
      const before = state()
      const r = rule(before)
      const s = commercialReducer(before, billingRuleRunNow({ crm: 'mortgage', id: r.id, at: AT }))
      expect(s.byCrm.mortgage.executions.at(-1)).toMatchObject({
        ruleId: r.id,
        trigger: 'MANUAL',
        status: 'SUCCEEDED',
        itemsProcessed: 0,
        startedAt: AT,
      })
      expect(s.byCrm.mortgage.rules.find((x) => x.id === r.id)).toMatchObject({
        lastRunAt: AT,
        lastStatus: 'SUCCEEDED',
      })
      expect(s.byCrm.mortgage.invoices).toEqual(before.byCrm.mortgage.invoices)
      expect(s.byCrm.mortgage.transactions).toEqual(before.byCrm.mortgage.transactions)
    })
  })

  describe('credit risk', () => {
    const open = (s: ReturnType<typeof state>) =>
      s.byCrm.mortgage.risks.find((r) => r.reviewStatus === 'OPEN')!
    const actor = { at: AT, actorUserId: 'user_001' }

    it('puts an open record in review when a reviewer is assigned', () => {
      const before = state()
      const r = open(before)
      const s = commercialReducer(
        before,
        riskAssigned({ crm: 'mortgage', id: r.id, reviewerUserId: 'user_003', ...actor }),
      )
      expect(s.byCrm.mortgage.risks.find((x) => x.id === r.id)).toMatchObject({
        reviewerUserId: 'user_003',
        reviewStatus: 'IN_REVIEW',
      })
      expect(s.byCrm.mortgage.risks.find((x) => x.id === r.id)?.history.at(-1)).toMatchObject({
        type: 'ASSIGNED',
        actorUserId: 'user_001',
      })
    })

    it('adds a note without changing the status', () => {
      const before = state()
      const r = open(before)
      const s = commercialReducer(
        before,
        riskNoteAdded({ crm: 'mortgage', id: r.id, note: 'Called the tenant', ...actor }),
      )
      const after = s.byCrm.mortgage.risks.find((x) => x.id === r.id)!
      expect(after.reviewStatus).toBe('OPEN')
      expect(after.history.at(-1)).toMatchObject({ type: 'NOTE', note: 'Called the tenant' })
    })

    it('escalates, reviews and reopens', () => {
      let s = state()
      const r = open(s)
      s = commercialReducer(
        s,
        riskAssigned({ crm: 'mortgage', id: r.id, reviewerUserId: 'user_002', ...actor }),
      )
      s = commercialReducer(s, riskEscalated({ crm: 'mortgage', id: r.id, note: 'Up', ...actor }))
      expect(s.byCrm.mortgage.risks.find((x) => x.id === r.id)?.reviewStatus).toBe('ESCALATED')
      s = commercialReducer(s, riskReviewed({ crm: 'mortgage', id: r.id, note: 'Done', ...actor }))
      expect(s.byCrm.mortgage.risks.find((x) => x.id === r.id)?.reviewStatus).toBe('REVIEWED')
      s = commercialReducer(s, riskReopened({ crm: 'mortgage', id: r.id, ...actor }))
      expect(s.byCrm.mortgage.risks.find((x) => x.id === r.id)?.reviewStatus).toBe('IN_REVIEW')
    })

    it('reopens an unassigned record as open', () => {
      let s = state()
      const r = open(s)
      s = commercialReducer(s, riskReviewed({ crm: 'mortgage', id: r.id, note: 'Done', ...actor }))
      s = commercialReducer(s, riskReopened({ crm: 'mortgage', id: r.id, ...actor }))
      expect(s.byCrm.mortgage.risks.find((x) => x.id === r.id)?.reviewStatus).toBe('OPEN')
    })

    it('never changes the other CRM’s records', () => {
      const before = state()
      const r = open(before)
      const s = commercialReducer(before, riskEscalated({ crm: 'mortgage', id: r.id, note: 'Up', ...actor }))
      expect(s.byCrm.realtor.risks).toEqual(before.byCrm.realtor.risks)
    })
  })
})
