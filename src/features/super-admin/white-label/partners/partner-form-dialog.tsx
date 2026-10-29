'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Control } from 'react-hook-form'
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
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import {
  editToChanges,
  emptyPartnerForm,
  partnerCreateSchema,
  partnerEditSchema,
  partnerNameTaken,
  partnerToForm,
  provisionPartner,
  type PartnerCreateInput,
  type PartnerCreateValues,
  type PartnerEditInput,
  type PartnerEditValues,
} from '@/features/super-admin/white-label/partners/partners'
import { platformTiers } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type { Partner } from '@/mocks/white-label/types'
import { useAppDispatch } from '@/redux/hooks'
import { partnerProvisioned, partnerUpdated } from '@/redux/white-label/white-label-slice'

/**
 * Create or edit a white-label partner of one CRM. A new partner is pending until it is activated, and gets a
 * default plan package copied from the platform tier chosen here. The partner only exists in this browser tab.
 */
export function PartnerFormDialog({
  crm,
  partner,
  partners,
  plans,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The partner to edit, or null to create one. */
  partner: Partner | null
  /** The partners of this CRM only. */
  partners: readonly Partner[]
  /** The plans of this CRM only. */
  plans: readonly Plan[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{partner ? `Edit ${partner.name}` : 'New partner'}</DialogTitle>
          <DialogDescription>
            A white-label partner of the {crmOption(crm).label} only. Sample data: it stays in this browser
            tab and provisions no real account.
          </DialogDescription>
        </DialogHeader>
        {open &&
          (partner ? (
            <EditForm
              key={partner.id}
              crm={crm}
              partner={partner}
              partners={partners}
              onDone={() => onOpenChange(false)}
            />
          ) : (
            <CreateForm
              key="new"
              crm={crm}
              partners={partners}
              plans={plans}
              onDone={() => onOpenChange(false)}
            />
          ))}
      </DialogContent>
    </Dialog>
  )
}

function Fields({ control, crm }: { control: Control<PartnerEditInput>; crm: CrmModule }) {
  void crm
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={control} name="name" label="Partner name" autoComplete="off" />
        <TextField control={control} name="legalName" label="Company name" autoComplete="off" />
        <TextField control={control} name="contactName" label="Contact person" autoComplete="off" />
        <TextField
          control={control}
          name="contactEmail"
          label="Email address"
          type="email"
          autoComplete="off"
        />
        <TextField control={control} name="contactPhone" label="Phone number" type="tel" />
        <TextField
          control={control}
          name="billingEmail"
          label="Billing email"
          type="email"
          autoComplete="off"
        />
        <TextField
          control={control}
          name="supportEmail"
          label="Support email"
          type="email"
          autoComplete="off"
        />
        <TextField
          control={control}
          name="platformSharePercent"
          label="Platform share (%)"
          inputMode="decimal"
          description="What the platform keeps of each payment. The partner keeps the rest."
        />
        <TextField control={control} name="maxSubTenants" label="Sub-tenant limit" inputMode="numeric" />
      </div>
    </>
  )
}

function EditForm({
  crm,
  partner,
  partners,
  onDone,
}: {
  crm: CrmModule
  partner: Partner
  partners: readonly Partner[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError } = useForm<PartnerEditInput, unknown, PartnerEditValues>({
    resolver: zodResolver(partnerEditSchema),
    defaultValues: partnerToForm(partner),
  })
  const onSubmit = (values: PartnerEditValues) => {
    if (partnerNameTaken(partners, values.name, partner.id)) {
      setError('name', { message: 'Another partner of this product already has this name' })
      return
    }
    dispatch(
      partnerUpdated({ crm, id: partner.id, changes: editToChanges(values), at: new Date().toISOString() }),
    )
    notify.success('Partner updated', `${values.name.trim()} was changed in this session only.`)
    onDone()
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Partner">
      <FieldGroup>
        <Fields control={control} crm={crm} />
        <p className="text-muted-foreground text-sm">
          A new platform share applies to payments from now on. Payments already recorded keep the share they
          had.
        </p>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Save changes</Button>
      </DialogFooter>
    </form>
  )
}

function CreateForm({
  crm,
  partners,
  plans,
  onDone,
}: {
  crm: CrmModule
  partners: readonly Partner[]
  plans: readonly Plan[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const { control, handleSubmit, setError } = useForm<PartnerCreateInput, unknown, PartnerCreateValues>({
    resolver: zodResolver(partnerCreateSchema),
    defaultValues: emptyPartnerForm,
  })
  const tiers = platformTiers(plans)
  const onSubmit = (values: PartnerCreateValues) => {
    if (partnerNameTaken(partners, values.name)) {
      setError('name', { message: 'Another partner of this product already has this name' })
      return
    }
    const tier = tiers.find((p) => p.id === values.tierPlanId)
    if (!tier) {
      setError('tierPlanId', { message: `Choose a platform plan of the ${crmOption(crm).label}` })
      return
    }
    const { partner, plan } = provisionPartner({
      crm,
      values,
      tier,
      existing: partners,
      existingPlanIds: plans.map((p) => p.id),
      actorUserId,
      at: new Date().toISOString(),
    })
    dispatch(partnerProvisioned({ partner, plan }))
    notify.success('Partner added', `${partner.name} was added as a pending partner in this session only.`)
    onDone()
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Partner">
      <FieldGroup>
        <Fields control={control as unknown as Control<PartnerEditInput>} crm={crm} />
        <SelectField
          control={control}
          name="tierPlanId"
          label="Default package based on"
          options={tiers.map((p) => ({
            value: p.id,
            label: `${p.name} (${formatMoney(p.priceMonthly, p.currency)} per month, ${p.limits.maxUsers} users)`,
          }))}
          description="A package of the partner’s own is made as a copy of this plan. The partner can customize it later."
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Add partner</Button>
      </DialogFooter>
    </form>
  )
}
