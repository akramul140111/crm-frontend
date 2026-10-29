'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import {
  CheckboxGroupField,
  SelectField,
  SwitchField,
  TextField,
  TextareaField,
} from '@/components/admin/form-fields'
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
  emptyPlanForm,
  featureOptions,
  formToPlanChanges,
  planIdFromName,
  planNameTaken,
  planToForm,
} from '@/features/super-admin/commercial/plans/plans'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import {
  NO_PARTNER,
  partnerPlanSchema,
  type PartnerPlanInput,
  type PartnerPlanValues,
} from '@/features/super-admin/white-label/plans/plans'
import type { CrmModule } from '@/lib/crm-module'
import { BILLING_INTERVALS, type Plan } from '@/mocks/commercial/types'
import type { Partner } from '@/mocks/white-label/types'
import { useAppDispatch } from '@/redux/hooks'
import { planAdded, planUpdated } from '@/redux/white-label/white-label-slice'

const INTERVAL_OPTIONS = BILLING_INTERVALS.map((i) => ({ value: i, label: humanize(i) }))
const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'US dollar (USD)' },
  { value: 'CAD', label: 'Canadian dollar (CAD)' },
]

/**
 * Create or edit a plan of one CRM's white-label ecosystem: a platform plan, or a package that belongs to one
 * partner of the same CRM. A partner customizes its own package here (price, seats, limits, features). The plan
 * only exists in this browser tab: no billing system is changed.
 */
export function PartnerPlanFormDialog({
  crm,
  plan,
  plans,
  partners,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The plan to edit, or null to create one. */
  plan: Plan | null
  /** The plans and partners of this CRM only. */
  plans: readonly Plan[]
  partners: readonly Partner[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{plan ? `Edit ${plan.name}` : 'New plan'}</DialogTitle>
          <DialogDescription>
            A plan of the {crmOption(crm).label} only. Sample data: it stays in this browser tab and changes
            no real billing system.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <PlanForm
            key={plan?.id ?? 'new'}
            crm={crm}
            plan={plan}
            plans={plans}
            partners={partners}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PlanForm({
  crm,
  plan,
  plans,
  partners,
  onDone,
}: {
  crm: CrmModule
  plan: Plan | null
  plans: readonly Plan[]
  partners: readonly Partner[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError } = useForm<PartnerPlanInput, unknown, PartnerPlanValues>({
    resolver: zodResolver(partnerPlanSchema),
    defaultValues: plan
      ? { ...planToForm(plan), resellerId: plan.resellerId ?? NO_PARTNER }
      : { ...emptyPlanForm, resellerId: NO_PARTNER },
  })
  const options = [...new Set([...featureOptions(crm), ...(plan?.features ?? [])])].map((name) => ({
    value: name,
    label: name,
  }))
  const partnerOptions = [
    { value: NO_PARTNER, label: 'No partner: a platform plan' },
    ...partners.map((p) => ({ value: p.id, label: p.name })),
  ]

  const onSubmit = (values: PartnerPlanValues) => {
    if (planNameTaken(plans, crm, values.name, plan?.id)) {
      setError('name', { message: 'Another plan of this product already has this name' })
      return
    }
    const owner = values.resellerId === NO_PARTNER ? null : values.resellerId
    if (owner && !partners.some((p) => p.id === owner)) {
      setError('resellerId', { message: `Choose a partner of the ${crmOption(crm).label}` })
      return
    }
    const at = new Date().toISOString()
    const changes = formToPlanChanges(values)
    if (plan) {
      dispatch(planUpdated({ crm, id: plan.id, changes, at }))
      notify.success('Plan updated', `${changes.name} was changed in this session only.`)
    } else {
      dispatch(
        planAdded({
          ...changes,
          id: planIdFromName(crm, changes.name),
          crm,
          sourcePlanId: null,
          resellerId: owner,
          createdAt: at,
          updatedAt: at,
        }),
      )
      notify.success('Plan added', `${changes.name} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Plan">
      <FieldGroup>
        <TextField control={control} name="name" label="Plan name" autoComplete="off" />
        <TextareaField control={control} name="description" label="Description" rows={2} />
        <SelectField
          control={control}
          name="resellerId"
          label="Partner"
          options={partnerOptions}
          disabled={plan !== null}
          description={
            plan
              ? 'A plan stays with its partner.'
              : 'Leave it as a platform plan, or make it a package of one partner.'
          }
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name="interval"
            label="Billing interval"
            options={INTERVAL_OPTIONS}
          />
          <SelectField control={control} name="currency" label="Currency" options={CURRENCY_OPTIONS} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="priceMonthly" label="Monthly price" inputMode="decimal" />
          <TextField control={control} name="priceAnnual" label="Annual price" inputMode="decimal" />
        </div>
        <CheckboxGroupField
          control={control}
          name="features"
          label="Included features and modules"
          options={options}
        />
        <fieldset className="grid gap-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">Usage limits</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField control={control} name="maxUsers" label="Users" inputMode="numeric" />
            <TextField
              control={control}
              name="apiRequestsPerMinute"
              label="API requests per minute"
              inputMode="numeric"
            />
            <TextField control={control} name="smsCredits" label="SMS credits included" inputMode="numeric" />
            <TextField
              control={control}
              name="callMinutes"
              label="Call minutes included"
              inputMode="numeric"
            />
            <TextField control={control} name="aiTokens" label="AI tokens included" inputMode="numeric" />
          </div>
        </fieldset>
        <TextField
          control={control}
          name="trialDays"
          label="Trial length (days)"
          inputMode="numeric"
          description="Use 0 for a plan with no trial."
        />
        <SwitchField control={control} name="active" label="Plan is active and can be chosen" />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{plan ? 'Save changes' : 'Add plan'}</Button>
      </DialogFooter>
    </form>
  )
}
