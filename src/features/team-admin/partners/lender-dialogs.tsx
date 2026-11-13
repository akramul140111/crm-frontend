'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { FilterSelect } from '@/components/admin/filter-bar'
import { SelectField, SwitchField, TextField, TextareaField } from '@/components/admin/form-fields'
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
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import {
  BROKER_COMP_LABEL,
  GUIDELINE_LABEL,
  LENDER_STATUS_LABEL,
  LENDER_TYPE_LABEL,
  SUBMISSION_LABEL,
  contactSchema,
  emptyLenderForm,
  guidelineSchema,
  lenderNameTaken,
  lenderSchema,
  lenderToForm,
  parseStates,
  submissionSchema,
  type ContactInput,
  type ContactValues,
  type GuidelineInput,
  type GuidelineValues,
  type LenderInput,
  type LenderValues,
  type SubmissionInput,
} from '@/features/team-admin/partners/partner-model'
import {
  GUIDELINE_CATEGORIES,
  LENDER_STATUSES,
  LENDER_TYPES,
  SUBMISSION_OUTCOMES,
  type Lender,
  type LenderContact,
  type LenderGuideline,
  type LenderSubmission,
  type SubmissionOutcome,
} from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import {
  contactSaved,
  guidelineSaved,
  lenderSaved,
  submissionOutcomeSet,
  submissionRecorded,
} from '@/redux/team-admin/partners-slice'
import { useState } from 'react'

// --- The lender ---------------------------------------------------------------------------------------------------

/** Makes a lender, or changes one: its type, the states it is licensed in, how the relationship is rated, and what it asks of brokers. */
export function LenderFormDialog({
  scope,
  lender,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  lender: Lender | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{lender ? `Edit ${lender.name}` : 'New lender'}</DialogTitle>
          <DialogDescription>
            A lender your team submits loans to. Sample data: it stays in this browser tab and no lender is
            contacted.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <LenderForm
            key={lender?.id ?? 'new'}
            scope={scope}
            lender={lender}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function LenderForm({
  scope,
  lender,
  onDone,
}: {
  scope: TenantPartners
  lender: Lender | null
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const form = useForm<LenderInput, unknown, LenderValues>({
    resolver: zodResolver(lenderSchema),
    defaultValues: lender ? lenderToForm(lender) : emptyLenderForm(),
  })
  const submit = (v: LenderValues) => {
    if (lenderNameTaken(scope.lenders, people.tenantId, v.name, lender?.id)) {
      form.setError('name', { message: 'You already have a lender with this name' })
      return
    }
    dispatch(
      lenderSaved({
        id: lender?.id ?? null,
        tenantId: people.tenantId,
        fields: {
          name: v.name,
          lenderType: v.lenderType,
          status: v.status,
          licensedStates: parseStates(v.states) ?? [],
          nmlsId: v.nmlsId === '' ? null : v.nmlsId,
          website: v.website === '' ? null : v.website,
          relationScore: Number(v.relationScore),
          brokerCompPlan: v.brokerCompPlan,
          minUnitsPerQuarter: Number(v.minUnitsPerQuarter),
          notes: v.notes === '' ? null : v.notes,
        },
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(lender ? 'Lender updated' : 'Lender added', `${v.name} was saved in this session only.`)
    onDone()
  }
  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Lender">
      <FieldGroup>
        <TextField control={form.control} name="name" label="Lender name" autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={form.control}
            name="lenderType"
            label="Type"
            options={LENDER_TYPES.map((t) => ({ value: t, label: LENDER_TYPE_LABEL[t] }))}
          />
          <SelectField
            control={form.control}
            name="status"
            label="Status"
            options={LENDER_STATUSES.map((s) => ({ value: s, label: LENDER_STATUS_LABEL[s] }))}
          />
        </div>
        <TextField
          control={form.control}
          name="states"
          label="Licensed states"
          description="Two-letter codes, separated by commas: CO, TX, GA."
          autoComplete="off"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={form.control} name="nmlsId" label="NMLS ID (optional)" autoComplete="off" />
          <TextField
            control={form.control}
            name="website"
            label="Website (optional)"
            type="text"
            autoComplete="off"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            control={form.control}
            name="relationScore"
            label="Relationship score"
            description="0 to 100"
            inputMode="numeric"
          />
          <SelectField
            control={form.control}
            name="brokerCompPlan"
            label="Broker pay"
            options={Object.entries(BROKER_COMP_LABEL).map(([value, label]) => ({ value, label }))}
          />
          <TextField
            control={form.control}
            name="minUnitsPerQuarter"
            label="Loans a quarter"
            description="The lender asks at least"
            inputMode="numeric"
          />
        </div>
        <TextareaField control={form.control} name="notes" label="Notes (optional)" rows={3} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{lender ? 'Save lender' : 'Add lender'}</Button>
      </DialogFooter>
    </form>
  )
}

// --- Guidelines ---------------------------------------------------------------------------------------------------

/** Adds or changes an underwriting guideline of a lender: its category, a link to the document, when it takes effect, and a summary. */
export function GuidelineDialog({
  scope,
  lender,
  guideline,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  lender: Lender
  guideline: LenderGuideline | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const form = useForm<GuidelineInput, unknown, GuidelineValues>({
    resolver: zodResolver(guidelineSchema),
    values: guideline
      ? {
          title: guideline.title,
          category: guideline.category,
          documentUrl: guideline.documentUrl,
          effectiveDate: guideline.effectiveDate,
          summary: guideline.summary,
        }
      : {
          title: '',
          category: 'CREDIT',
          documentUrl: '',
          effectiveDate: scope.now ? new Date(scope.now).toISOString().slice(0, 10) : '',
          summary: '',
        },
  })
  const submit = (v: GuidelineValues) => {
    dispatch(
      guidelineSaved({
        id: guideline?.id ?? null,
        tenantId: people.tenantId,
        lenderId: lender.id,
        title: v.title,
        category: v.category,
        documentUrl: v.documentUrl,
        effectiveDate: v.effectiveDate,
        summary: v.summary,
        byUserId: people.actorId,
      }),
    )
    notify.success(
      guideline ? 'Guideline updated' : 'Guideline added',
      `${lender.name}: saved in this session only.`,
    )
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{guideline ? 'Edit guideline' : 'New guideline'}</DialogTitle>
          <DialogDescription>
            {lender.name}. The document is a link: nothing is uploaded in this sample.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Guideline">
          <FieldGroup>
            <TextField control={form.control} name="title" label="Title" autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="category"
                label="Category"
                options={GUIDELINE_CATEGORIES.map((c) => ({ value: c, label: GUIDELINE_LABEL[c] }))}
              />
              <TextField control={form.control} name="effectiveDate" label="Effective from" type="date" />
            </div>
            <TextField
              control={form.control}
              name="documentUrl"
              label="Document link"
              type="text"
              autoComplete="off"
            />
            <TextareaField control={form.control} name="summary" label="Summary" rows={3} />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{guideline ? 'Save guideline' : 'Add guideline'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// --- Account executives -------------------------------------------------------------------------------------------

/** Adds or changes an account executive of a lender. A lender has one primary contact. */
export function ContactDialog({
  scope,
  lender,
  contact,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  lender: Lender
  contact: LenderContact | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const first = !scope.contacts.some((c) => c.lenderId === lender.id)
  const form = useForm<ContactInput, unknown, ContactValues>({
    resolver: zodResolver(contactSchema),
    values: contact
      ? {
          fullName: contact.fullName,
          title: contact.title,
          email: contact.email,
          phone: contact.phone,
          territory: contact.territory,
          isPrimary: contact.isPrimary,
        }
      : { fullName: '', title: 'Account Executive', email: '', phone: '', territory: '', isPrimary: first },
  })
  const submit = (v: ContactValues) => {
    dispatch(
      contactSaved({
        id: contact?.id ?? null,
        tenantId: people.tenantId,
        lenderId: lender.id,
        fullName: v.fullName,
        title: v.title,
        email: v.email,
        phone: v.phone,
        territory: v.territory,
        isPrimary: v.isPrimary,
      }),
    )
    notify.success(
      contact ? 'Contact updated' : 'Contact added',
      `${lender.name}: saved in this session only.`,
    )
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contact ? 'Edit account executive' : 'New account executive'}</DialogTitle>
          <DialogDescription>
            {lender.name}. An account executive has no login: they are a contact.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4"
          aria-label="Account executive"
        >
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={form.control} name="fullName" label="Name" autoComplete="off" />
              <TextField control={form.control} name="title" label="Title" autoComplete="off" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={form.control} name="email" label="Email" type="email" autoComplete="off" />
              <TextField control={form.control} name="phone" label="Phone" type="tel" autoComplete="off" />
            </div>
            <TextField
              control={form.control}
              name="territory"
              label="Territory (optional)"
              description="States they cover, such as CO, TX."
              autoComplete="off"
            />
            <SwitchField
              control={form.control}
              name="isPrimary"
              label="Primary contact"
              description="The person your team calls first. Choosing this moves it from the current primary contact."
            />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{contact ? 'Save contact' : 'Add contact'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// --- Submissions --------------------------------------------------------------------------------------------------

/** Records a loan file sent to an active lender. */
export function SubmissionDialog({
  scope,
  lenderId,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  /** The lender to start from, when opened from a lender. */
  lenderId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const form = useForm<SubmissionInput, unknown, z.output<typeof submissionSchema>>({
    resolver: zodResolver(submissionSchema),
    values: { loanId: '', lenderId: lenderId ?? '', notes: '' },
  })
  const submit = (v: z.output<typeof submissionSchema>) => {
    if (
      scope.submissions.some(
        (s) => s.loanId === v.loanId && s.lenderId === v.lenderId && s.outcome === 'PENDING',
      )
    ) {
      form.setError('lenderId', { message: 'This loan is already waiting with this lender' })
      return
    }
    dispatch(
      submissionRecorded({
        tenantId: people.tenantId,
        loanId: v.loanId,
        lenderId: v.lenderId,
        byUserId: people.actorId,
        notes: v.notes,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      'Submission recorded',
      `${scope.loanName(v.loanId)} was sent to ${scope.lenderName(v.lenderId)}. Nothing is sent.`,
    )
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record a submission</DialogTitle>
          <DialogDescription>
            A loan file your team sent to a lender. Record the answer when it comes. Nothing is sent from
            here.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Submission">
          <FieldGroup>
            <SelectField
              control={form.control}
              name="loanId"
              label="Loan file"
              options={scope.loanFiles
                .filter((l) => l.active)
                .map((l) => ({ value: l.id, label: `${l.loanNumber} · ${l.borrower}` }))}
            />
            <SelectField
              control={form.control}
              name="lenderId"
              label="Lender"
              options={scope.lenders
                .filter((l) => l.status === 'ACTIVE')
                .map((l) => ({ value: l.id, label: l.name }))}
            />
            <TextareaField control={form.control} name="notes" label="Note (optional)" rows={2} />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Record submission</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Records the lender's answer to a submission, and how long it took. */
export function OutcomeDialog({
  scope,
  submission,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  submission: LenderSubmission
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const [outcome, setOutcome] = useState<SubmissionOutcome>(
    submission.outcome === 'PENDING' ? 'APPROVED' : submission.outcome,
  )
  const [notes, setNotes] = useState(submission.notes ?? '')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record the lender’s answer</DialogTitle>
          <DialogDescription>
            {scope.loanName(submission.loanId)} with {scope.lenderName(submission.lenderId)}.
          </DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Answer"
          value={outcome}
          onValueChange={(v) => setOutcome(v as SubmissionOutcome)}
          options={SUBMISSION_OUTCOMES.map((o) => ({ value: o, label: SUBMISSION_LABEL[o] }))}
        />
        <Field>
          <FieldLabel htmlFor="submission-notes">Note (optional)</FieldLabel>
          <Textarea
            id="submission-notes"
            rows={3}
            value={notes}
            maxLength={300}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              dispatch(
                submissionOutcomeSet({
                  id: submission.id,
                  tenantId: scope.leads.people.tenantId,
                  outcome,
                  notes,
                  at: communicationNowIso(),
                }),
              )
              notify.success(
                'Answer recorded',
                `${scope.lenderName(submission.lenderId)}: ${SUBMISSION_LABEL[outcome].toLowerCase()}.`,
              )
              onOpenChange(false)
            }}
          >
            Save answer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
