'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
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
import { FieldGroup } from '@/components/ui/field'
import {
  PARTNER_STATUS_LABEL,
  PARTNER_TYPE_LABEL,
  agreementSchema,
  basisFor,
  emptyPartnerForm,
  feeText,
  partnerEmailTaken,
  partnerSchema,
  partnerToForm,
  type AgreementInput,
  type AgreementValues,
  type PartnerInput,
  type PartnerValues,
} from '@/features/team-admin/partners/partner-model'
import {
  PARTNER_STATUSES,
  PARTNER_TYPES,
  type ReferralPartner,
} from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { fullName } from '@/features/team-admin/people/people-data'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { feeAgreementSaved, partnerSaved } from '@/redux/team-admin/partners-slice'

const FEE_TYPES = [
  { value: 'FLAT', label: 'A flat amount' },
  { value: 'PERCENTAGE', label: 'A percent' },
]

/**
 * Makes a referral partner, or changes one. A partner is one outside person with a fixed loan officer or agent who gets all
 * their leads, and may have a fee agreement. They get a portal login separately, once they are active.
 */
export function PartnerFormDialog({
  scope,
  partner,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  /** The partner to change, or null to make one. */
  partner: ReferralPartner | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{partner ? `Edit ${partner.fullName}` : 'New referral partner'}</DialogTitle>
          <DialogDescription>
            An outside broker or referral partner. Every lead they send goes to the person you choose. Sample
            data: it stays in this browser tab and nobody is invited.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <PartnerForm
            key={partner?.id ?? 'new'}
            scope={scope}
            partner={partner}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PartnerForm({
  scope,
  partner,
  onDone,
}: {
  scope: TenantPartners
  partner: ReferralPartner | null
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const form = useForm<PartnerInput, unknown, PartnerValues>({
    resolver: zodResolver(partnerSchema),
    defaultValues: partner ? partnerToForm(partner) : emptyPartnerForm(people.actorId),
  })
  const feeEnabled = useWatch({ control: form.control, name: 'feeEnabled' })
  const feeType = useWatch({ control: form.control, name: 'feeType' })
  const assignees = people.users.filter((u) => u.status === 'ACTIVE' || u.id === partner?.assignedUserId)

  const submit = (v: PartnerValues) => {
    if (partnerEmailTaken(scope.partners, people.tenantId, v.email, partner?.id)) {
      form.setError('email', { message: 'Another partner already has this email' })
      return
    }
    dispatch(
      partnerSaved({
        id: partner?.id ?? null,
        tenantId: people.tenantId,
        crm: people.crm,
        fields: {
          firstName: v.firstName,
          lastName: v.lastName,
          companyName: v.companyName === '' ? null : v.companyName,
          email: v.email,
          phone: v.phone,
          licenseNumber: v.licenseNumber === '' ? null : v.licenseNumber,
          partnerType: v.partnerType,
          status: v.status,
          assignedUserId: v.assignedUserId,
          agreement: {
            enabled: v.feeEnabled,
            type: v.feeType,
            value: v.feeEnabled ? Number(v.feeValue) : null,
          },
          internalNotes: v.internalNotes === '' ? null : v.internalNotes,
        },
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      partner ? 'Partner updated' : 'Partner added',
      `${v.firstName} ${v.lastName} was saved in this session only.`,
    )
    onDone()
  }
  return (
    <form
      onSubmit={form.handleSubmit(submit)}
      noValidate
      className="grid gap-4"
      aria-label="Referral partner"
    >
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={form.control} name="firstName" label="First name" autoComplete="off" />
          <TextField control={form.control} name="lastName" label="Last name" autoComplete="off" />
        </div>
        <TextField control={form.control} name="companyName" label="Company (optional)" autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={form.control} name="email" label="Email" type="email" autoComplete="off" />
          <TextField control={form.control} name="phone" label="Phone" type="tel" autoComplete="off" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={form.control}
            name="partnerType"
            label="Type"
            options={PARTNER_TYPES.map((t) => ({ value: t, label: PARTNER_TYPE_LABEL[t] }))}
          />
          <TextField
            control={form.control}
            name="licenseNumber"
            label="License number (optional)"
            autoComplete="off"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={form.control}
            name="assignedUserId"
            label="Gets their leads"
            description="Every lead this partner sends is assigned to this person."
            options={assignees.map((u) => ({ value: u.id, label: fullName(u) }))}
          />
          <SelectField
            control={form.control}
            name="status"
            label="Status"
            options={PARTNER_STATUSES.map((s) => ({ value: s, label: PARTNER_STATUS_LABEL[s] }))}
          />
        </div>
        <fieldset className="grid gap-3 rounded-xl border p-4">
          <legend className="px-1 text-sm font-medium">Referral fee</legend>
          <SwitchField
            control={form.control}
            name="feeEnabled"
            label="This partner is paid a fee when a deal closes"
            description="Without a fee agreement, a closed deal earns the partner nothing."
          />
          {feeEnabled && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField control={form.control} name="feeType" label="Fee is" options={FEE_TYPES} />
              <TextField
                control={form.control}
                name="feeValue"
                label={feeType === 'FLAT' ? 'Amount ($)' : 'Percent'}
                inputMode="decimal"
                description={
                  feeType === 'FLAT'
                    ? 'Paid once for each closing.'
                    : people.crm === 'mortgage'
                      ? 'Of the loan amount, such as 0.25.'
                      : 'Of the gross commission, such as 25.'
                }
              />
            </div>
          )}
        </fieldset>
        <TextareaField
          control={form.control}
          name="internalNotes"
          label="Internal notes (optional)"
          rows={3}
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{partner ? 'Save partner' : 'Add partner'}</Button>
      </DialogFooter>
    </form>
  )
}

/** The fee agreement of one partner: whether they are paid, and how much. Fees already made keep their amount. */
export function AgreementDialog({
  scope,
  partner,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  partner: ReferralPartner
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const form = useForm<AgreementInput, unknown, AgreementValues>({
    resolver: zodResolver(agreementSchema),
    defaultValues: {
      enabled: partner.referralFeeEnabled,
      type: partner.referralFeeType ?? 'FLAT',
      value: partner.referralFeeValue === null ? '' : String(partner.referralFeeValue),
    },
  })
  const enabled = useWatch({ control: form.control, name: 'enabled' })
  const type = useWatch({ control: form.control, name: 'type' })
  const submit = (v: AgreementValues) => {
    dispatch(
      feeAgreementSaved({
        partnerId: partner.id,
        tenantId: people.tenantId,
        crm: people.crm,
        enabled: v.enabled,
        type: v.type,
        value: v.enabled ? Number(v.value) : null,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      'Fee agreement saved',
      v.enabled
        ? `${partner.fullName}: ${feeText({ referralFeeEnabled: true, referralFeeType: v.type, referralFeeValue: Number(v.value), referralFeeBasis: basisFor(people.crm, v.type) })}.`
        : `${partner.fullName} is no longer paid a fee.`,
    )
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Fee agreement</DialogTitle>
          <DialogDescription>
            {partner.fullName}. A fee is earned when a deal the partner sent closes, and only while this
            agreement is on.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4"
          aria-label="Fee agreement"
        >
          <FieldGroup>
            <SwitchField control={form.control} name="enabled" label="Paid a fee when a deal closes" />
            {enabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField control={form.control} name="type" label="Fee is" options={FEE_TYPES} />
                <TextField
                  control={form.control}
                  name="value"
                  label={type === 'FLAT' ? 'Amount ($)' : 'Percent'}
                  inputMode="decimal"
                  description={
                    type === 'FLAT'
                      ? 'Paid once for each closing.'
                      : people.crm === 'mortgage'
                        ? 'Of the loan amount.'
                        : 'Of the gross commission.'
                  }
                />
              </div>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save agreement</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
