'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import {
  emptyInvoiceForm,
  formToInvoiceParts,
  invoiceSchema,
  invoiceToForm,
  subscriptionFor,
  type InvoiceFormInput,
  type InvoiceFormValues,
} from '@/features/super-admin/commercial/invoices/invoices'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import type { Invoice, Plan, Subscription } from '@/mocks/commercial/types'
import { useAppDispatch } from '@/redux/hooks'
import { invoiceAdded, invoiceUpdated } from '@/redux/commercial/commercial-slice'

/** Create or edit a draft invoice of one CRM. A draft is not sent to anyone until it is issued. */
export function InvoiceFormDialog({
  crm,
  invoice,
  invoices,
  plans,
  subscriptions,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The draft to edit, or null to create one. */
  invoice: Invoice | null
  invoices: readonly Invoice[]
  plans: readonly Plan[]
  subscriptions: readonly Subscription[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{invoice ? `Edit draft ${invoice.number}` : 'New draft invoice'}</DialogTitle>
          <DialogDescription>
            An invoice of the {crmOption(crm).label}. It stays a draft until you issue it. Sample data:
            nothing is sent to the customer.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <InvoiceForm
            key={invoice?.id ?? 'new'}
            crm={crm}
            invoice={invoice}
            invoices={invoices}
            plans={plans}
            subscriptions={subscriptions}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function InvoiceForm({
  crm,
  invoice,
  invoices,
  plans,
  subscriptions,
  onDone,
}: {
  crm: CrmModule
  invoice: Invoice | null
  invoices: readonly Invoice[]
  plans: readonly Plan[]
  subscriptions: readonly Subscription[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const today = new Date(MOCK_NOW).toISOString().slice(0, 10)
  const { control, handleSubmit } = useForm<InvoiceFormInput, unknown, InvoiceFormValues>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: invoice ? invoiceToForm(invoice) : emptyInvoiceForm(today),
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' })
  const watched = useWatch({ control })

  const customerIds = [...new Set(subscriptions.map((s) => s.tenantId))]
  const customerOptions = customerIds.map((id) => ({ value: id, label: tenantName(id) }))
  const planOptions = plans.filter((p) => p.status === 'ACTIVE').map((p) => ({ value: p.id, label: p.name }))

  const preview = (() => {
    const lines = (watched.lines ?? []).reduce(
      (sum, l) => sum + (Number(l?.quantity) || 0) * (Number(l?.unitPrice) || 0),
      0,
    )
    const discount = Number(watched.discount) || 0
    const tax = Math.max(0, lines - discount) * ((Number(watched.taxPercent) || 0) / 100)
    return { subtotal: lines, total: Math.max(0, lines - discount) + tax }
  })()

  const onSubmit = (values: InvoiceFormValues) => {
    const at = new Date().toISOString()
    const subscription = subscriptionFor(subscriptions, values.tenantId)
    const dueAt = `${values.dueDate}T23:59:00Z`
    if (invoice) {
      const parts = formToInvoiceParts(values, invoice.id)
      dispatch(
        invoiceUpdated({
          crm,
          id: invoice.id,
          changes: {
            tenantId: values.tenantId,
            planId: values.planId,
            subscriptionId: subscription?.id ?? null,
            lines: parts.lines,
            discount: parts.discount,
            tax: parts.tax,
            dueAt,
            note: values.note,
            periodStart: values.periodStart,
            periodEnd: values.periodEnd,
          },
          at,
        }),
      )
      notify.success('Draft updated', `${invoice.number} was changed in this session only.`)
    } else {
      const sequence = invoices.length + 1
      const id = `inv_${crm[0]}_${String(sequence).padStart(3, '0')}`
      const parts = formToInvoiceParts(values, id)
      dispatch(
        invoiceAdded({
          id,
          crm,
          number: `${crm === 'mortgage' ? 'MTG' : 'RLT'}-INV-${String(sequence).padStart(4, '0')}`,
          tenantId: values.tenantId,
          subscriptionId: subscription?.id ?? null,
          planId: values.planId,
          status: 'DRAFT',
          currency: 'USD',
          lines: parts.lines,
          subtotal: parts.subtotal,
          discount: parts.discount,
          tax: parts.tax,
          total: parts.total,
          amountPaid: 0,
          amountRefunded: 0,
          amountDue: parts.total,
          periodStart: values.periodStart,
          periodEnd: values.periodEnd,
          issuedAt: null,
          dueAt,
          paidAt: null,
          note: values.note,
          createdAt: at,
          updatedAt: at,
        }),
      )
      notify.success('Draft created', `The draft invoice was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={control} name="tenantId" label="Customer" options={customerOptions} />
          <SelectField control={control} name="planId" label="Plan" options={planOptions} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField control={control} name="periodStart" label="Period starts" type="date" />
          <TextField control={control} name="periodEnd" label="Period ends" type="date" />
          <TextField control={control} name="dueDate" label="Due date" type="date" />
        </div>

        <fieldset className="grid gap-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">Line items</legend>
          {fields.map((field, index) => (
            <div key={field.id} className="grid gap-3 sm:grid-cols-[1fr_6rem_8rem_auto] sm:items-start">
              <TextField
                control={control}
                name={`lines.${index}.description`}
                label={`Line ${index + 1} description`}
                autoComplete="off"
              />
              <TextField
                control={control}
                name={`lines.${index}.quantity`}
                label="Quantity"
                inputMode="numeric"
              />
              <TextField
                control={control}
                name={`lines.${index}.unitPrice`}
                label="Unit price"
                inputMode="decimal"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="sm:mt-6"
                aria-label={`Remove line ${index + 1}`}
                disabled={fields.length === 1}
                onClick={() => remove(index)}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => append({ description: '', quantity: 1, unitPrice: 0 })}
          >
            <PlusIcon data-icon="inline-start" aria-hidden />
            Add line
          </Button>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="discount" label="Discount (USD)" inputMode="decimal" />
          <TextField control={control} name="taxPercent" label="Tax (%)" inputMode="decimal" />
        </div>
        <TextareaField control={control} name="note" label="Note (optional)" rows={2} />
      </FieldGroup>
      <p className="text-sm" aria-live="polite">
        Subtotal {formatMoney(preview.subtotal)} · Total {formatMoney(preview.total)}
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{invoice ? 'Save changes' : 'Create draft'}</Button>
      </DialogFooter>
    </form>
  )
}
