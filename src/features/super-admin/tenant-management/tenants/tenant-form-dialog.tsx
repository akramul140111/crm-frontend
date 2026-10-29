'use client'

import { zodResolver } from '@hookform/resolvers/zod'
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
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import { TIMEZONE_OPTIONS, businessTypeOptions } from '@/features/super-admin/tenant-management/shared/labels'
import {
  DIRECT,
  buildTenant,
  editToChanges,
  emptyTenantForm,
  planOptionsFor,
  tenantCreateSchema,
  tenantEditSchema,
  tenantNameTaken,
  tenantToForm,
  type TenantCreateInput,
  type TenantCreateValues,
  type TenantEditInput,
  type TenantEditValues,
} from '@/features/super-admin/tenant-management/tenants/tenants'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import { resellers } from '@/mocks/modules/white-label-reseller'
import type { Tenant } from '@/mocks/tenant-management/types'
import { useAppDispatch } from '@/redux/hooks'
import { tenantAdded, tenantUpdated } from '@/redux/tenant-management/tenant-management-slice'

const TRIAL_OR_ACTIVE = [
  { value: 'TRIAL', label: 'Trial' },
  { value: 'ACTIVE', label: 'Active' },
]
const RESELLER_OPTIONS = [
  { value: DIRECT, label: 'Direct (no partner)' },
  ...resellers.filter((r) => r.status === 'ACTIVE').map((r) => ({ value: r.id, label: r.name })),
]

/**
 * Create or edit a tenant of one CRM. A new tenant starts with the plan, partner and status chosen here and a
 * setup wizard that has not started. The tenant only exists in this browser tab: no account is provisioned.
 */
export function TenantFormDialog({
  crm,
  tenant,
  tenants,
  plans,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The tenant to edit, or null to create one. */
  tenant: Tenant | null
  /** The tenants of this CRM only. */
  tenants: readonly Tenant[]
  /** The plans of this CRM only. */
  plans: readonly Plan[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tenant ? `Edit ${tenant.name}` : 'New tenant'}</DialogTitle>
          <DialogDescription>
            A tenant of the {crmOption(crm).label} only. Sample data: it stays in this browser tab and
            provisions no real account.
          </DialogDescription>
        </DialogHeader>
        {open &&
          (tenant ? (
            <EditForm
              key={tenant.id}
              crm={crm}
              tenant={tenant}
              tenants={tenants}
              onDone={() => onOpenChange(false)}
            />
          ) : (
            <CreateForm
              key="new"
              crm={crm}
              tenants={tenants}
              plans={plans}
              onDone={() => onOpenChange(false)}
            />
          ))}
      </DialogContent>
    </Dialog>
  )
}

function ContactFields({
  control,
  crm,
  businessType,
}: {
  control: Control<TenantEditInput>
  crm: CrmModule
  businessType?: Tenant['businessType']
}) {
  return (
    <>
      <TextField control={control} name="name" label="Company name" autoComplete="off" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={control} name="contactName" label="Contact person" autoComplete="off" />
        <SelectField
          control={control}
          name="businessType"
          label="Business type"
          options={businessTypeOptions(crm, businessType)}
        />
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
        <SelectField control={control} name="timezone" label="Time zone" options={TIMEZONE_OPTIONS} />
      </div>
    </>
  )
}

function EditForm({
  crm,
  tenant,
  tenants,
  onDone,
}: {
  crm: CrmModule
  tenant: Tenant
  tenants: readonly Tenant[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError } = useForm<TenantEditInput, unknown, TenantEditValues>({
    resolver: zodResolver(tenantEditSchema),
    defaultValues: tenantToForm(tenant),
  })

  const onSubmit = (values: TenantEditValues) => {
    if (tenantNameTaken(tenants, values.name, tenant.id)) {
      setError('name', { message: 'Another tenant of this product already has this name' })
      return
    }
    dispatch(
      tenantUpdated({
        crm,
        id: tenant.id,
        changes: editToChanges(values, tenants, tenant),
        at: new Date().toISOString(),
      }),
    )
    notify.success('Tenant updated', `${values.name.trim()} was changed in this session only.`)
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Tenant">
      <FieldGroup>
        <ContactFields control={control} crm={crm} businessType={tenant.businessType} />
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
  tenants,
  plans,
  onDone,
}: {
  crm: CrmModule
  tenants: readonly Tenant[]
  plans: readonly Plan[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const { control, handleSubmit, setError } = useForm<TenantCreateInput, unknown, TenantCreateValues>({
    resolver: zodResolver(tenantCreateSchema),
    defaultValues: emptyTenantForm(crm),
  })
  const reseller = useWatch({ control, name: 'resellerId' })
  const planOptions = planOptionsFor(plans, reseller === DIRECT ? null : reseller).map((p) => ({
    value: p.id,
    label: `${p.name} (${formatMoney(p.priceMonthly, p.currency)} per month, ${p.limits.maxUsers} users)`,
  }))

  const onSubmit = (values: TenantCreateValues) => {
    if (tenantNameTaken(tenants, values.name)) {
      setError('name', { message: 'Another tenant of this product already has this name' })
      return
    }
    const plan = planOptionsFor(plans, values.resellerId === DIRECT ? null : values.resellerId).find(
      (p) => p.id === values.planId,
    )
    if (!plan) {
      setError('planId', { message: `Choose a plan of the ${crmOption(crm).label}` })
      return
    }
    const tenant = buildTenant({
      crm,
      values,
      plan,
      existing: tenants,
      actorUserId,
      at: new Date().toISOString(),
    })
    dispatch(tenantAdded(tenant))
    notify.success('Tenant added', `${tenant.name} was added in this session only.`)
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Tenant">
      <FieldGroup>
        <ContactFields control={control as unknown as Control<TenantEditInput>} crm={crm} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name="resellerId"
            label="Partner"
            options={RESELLER_OPTIONS}
            description="A partner’s custom package is offered only to its own tenants."
          />
          <SelectField control={control} name="status" label="Starts as" options={TRIAL_OR_ACTIVE} />
        </div>
        <SelectField
          control={control}
          name="planId"
          label="Plan"
          options={planOptions}
          description={`Active plans of the ${crmOption(crm).label}. A trial lasts as long as the plan’s trial period.`}
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Add tenant</Button>
      </DialogFooter>
    </form>
  )
}
