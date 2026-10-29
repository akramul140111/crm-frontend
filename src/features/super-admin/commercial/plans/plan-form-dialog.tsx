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
  planSchema,
  planToForm,
  type PlanFormInput,
  type PlanFormValues,
} from '@/features/super-admin/commercial/plans/plans'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { BILLING_INTERVALS, type Plan } from '@/mocks/commercial/types'
import { useAppDispatch } from '@/redux/hooks'
import { planAdded, planUpdated } from '@/redux/commercial/commercial-slice'

const INTERVAL_OPTIONS = BILLING_INTERVALS.map((i) => ({ value: i, label: humanize(i) }))
const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'US dollar (USD)' },
  { value: 'CAD', label: 'Canadian dollar (CAD)' },
]

/** Create or edit a plan of one CRM. The plan only exists in this browser tab: no billing system is changed. */
export function PlanFormDialog({
  crm,
  plan,
  plans,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The plan to edit, or null to create one. */
  plan: Plan | null
  plans: readonly Plan[]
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
  onDone,
}: {
  crm: CrmModule
  plan: Plan | null
  plans: readonly Plan[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError } = useForm<PlanFormInput, unknown, PlanFormValues>({
    resolver: zodResolver(planSchema),
    defaultValues: plan ? planToForm(plan) : emptyPlanForm,
  })
  // A plan keeps any feature it already has, even one the catalog no longer lists for the product.
  const options = [...new Set([...featureOptions(crm), ...(plan?.features ?? [])])].map((name) => ({
    value: name,
    label: name,
  }))

  const onSubmit = (values: PlanFormValues) => {
    if (planNameTaken(plans, crm, values.name, plan?.id)) {
      setError('name', { message: 'Another plan of this product already has this name' })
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
          resellerId: null,
          createdAt: at,
          updatedAt: at,
        }),
      )
      notify.success('Plan added', `${changes.name} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Plan name" autoComplete="off" />
        <TextareaField control={control} name="description" label="Description" rows={2} />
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
