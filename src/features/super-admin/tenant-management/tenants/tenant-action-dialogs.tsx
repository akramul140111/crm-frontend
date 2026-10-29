'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { SelectField } from '@/components/admin/form-fields'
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
import { SUSPENSION_REASONS } from '@/features/super-admin/tenant-management/shared/labels'
import {
  planChange,
  planName,
  planOptionsFor,
} from '@/features/super-admin/tenant-management/tenants/tenants'
import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type { Tenant } from '@/mocks/tenant-management/types'
import { useAppDispatch } from '@/redux/hooks'
import { tenantPlanChanged, tenantStatusChanged } from '@/redux/tenant-management/tenant-management-slice'

const planSchema = z.object({ planId: z.string().min(1, 'Choose a plan') })
const reasonSchema = z.object({ reason: z.string().min(1, 'Choose a reason') })

/** Moves a tenant to another plan of its own CRM. A cheaper plan makes the features it lacks read-only. */
export function ChangePlanDialog({
  crm,
  tenant,
  plans,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  tenant: Tenant | null
  /** The plans of this CRM only. */
  plans: readonly Plan[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open && tenant !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Change plan</DialogTitle>
          <DialogDescription>
            {tenant?.name} is on {tenant ? planName(plans, tenant.planId) : ''}. Plans of the{' '}
            {crmOption(crm).label} only. Sample data: nothing is billed.
          </DialogDescription>
        </DialogHeader>
        {open && tenant && (
          <ChangePlanForm
            key={tenant.id}
            crm={crm}
            tenant={tenant}
            plans={plans}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChangePlanForm({
  crm,
  tenant,
  plans,
  onDone,
}: {
  crm: CrmModule
  tenant: Tenant
  plans: readonly Plan[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError } = useForm<{ planId: string }>({
    resolver: zodResolver(planSchema),
    defaultValues: { planId: '' },
  })
  const current = plans.find((p) => p.id === tenant.planId)
  const options = planOptionsFor(plans, tenant.resellerId).filter((p) => p.id !== tenant.planId)
  const chosenId = useWatch({ control, name: 'planId' })
  const chosen = options.find((p) => p.id === chosenId)
  const preview = chosen ? planChange(tenant, current, chosen) : null

  const onSubmit = ({ planId }: { planId: string }) => {
    const next = options.find((p) => p.id === planId)
    if (!next) {
      setError('planId', { message: `Choose a plan of the ${crmOption(crm).label}` })
      return
    }
    const result = planChange(tenant, current, next)
    if (!result.ok) {
      setError('planId', { message: result.error })
      return
    }
    dispatch(tenantPlanChanged({ crm, id: tenant.id, change: result.change, at: new Date().toISOString() }))
    notify.success(
      result.downgrade ? 'Plan downgraded' : 'Plan changed',
      `${tenant.name} is now on ${next.name} in this session only.`,
    )
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Change plan">
      <FieldGroup>
        <SelectField
          control={control}
          name="planId"
          label="New plan"
          options={options.map((p) => ({
            value: p.id,
            label: `${p.name} (${formatMoney(p.priceMonthly, p.currency)} per month, ${p.limits.maxUsers} users)`,
          }))}
        />
      </FieldGroup>
      {chosen && preview && (
        <p className="text-muted-foreground text-sm" role="status">
          {preview.ok
            ? preview.downgrade
              ? `A downgrade. The seat limit becomes ${chosen.limits.maxUsers}.${
                  preview.change.readOnlyFeatures.length > 0
                    ? ` These features become read-only: ${preview.change.readOnlyFeatures.join(', ')}.`
                    : ' No feature is lost.'
                }`
              : `The seat limit becomes ${chosen.limits.maxUsers}.`
            : preview.error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Change plan</Button>
      </DialogFooter>
    </form>
  )
}

/** Suspends a tenant, with the reason. A suspended tenant stays suspended until it is reactivated. */
export function SuspendDialog({
  crm,
  tenant,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  tenant: Tenant | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open && tenant !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Suspend this tenant?</DialogTitle>
          <DialogDescription>
            {tenant?.name} will be locked in the {crmOption(crm).label} until it is reactivated. Its data is
            kept. Changes stay in this browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && tenant && (
          <SuspendForm key={tenant.id} crm={crm} tenant={tenant} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function SuspendForm({ crm, tenant, onDone }: { crm: CrmModule; tenant: Tenant; onDone: () => void }) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit } = useForm<{ reason: string }>({
    resolver: zodResolver(reasonSchema),
    defaultValues: { reason: '' },
  })
  const onSubmit = ({ reason }: { reason: string }) => {
    dispatch(
      tenantStatusChanged({
        crm,
        id: tenant.id,
        status: 'SUSPENDED',
        reason,
        at: new Date().toISOString(),
      }),
    )
    notify.success('Tenant suspended', `${tenant.name} was suspended in this session only.`)
    onDone()
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Suspend tenant">
      <FieldGroup>
        <SelectField control={control} name="reason" label="Reason" options={SUSPENSION_REASONS} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive">
          Suspend tenant
        </Button>
      </DialogFooter>
    </form>
  )
}
