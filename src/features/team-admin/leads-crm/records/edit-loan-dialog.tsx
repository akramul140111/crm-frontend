'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { statusLabel } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import {
  LOAN_PURPOSES,
  LOAN_PURPOSE_LABEL,
  LOAN_TYPES,
  LOAN_TYPE_LABEL,
} from '@/features/team-admin/leads-crm/records/create-records'
import {
  LOAN_PROGRAMS,
  LOAN_PROPERTY_TYPES,
  LOAN_STATUSES,
  NONE,
  OCCUPANCIES,
  RATE_TYPES,
  editLoanDefaults,
  editLoanSchema,
  type EditLoanInput,
  type EditLoanValues,
} from '@/features/team-admin/leads-crm/records/edit-loan'
import type { EditLoan } from '@/features/team-admin/leads-crm/records/use-edit-loan'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import type { MortgageLoan } from '@/mocks/modules/mortgage-crm'

interface Props {
  loan: MortgageLoan
  borrower: string
  scope: TenantLeads
  editor: EditLoan
  open: boolean
  onOpenChange: (open: boolean) => void
}

const withNone = (values: readonly string[], none: string) => [
  { value: NONE, label: none },
  ...values.map((v) => ({ value: v, label: humanize(v) })),
]

/** One group of fields of the form, under its own heading. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <FieldSet>
      <FieldLegend>{title}</FieldLegend>
      <FieldGroup>{children}</FieldGroup>
    </FieldSet>
  )
}

const Row = ({ children }: { children: React.ReactNode }) => (
  <div className="grid gap-4 sm:grid-cols-2">{children}</div>
)

/**
 * Changes a loan file: its status and team, the loan, the property, the borrower's figures and its dates. The form opens with
 * what the file holds; the figures that follow from the others (LTV, the monthly payment, DTI) are worked out on saving.
 */
export function EditLoanDialog(props: Props) {
  return props.open ? <EditLoanForm key={props.loan.id} {...props} /> : null
}

function EditLoanForm({ loan, borrower, scope, editor, open, onOpenChange }: Props) {
  const [error, setError] = useState<string | null>(null)
  const people = useMemo(() => {
    const active = scope.people.users.filter((u) => u.status === 'ACTIVE')
    // A person on the file stays a choice even when they are no longer active, so opening the form changes nothing.
    const onFile = scope.people.users.filter(
      (u) =>
        u.status !== 'ACTIVE' && [loan.loanOfficerId, loan.processorId, loan.underwriterId].includes(u.id),
    )
    return [...active, ...onFile].map((u) => ({ value: u.id, label: fullName(u) }))
  }, [scope.people.users, loan.loanOfficerId, loan.processorId, loan.underwriterId])
  const optionalPeople = useMemo(() => [{ value: NONE, label: 'Not assigned' }, ...people], [people])

  const form = useForm<EditLoanInput, unknown, EditLoanValues>({
    resolver: zodResolver(editLoanSchema),
    defaultValues: editLoanDefaults(loan),
  })
  const submit = (values: EditLoanValues) => {
    const result = editor.save(loan, values)
    if (result.ok) {
      setError(null)
      onOpenChange(false)
    } else setError(result.error)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit loan file</DialogTitle>
          <DialogDescription>
            {loan.loanNumber}, for {borrower}. LTV, the monthly payment and DTI are worked out from what you
            enter. Sample data: it stays in this browser tab and nothing is sent.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-6"
          aria-label="Edit loan file"
        >
          <Section title="Status and team">
            <Row>
              <SelectField
                control={form.control}
                name="status"
                label="Status"
                options={LOAN_STATUSES.map((v) => ({ value: v, label: statusLabel(v) }))}
              />
              <SelectField
                control={form.control}
                name="loanOfficerId"
                label="Loan officer"
                options={people}
              />
            </Row>
            <Row>
              <SelectField
                control={form.control}
                name="processorId"
                label="Processor"
                options={optionalPeople}
              />
              <SelectField
                control={form.control}
                name="underwriterId"
                label="Underwriter"
                options={optionalPeople}
              />
            </Row>
          </Section>

          <Section title="Loan">
            <Row>
              <SelectField
                control={form.control}
                name="loanPurpose"
                label="Purpose"
                options={LOAN_PURPOSES.map((v) => ({ value: v, label: LOAN_PURPOSE_LABEL[v] }))}
              />
              <SelectField
                control={form.control}
                name="loanType"
                label="Loan type"
                options={LOAN_TYPES.map((v) => ({ value: v, label: LOAN_TYPE_LABEL[v] }))}
              />
            </Row>
            <Row>
              <SelectField
                control={form.control}
                name="loanProgram"
                label="Program"
                options={withNone(LOAN_PROGRAMS, 'Not set')}
              />
              <TextField control={form.control} name="loanAmount" label="Loan amount" inputMode="decimal" />
            </Row>
            <Row>
              <TextField
                control={form.control}
                name="interestRatePercent"
                label="Interest rate %"
                inputMode="decimal"
                placeholder="6.75"
              />
              <SelectField
                control={form.control}
                name="rateType"
                label="Rate type"
                options={withNone(RATE_TYPES, 'Not set')}
              />
            </Row>
            <Row>
              <TextField
                control={form.control}
                name="termMonths"
                label="Term in months"
                inputMode="numeric"
                placeholder="360"
              />
              <TextField
                control={form.control}
                name="estimatedClosingCosts"
                label="Estimated closing costs"
                inputMode="decimal"
              />
            </Row>
          </Section>

          <Section title="Property">
            <Row>
              <SelectField
                control={form.control}
                name="propertyType"
                label="Property type"
                options={withNone(LOAN_PROPERTY_TYPES, 'Not set')}
              />
              <SelectField
                control={form.control}
                name="occupancy"
                label="Occupancy"
                options={withNone(OCCUPANCIES, 'Not set')}
              />
            </Row>
            <TextField control={form.control} name="street" label="Street" autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField control={form.control} name="city" label="City" autoComplete="off" />
              <TextField
                control={form.control}
                name="state"
                label="State"
                placeholder="CO"
                autoComplete="off"
              />
              <TextField
                control={form.control}
                name="zip"
                label="ZIP code"
                inputMode="numeric"
                autoComplete="off"
              />
            </div>
            <Row>
              <TextField
                control={form.control}
                name="propertyValue"
                label="Property value"
                inputMode="decimal"
              />
              <TextField
                control={form.control}
                name="existingLienBalance"
                label="Existing lien balance"
                inputMode="decimal"
              />
            </Row>
            <Row>
              <TextField
                control={form.control}
                name="purchasePrice"
                label="Purchase price"
                inputMode="decimal"
              />
              <TextField control={form.control} name="downPayment" label="Down payment" inputMode="decimal" />
            </Row>
          </Section>

          <Section title="Borrower figures">
            <Row>
              <TextField
                control={form.control}
                name="combinedMonthlyIncome"
                label="Monthly income"
                inputMode="decimal"
              />
              <TextField
                control={form.control}
                name="monthlyDebtObligations"
                label="Monthly debts"
                inputMode="decimal"
              />
            </Row>
            <Row>
              <TextField
                control={form.control}
                name="monthlyEscrow"
                label="Monthly escrow"
                inputMode="decimal"
              />
              <TextField
                control={form.control}
                name="existingMortgagePayment"
                label="Existing mortgage payment"
                inputMode="decimal"
              />
            </Row>
            <TextField
              control={form.control}
              name="qualifyingCreditScore"
              label="Credit score"
              inputMode="numeric"
              placeholder="740"
            />
          </Section>

          <Section title="Dates">
            <Row>
              <TextField control={form.control} name="applicationDate" label="Application date" type="date" />
              <TextField
                control={form.control}
                name="expectedClosingDate"
                label="Expected closing"
                type="date"
              />
            </Row>
          </Section>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
