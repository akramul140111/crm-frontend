import { z } from 'zod'
import { round2 } from '@/features/super-admin/commercial/shared/format'
import { invoiceTotals } from '@/redux/commercial/commercial-slice'
import type { Invoice, InvoiceLine, Subscription } from '@/mocks/commercial/types'

export interface InvoiceSummary {
  total: number
  /** Paid in full, including ones that were later partly refunded. */
  paid: number
  /** Sent and not yet due, or partly paid. */
  pending: number
  overdue: number
  draft: number
  /** What is still owed on pending, overdue and part-paid invoices. */
  outstanding: number
}

export function summarizeInvoices(invoices: readonly Invoice[]): InvoiceSummary {
  const count = (statuses: readonly Invoice['status'][]) =>
    invoices.filter((i) => statuses.includes(i.status)).length
  return {
    total: invoices.length,
    paid: count(['PAID', 'PARTIALLY_REFUNDED']),
    pending: count(['PENDING', 'PARTIALLY_PAID']),
    overdue: count(['OVERDUE']),
    draft: count(['DRAFT']),
    outstanding: round2(
      invoices
        .filter((i) => i.status === 'PENDING' || i.status === 'OVERDUE' || i.status === 'PARTIALLY_PAID')
        .reduce((sum, i) => sum + i.amountDue, 0),
    ),
  }
}

/** Whether an invoice can still be edited: only a draft. */
export const isEditable = (invoice: Invoice) => invoice.status === 'DRAFT'
/** Whether an invoice can be marked as paid: one that was issued and still owes something. */
export const canMarkPaid = (invoice: Invoice) =>
  invoice.status === 'PENDING' || invoice.status === 'OVERDUE' || invoice.status === 'PARTIALLY_PAID'

const DATE = /^\d{4}-\d{2}-\d{2}$/

export const invoiceSchema = z
  .object({
    tenantId: z.string().min(1, 'Choose a customer'),
    planId: z.string().min(1, 'Choose a plan'),
    periodStart: z.string().regex(DATE, 'Enter the start of the billing period'),
    periodEnd: z.string().regex(DATE, 'Enter the end of the billing period'),
    dueDate: z.string().regex(DATE, 'Enter a due date'),
    lines: z
      .array(
        z.object({
          description: z.string().trim().min(1, 'Describe the line').max(80, 'Use 80 characters or fewer'),
          quantity: z.coerce
            .number()
            .int('Use a whole number')
            .min(1, 'Use at least 1')
            .max(1000, 'Use 1000 or fewer'),
          unitPrice: z.coerce
            .number()
            .min(0, 'The price cannot be negative')
            .max(100_000, 'Use 100,000 or less'),
        }),
      )
      .min(1, 'Add at least one line'),
    discount: z.coerce.number().min(0, 'The discount cannot be negative'),
    taxPercent: z.coerce.number().min(0, 'The tax cannot be negative').max(30, 'Use 30% or less'),
    note: z.string().trim().max(200, 'Use 200 characters or fewer'),
  })
  .superRefine((value, ctx) => {
    if (DATE.test(value.periodStart) && DATE.test(value.periodEnd) && value.periodEnd < value.periodStart) {
      ctx.addIssue({ code: 'custom', path: ['periodEnd'], message: 'The period cannot end before it starts' })
    }
    const subtotal = value.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
    if (value.discount > subtotal) {
      ctx.addIssue({
        code: 'custom',
        path: ['discount'],
        message: 'The discount cannot be more than the subtotal',
      })
    }
  })

export type InvoiceFormValues = z.infer<typeof invoiceSchema>
export type InvoiceFormInput = z.input<typeof invoiceSchema>

export const emptyInvoiceForm = (periodStart: string): InvoiceFormInput => ({
  tenantId: '',
  planId: '',
  periodStart,
  periodEnd: periodStart,
  dueDate: periodStart,
  lines: [{ description: '', quantity: 1, unitPrice: 0 }],
  discount: 0,
  taxPercent: 0,
  note: '',
})

export function invoiceToForm(invoice: Invoice): InvoiceFormInput {
  const taxable = invoice.subtotal - invoice.discount
  return {
    tenantId: invoice.tenantId,
    planId: invoice.planId ?? '',
    periodStart: invoice.periodStart,
    periodEnd: invoice.periodEnd,
    dueDate: invoice.dueAt.slice(0, 10),
    lines: invoice.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
    })),
    discount: invoice.discount,
    taxPercent: taxable > 0 ? round2((invoice.tax / taxable) * 100) : 0,
    note: invoice.note,
  }
}

/** The lines, discount, tax and totals a valid form describes. */
export function formToInvoiceParts(values: InvoiceFormValues, idPrefix: string) {
  const lines: InvoiceLine[] = values.lines.map((line, index) => ({
    id: `${idPrefix}_line_${index + 1}`,
    kind: 'OTHER',
    description: line.description.trim(),
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    amount: round2(line.quantity * line.unitPrice),
  }))
  const subtotal = round2(lines.reduce((sum, line) => sum + line.amount, 0))
  const tax = round2((subtotal - values.discount) * (values.taxPercent / 100))
  return {
    lines,
    discount: round2(values.discount),
    tax,
    ...invoiceTotals(lines, round2(values.discount), tax),
  }
}

/** The subscription of a customer in this product that a new invoice should point at, if there is one. */
export const subscriptionFor = (subscriptions: readonly Subscription[], tenantId: string) =>
  subscriptions.find((s) => s.tenantId === tenantId && (s.status === 'ACTIVE' || s.status === 'TRIAL')) ??
  subscriptions.find((s) => s.tenantId === tenantId) ??
  null
