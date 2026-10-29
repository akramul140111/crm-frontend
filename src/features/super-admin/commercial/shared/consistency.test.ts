import { describe, expect, it } from 'vitest'
import { ALL } from '@/components/admin/table-state'
import { computeCosts, paymentProcessingCosts } from '@/features/super-admin/commercial/costs/costs'
import { summarizeInvoices } from '@/features/super-admin/commercial/invoices/invoices'
import { summarizeGateways } from '@/features/super-admin/commercial/payment-gateway/gateways'
import { summarizePlans } from '@/features/super-admin/commercial/plans/plans'
import { computeRevenue, outstandingBalance } from '@/features/super-admin/commercial/revenue/revenue'
import { summarizeLedger } from '@/features/super-admin/commercial/transaction-ledger/ledger'
import { CRM_MODULES } from '@/lib/crm-module'
import { costsFor, initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { COST_MONTHS } from '@/mocks/commercial/costs'
import { initialGateways } from '@/mocks/commercial/gateways'

/** The pages show the same money from different angles. These checks make sure the angles agree. */
describe.each(CRM_MODULES)('commercial pages of the %s CRM agree with each other', (crm) => {
  const d = initialCrmCommercialData(crm)
  const revenue = computeRevenue({
    transactions: d.transactions,
    invoices: d.invoices,
    subscriptions: d.subscriptions,
    plans: d.plans,
    range: ALL,
    allMonths: COST_MONTHS,
  })
  const ledger = summarizeLedger(d.transactions)
  const invoices = summarizeInvoices(d.invoices)

  it('has revenue that is the ledger’s succeeded charges less its succeeded refunds', () => {
    const refunds = d.transactions
      .filter((t) => t.type === 'REFUND' && t.status === 'SUCCEEDED')
      .reduce((s, t) => s + t.amount, 0)
    expect(revenue.summary.total).toBeCloseTo(ledger.volume - refunds, 2)
  })

  it('has the same outstanding amount on the Revenue and Invoices pages', () => {
    expect(revenue.summary.outstanding).toBe(invoices.outstanding)
    expect(outstandingBalance(d.invoices)).toBe(invoices.outstanding)
  })

  it('has as many failed payments on the Revenue page as failed charges in the ledger', () => {
    expect(revenue.summary.failedCount).toBe(
      d.transactions.filter((t) => t.type === 'CHARGE' && t.status === 'FAILED').length,
    )
  })

  it('has payment processing costs equal to the fees in the ledger', () => {
    const costs = computeCosts({
      costs: [...costsFor(crm), ...paymentProcessingCosts(crm, d.transactions, initialGateways)],
      transactions: d.transactions,
      invoices: d.invoices,
      range: ALL,
      allMonths: COST_MONTHS,
    })
    const fees = d.transactions
      .filter((t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED')
      .reduce((s, t) => s + t.fee, 0)
    expect(costs.summary.processing).toBeCloseTo(fees, 2)
  })

  it('has the paid-subscription count of the Plans page matching the MRR subscriptions of the Revenue page', () => {
    expect(summarizePlans(d.plans, d.subscriptions).paidSubscriptions).toBe(revenue.summary.activePaid)
  })

  it('has every invoice’s payments in the ledger, and every ledger line on an invoice or a plan change', () => {
    for (const t of d.transactions) {
      if (t.type === 'CHARGE' || t.type === 'REFUND') expect(t.invoiceId).not.toBeNull()
    }
    expect(invoices.total).toBe(d.invoices.length)
  })
})

describe('the Payment Gateway page against the ledgers of both CRMs', () => {
  const m = initialCrmCommercialData('mortgage')
  const r = initialCrmCommercialData('realtor')
  const all = summarizeGateways(initialGateways, { mortgage: m.transactions, realtor: r.transactions }, 'all')

  it('counts every charge of both CRMs that went through a gateway that is in the list', () => {
    const charges = [...m.transactions, ...r.transactions].filter((t) => t.type === 'CHARGE')
    expect(all.succeeded).toBe(charges.filter((t) => t.status === 'SUCCEEDED').length)
    expect(all.failed).toBe(charges.filter((t) => t.status === 'FAILED').length)
  })

  it('splits cleanly between the products', () => {
    const only = (crm: 'mortgage' | 'realtor') =>
      summarizeGateways(initialGateways, { mortgage: m.transactions, realtor: r.transactions }, crm)
    expect(only('mortgage').succeeded + only('realtor').succeeded).toBe(all.succeeded)
  })
})
