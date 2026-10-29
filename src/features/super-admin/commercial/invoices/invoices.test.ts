import { describe, expect, it } from 'vitest'
import {
  canMarkPaid,
  emptyInvoiceForm,
  formToInvoiceParts,
  invoiceSchema,
  invoiceToForm,
  isEditable,
  subscriptionFor,
  summarizeInvoices,
} from '@/features/super-admin/commercial/invoices/invoices'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')

describe('summarizeInvoices', () => {
  it('counts invoices by status, and the amount still owed', () => {
    const s = summarizeInvoices(mortgage.invoices)
    const count = (...st: string[]) => mortgage.invoices.filter((i) => st.includes(i.status)).length
    expect(s.total).toBe(mortgage.invoices.length)
    expect(s.paid).toBe(count('PAID', 'PARTIALLY_REFUNDED'))
    expect(s.pending).toBe(count('PENDING', 'PARTIALLY_PAID'))
    expect(s.overdue).toBe(count('OVERDUE'))
    expect(s.draft).toBe(count('DRAFT'))
    const owed = mortgage.invoices
      .filter((i) => ['PENDING', 'OVERDUE', 'PARTIALLY_PAID'].includes(i.status))
      .reduce((sum, i) => sum + i.amountDue, 0)
    expect(s.outstanding).toBeCloseTo(owed, 2)
  })

  it('leaves out drafts and void invoices from the amount owed, but counts void in the total', () => {
    const s = summarizeInvoices(mortgage.invoices)
    expect(mortgage.invoices.some((i) => i.status === 'VOID')).toBe(true)
    expect(s.paid + s.pending + s.overdue + s.draft).toBeLessThan(s.total)
  })

  it('has separate figures for each CRM', () => {
    expect(summarizeInvoices(realtor.invoices).total).not.toBe(summarizeInvoices(mortgage.invoices).total)
  })

  it('is all zero for no invoices', () => {
    expect(summarizeInvoices([])).toEqual({
      total: 0,
      paid: 0,
      pending: 0,
      overdue: 0,
      draft: 0,
      outstanding: 0,
    })
  })
})

describe('what can be done to an invoice', () => {
  it('lets only a draft be edited', () => {
    for (const i of mortgage.invoices) expect(isEditable(i)).toBe(i.status === 'DRAFT')
  })

  it('lets an issued invoice that still owes something be marked as paid', () => {
    for (const i of mortgage.invoices) {
      expect(canMarkPaid(i)).toBe(['PENDING', 'OVERDUE', 'PARTIALLY_PAID'].includes(i.status))
    }
  })
})

describe('invoiceSchema', () => {
  const valid = {
    ...emptyInvoiceForm('2026-10-20'),
    tenantId: 'tenant_001',
    planId: 'mortgage_plan_gold',
    lines: [{ description: 'Gold plan', quantity: 1, unitPrice: 349 }],
  }

  it('accepts a complete draft', () => {
    expect(invoiceSchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    ['no customer', { tenantId: '' }],
    ['no plan', { planId: '' }],
    ['no lines', { lines: [] }],
    ['a line with no description', { lines: [{ description: '', quantity: 1, unitPrice: 1 }] }],
    ['a quantity of zero', { lines: [{ description: 'x', quantity: 0, unitPrice: 1 }] }],
    ['a fractional quantity', { lines: [{ description: 'x', quantity: 1.5, unitPrice: 1 }] }],
    ['a negative price', { lines: [{ description: 'x', quantity: 1, unitPrice: -1 }] }],
    ['a negative discount', { discount: -5 }],
    ['a discount above the subtotal', { discount: 400 }],
    ['a tax above 30 percent', { taxPercent: 31 }],
    ['a period that ends before it starts', { periodStart: '2026-10-20', periodEnd: '2026-10-01' }],
    ['a date that is not a date', { dueDate: 'soon' }],
  ])('rejects %s', (_label, change) => {
    expect(invoiceSchema.safeParse({ ...valid, ...change }).success).toBe(false)
  })

  it('accepts numbers typed as text', () => {
    expect(
      invoiceSchema.safeParse({ ...valid, lines: [{ description: 'x', quantity: '2', unitPrice: '10.50' }] })
        .success,
    ).toBe(true)
  })
})

describe('building an invoice from the form', () => {
  it('works out the lines, discount, tax and total', () => {
    const parts = formToInvoiceParts(
      invoiceSchema.parse({
        ...emptyInvoiceForm('2026-10-20'),
        tenantId: 'tenant_001',
        planId: 'p',
        lines: [
          { description: 'Setup', quantity: 2, unitPrice: 50 },
          { description: 'Seat', quantity: 1, unitPrice: 25 },
        ],
        discount: 25,
        taxPercent: 10,
      }),
      'inv_x',
    )
    expect(parts.lines.map((l) => l.amount)).toEqual([100, 25])
    expect(parts).toMatchObject({ subtotal: 125, discount: 25, tax: 10, total: 110 })
    expect(parts.lines[0].id).toBe('inv_x_line_1')
  })

  it('turns an invoice back into a form with the tax rate', () => {
    const invoice =
      mortgage.invoices.find((i) => i.tax > 0 && i.status === 'DRAFT') ??
      mortgage.invoices.find((i) => i.tax > 0)!
    const form = invoiceToForm(invoice)
    expect(form.taxPercent).toBeGreaterThan(0)
    expect(form.lines).toHaveLength(invoice.lines.length)
    expect(form.dueDate).toBe(invoice.dueAt.slice(0, 10))
  })
})

describe('subscriptionFor', () => {
  it('prefers an active subscription of the customer, and has none for an unknown customer', () => {
    expect(subscriptionFor(mortgage.subscriptions, 'tenant_006')?.status).toBe('ACTIVE')
    expect(subscriptionFor(mortgage.subscriptions, 'nobody')).toBeNull()
  })
})
