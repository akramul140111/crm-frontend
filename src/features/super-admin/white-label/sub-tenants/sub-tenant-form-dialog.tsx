'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch, type Control } from 'react-hook-form'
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
import { plansForPartner } from '@/features/super-admin/white-label/shared/records'
import {
  addCheck,
  buildSubTenant,
  emptySubTenantForm,
  partnersWithRoom,
  subTenantCreateSchema,
  subTenantEditSchema,
  subTenantNameTaken,
  subTenantToForm,
  type SubTenantCreateInput,
  type SubTenantCreateValues,
  type SubTenantEditInput,
  type SubTenantEditValues,
} from '@/features/super-admin/white-label/sub-tenants/sub-tenants'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type { Partner, SubTenant } from '@/mocks/white-label/types'
import { useAppDispatch } from '@/redux/hooks'
import { subTenantAdded, subTenantUpdated } from '@/redux/white-label/white-label-slice'

const TRIAL_OR_ACTIVE = [
  { value: 'TRIAL', label: 'Trial' },
  { value: 'ACTIVE', label: 'Active' },
]

const planOption = (p: Plan) => ({
  value: p.id,
  label: `${p.name} (${formatMoney(p.priceMonthly, p.currency)} per month, ${p.limits.maxUsers} users)`,
})

/**
 * Create or edit a sub-tenant of one CRM. A new one goes under an active partner of the same CRM that has room
 * left, on a platform plan or that partner's own package. It only exists in this browser tab.
 */
export function SubTenantFormDialog({
  crm,
  subTenant,
  subTenants,
  partners,
  plans,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The sub-tenant to edit, or null to create one. */
  subTenant: SubTenant | null
  /** The sub-tenants, partners and plans of this CRM only. */
  subTenants: readonly SubTenant[]
  partners: readonly Partner[]
  plans: readonly Plan[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{subTenant ? `Edit ${subTenant.name}` : 'New sub-tenant'}</DialogTitle>
          <DialogDescription>
            A sub-tenant under a white-label partner of the {crmOption(crm).label}. Sample data: it stays in
            this browser tab and provisions no real account.
          </DialogDescription>
        </DialogHeader>
        {open &&
          (subTenant ? (
            <EditForm
              key={subTenant.id}
              crm={crm}
              subTenant={subTenant}
              subTenants={subTenants}
              plans={plans}
              onDone={() => onOpenChange(false)}
            />
          ) : (
            <CreateForm
              key="new"
              crm={crm}
              subTenants={subTenants}
              partners={partners}
              plans={plans}
              onDone={() => onOpenChange(false)}
            />
          ))}
      </DialogContent>
    </Dialog>
  )
}

function ContactFields({ control }: { control: Control<SubTenantEditInput> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField control={control} name="name" label="Company name" autoComplete="off" />
      <TextField control={control} name="contactName" label="Contact person" autoComplete="off" />
      <TextField
        control={control}
        name="contactEmail"
        label="Email address"
        type="email"
        autoComplete="off"
      />
      <TextField control={control} name="contactPhone" label="Phone number" type="tel" />
      <TextField control={control} name="city" label="City" autoComplete="off" />
      <TextField control={control} name="state" label="State" autoComplete="off" placeholder="CO" />
    </div>
  )
}

function EditForm({
  crm,
  subTenant,
  subTenants,
  plans,
  onDone,
}: {
  crm: CrmModule
  subTenant: SubTenant
  subTenants: readonly SubTenant[]
  plans: readonly Plan[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError } = useForm<SubTenantEditInput, unknown, SubTenantEditValues>({
    resolver: zodResolver(subTenantEditSchema),
    defaultValues: subTenantToForm(subTenant),
  })
  // The plans the parent partner may offer, and the one the sub-tenant is on now, even if it was switched off.
  const options = plans
    .filter(
      (p) =>
        p.id === subTenant.planId ||
        plansForPartner(plans, subTenant.partnerId).some((offered) => offered.id === p.id),
    )
    .map(planOption)
  const onSubmit = (values: SubTenantEditValues) => {
    if (subTenantNameTaken(subTenants, values.name, subTenant.id)) {
      setError('name', { message: 'Another sub-tenant of this product already has this name' })
      return
    }
    if (!options.some((o) => o.value === values.planId)) {
      setError('planId', { message: 'Choose a plan the partner can offer' })
      return
    }
    dispatch(
      subTenantUpdated({
        crm,
        id: subTenant.id,
        changes: {
          name: values.name.trim(),
          contactName: values.contactName.trim(),
          contactEmail: values.contactEmail.trim(),
          contactPhone: values.contactPhone.trim(),
          headquarters: { city: values.city.trim(), state: values.state },
          planId: values.planId,
        },
        at: new Date().toISOString(),
      }),
    )
    notify.success('Sub-tenant updated', `${values.name.trim()} was changed in this session only.`)
    onDone()
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Sub-tenant">
      <FieldGroup>
        <ContactFields control={control} />
        <SelectField
          control={control}
          name="planId"
          label="Plan"
          options={options}
          description="A platform plan of this product, or the partner’s own package."
        />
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
  subTenants,
  partners,
  plans,
  onDone,
}: {
  crm: CrmModule
  subTenants: readonly SubTenant[]
  partners: readonly Partner[]
  plans: readonly Plan[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError, setValue, getValues } = useForm<
    SubTenantCreateInput,
    unknown,
    SubTenantCreateValues
  >({
    resolver: zodResolver(subTenantCreateSchema),
    defaultValues: emptySubTenantForm,
  })
  const partnerId = useWatch({ control, name: 'partnerId' })
  const available = partnersWithRoom(partners, subTenants)
  // The plan chosen for one partner is not carried over to another: it may be that partner's own package.
  useEffect(() => {
    const chosen = getValues('planId')
    if (chosen && !plansForPartner(plans, partnerId).some((p) => p.id === chosen)) setValue('planId', '')
  }, [partnerId, plans, getValues, setValue])
  const planOptions = partnerId ? plansForPartner(plans, partnerId).map(planOption) : []
  const onSubmit = (values: SubTenantCreateValues) => {
    const check = addCheck(values, partners, subTenants, plans)
    if (!check.ok) {
      setError(check.field, { message: check.error })
      return
    }
    const sub = buildSubTenant({
      crm,
      values,
      plan: check.plan,
      existing: subTenants,
      at: new Date().toISOString(),
    })
    dispatch(subTenantAdded(sub))
    notify.success(
      'Sub-tenant added',
      `${sub.name} was added under ${check.partner.name} in this session only.`,
    )
    onDone()
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Sub-tenant">
      <FieldGroup>
        <ContactFields control={control as unknown as Control<SubTenantEditInput>} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name="partnerId"
            label="Partner"
            options={available.map((p) => ({ value: p.id, label: p.name }))}
            description="Active partners of this product that have room for another sub-tenant."
          />
          <SelectField control={control} name="status" label="Starts as" options={TRIAL_OR_ACTIVE} />
        </div>
        <SelectField
          control={control}
          name="planId"
          label="Plan"
          options={planOptions}
          placeholder={partnerId ? 'Choose a plan' : 'Choose a partner first'}
          description="The platform plans of this product and the partner’s own package."
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Add sub-tenant</Button>
      </DialogFooter>
    </form>
  )
}
