'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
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
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  emptyPolicyForm,
  nextPolicyId,
  policyNameTaken,
  policySchema,
  policyToForm,
  type PolicyFormValues,
} from '@/features/super-admin/platform-control/rate-limits/policy-form'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import { useAppDispatch } from '@/redux/hooks'
import { policyAdded, policyUpdated } from '@/redux/platform-control/rate-limits-slice'
import {
  RATE_LIMIT_SCOPES,
  RATE_LIMIT_UNITS,
  type RateLimitPolicy,
  type RateLimitScope,
  type RateLimitUnit,
} from '@/mocks/platform-control/types'

const SCOPE_OPTIONS: { value: RateLimitScope; label: string }[] = RATE_LIMIT_SCOPES.map((value) => ({
  value,
  label: { PLATFORM: 'Whole platform', TENANT: 'Each tenant', USER: 'Each user', IP: 'Each IP address' }[
    value
  ],
}))
const UNIT_OPTIONS: { value: RateLimitUnit; label: string }[] = RATE_LIMIT_UNITS.map((value) => ({
  value,
  label: { SECOND: 'Seconds', MINUTE: 'Minutes', HOUR: 'Hours', DAY: 'Days' }[value],
}))

/** Create a policy (no `policy`) or edit one. The policy belongs to the page's CRM and can't be moved. */
export function PolicyFormDialog({
  crm,
  policy,
  policies,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  policy: RateLimitPolicy | null
  /** The CRM's current policies, to check the name is not already used. */
  policies: readonly RateLimitPolicy[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const editing = policy !== null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit rate-limit policy' : 'New rate-limit policy'}</DialogTitle>
          <DialogDescription>
            {editing ? 'Changes apply to' : 'The policy is added to'} the {crmOption(crm).label} only. Sample
            data: nothing is saved to a server.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <PolicyForm
            key={policy?.id ?? 'new'}
            crm={crm}
            policy={policy}
            policies={policies}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PolicyForm({
  crm,
  policy,
  policies,
  onDone,
}: {
  crm: CrmModule
  policy: RateLimitPolicy | null
  policies: readonly RateLimitPolicy[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const { control, handleSubmit, setError } = useForm<PolicyFormValues>({
    resolver: zodResolver(policySchema),
    defaultValues: policy ? policyToForm(policy) : emptyPolicyForm,
  })

  const onSubmit = (values: PolicyFormValues) => {
    if (policyNameTaken(policies, values.name, policy?.id)) {
      setError('name', { message: 'Another policy in this CRM already has this name' })
      return
    }
    const changes = {
      name: values.name,
      description: values.description,
      resource: values.resource,
      scope: values.scope,
      limit: Number(values.limit),
      window: { value: Number(values.windowValue), unit: values.windowUnit },
      status: values.enabled ? ('ACTIVE' as const) : ('DISABLED' as const),
    }
    const stamp = { updatedAt: new Date().toISOString(), updatedByUserId: actingUserId }
    if (policy) {
      dispatch(policyUpdated({ crm, id: policy.id, changes, ...stamp }))
      notify.success('Policy updated', `${values.name} was changed in this session only.`)
    } else {
      dispatch(
        policyAdded({
          id: nextPolicyId(crm, policies),
          crm,
          ...changes,
          currentRequests: 0,
          requests24h: 0,
          ...stamp,
        }),
      )
      notify.success('Policy created', `${values.name} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Policy name" autoComplete="off" />
        <TextareaField control={control} name="description" label="Description" rows={2} />
        <TextField
          control={control}
          name="resource"
          label="Resource"
          description="A label for what is limited, for example POST /api/v1/reports. It does not point to a real endpoint."
          autoComplete="off"
        />
        <SelectField control={control} name="scope" label="Applies to" options={SCOPE_OPTIONS} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField control={control} name="limit" label="Limit" inputMode="numeric" autoComplete="off" />
          <TextField
            control={control}
            name="windowValue"
            label="Window"
            inputMode="numeric"
            autoComplete="off"
          />
          <SelectField control={control} name="windowUnit" label="Unit" options={UNIT_OPTIONS} />
        </div>
        <SwitchField
          control={control}
          name="enabled"
          label="Enabled"
          description="A disabled policy is not enforced."
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{policy ? 'Save changes' : 'Create policy'}</Button>
      </DialogFooter>
    </form>
  )
}
