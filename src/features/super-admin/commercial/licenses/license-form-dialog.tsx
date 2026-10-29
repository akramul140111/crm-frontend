'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { SelectField, TextField } from '@/components/admin/form-fields'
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
  emptyLicenseForm,
  licenseSchema,
  licenseToForm,
  type LicenseFormInput,
  type LicenseFormValues,
} from '@/features/super-admin/commercial/licenses/licenses'
import { tenantName } from '@/features/super-admin/commercial/shared/lookups'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { LICENSE_KINDS, type License, type Plan, type Subscription } from '@/mocks/commercial/types'
import { useAppDispatch } from '@/redux/hooks'
import { licenseAdded, licenseUpdated } from '@/redux/commercial/commercial-slice'

const KIND_OPTIONS = LICENSE_KINDS.map((k) => ({
  value: k,
  label: k === 'SEAT' ? 'Seat license' : 'Module license',
}))

/** Create (assign) or edit a mock license of one CRM. It exists only in this browser tab. */
export function LicenseFormDialog({
  crm,
  license,
  licenses,
  plans,
  subscriptions,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The license to edit, or null to assign a new one. */
  license: License | null
  licenses: readonly License[]
  plans: readonly Plan[]
  subscriptions: readonly Subscription[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{license ? `Edit ${license.name}` : 'Assign a license'}</DialogTitle>
          <DialogDescription>
            A license of the {crmOption(crm).label} only. A license is separate from the customer’s
            subscription. Sample data: it stays in this browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <LicenseForm
            key={license?.id ?? 'new'}
            crm={crm}
            license={license}
            licenses={licenses}
            plans={plans}
            subscriptions={subscriptions}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function LicenseForm({
  crm,
  license,
  licenses,
  plans,
  subscriptions,
  onDone,
}: {
  crm: CrmModule
  license: License | null
  licenses: readonly License[]
  plans: readonly Plan[]
  subscriptions: readonly Subscription[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const today = new Date(MOCK_NOW).toISOString().slice(0, 10)
  const { control, handleSubmit } = useForm<LicenseFormInput, unknown, LicenseFormValues>({
    resolver: zodResolver(licenseSchema(license?.seatsAssigned ?? 0)),
    defaultValues: license ? licenseToForm(license) : emptyLicenseForm(today),
  })
  const kind = useWatch({ control, name: 'kind' })
  const customerOptions = [...new Set(subscriptions.map((s) => s.tenantId))].map((id) => ({
    value: id,
    label: tenantName(id),
  }))
  const planOptions = plans.map((p) => ({ value: p.id, label: p.name }))

  const onSubmit = (values: LicenseFormValues) => {
    const at = new Date().toISOString()
    const expiresAt = `${values.expiresOn}T23:59:00Z`
    const subscription =
      subscriptions.find((s) => s.tenantId === values.tenantId && s.planId === values.planId) ??
      subscriptions.find((s) => s.tenantId === values.tenantId) ??
      null
    if (license) {
      dispatch(
        licenseUpdated({
          crm,
          id: license.id,
          changes: {
            name: values.name.trim(),
            tenantId: values.tenantId,
            planId: values.planId,
            subscriptionId: subscription?.id ?? license.subscriptionId,
            scope: values.scope.trim(),
            expiresAt,
            seatsPurchased: license.kind === 'SEAT' ? values.seatsPurchased : null,
          },
          at,
          now: MOCK_NOW,
        }),
      )
      notify.success('License updated', `${values.name.trim()} was changed in this session only.`)
    } else {
      const sequence = licenses.length + 1
      const id = `lic_${crm[0]}_${String(sequence).padStart(3, '0')}`
      dispatch(
        licenseAdded({
          id,
          crm,
          name: values.name.trim(),
          kind: values.kind,
          tenantId: values.tenantId,
          planId: values.planId,
          subscriptionId: subscription?.id ?? null,
          scope: values.scope.trim(),
          issuedAt: `${values.issuedOn}T15:00:00Z`,
          expiresAt,
          seatsPurchased: values.kind === 'SEAT' ? values.seatsPurchased : null,
          seatsAssigned: values.kind === 'SEAT' ? 0 : null,
          status: 'ACTIVE',
          updatedAt: at,
          history: [{ id: `${id}_ev_issued`, at, type: 'ISSUED', note: 'License assigned in this session.' }],
        }),
      )
      notify.success('License assigned', `${values.name.trim()} was added in this session only.`)
    }
    onDone()
  }

  const isSeat = (license ? license.kind : kind) === 'SEAT'

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="License name" autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name="kind"
            label="License type"
            options={KIND_OPTIONS}
            disabled={license !== null}
          />
          <SelectField control={control} name="tenantId" label="Customer" options={customerOptions} />
        </div>
        <SelectField control={control} name="planId" label="Subscription plan" options={planOptions} />
        <TextField
          control={control}
          name="scope"
          label="Scope"
          autoComplete="off"
          description="What the license covers."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            control={control}
            name="issuedOn"
            label="Issued"
            type="date"
            disabled={license !== null}
          />
          <TextField control={control} name="expiresOn" label="Expires" type="date" />
        </div>
        {isSeat && (
          <TextField
            control={control}
            name="seatsPurchased"
            label="Seats purchased"
            inputMode="numeric"
            description={
              license && (license.seatsAssigned ?? 0) > 0
                ? `${license.seatsAssigned} seats are assigned today.`
                : undefined
            }
          />
        )}
      </FieldGroup>
      {license?.status === 'EXPIRED' && (
        <p className="text-muted-foreground text-xs">
          Setting an expiry date in the future renews an expired license.
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{license ? 'Save changes' : 'Assign license'}</Button>
      </DialogFooter>
    </form>
  )
}
