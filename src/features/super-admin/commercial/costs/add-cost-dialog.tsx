'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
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
  COST_DATE_MAX,
  COST_DATE_MIN,
  COST_ENTRY_CATEGORIES,
  NO_TENANT,
  costSchema,
  costTenantOptions,
  emptyCostForm,
  formToCost,
  nextCostId,
  providerAfterCategory,
  type CostFormInput,
  type CostFormValues,
} from '@/features/super-admin/commercial/costs/cost-form'
import { costCategoryLabel } from '@/features/super-admin/commercial/costs/costs'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { COST_STATUSES, type CostRecord } from '@/mocks/commercial/types'
import { costAdded } from '@/redux/commercial/commercial-slice'
import { useAppDispatch } from '@/redux/hooks'

const CATEGORY_OPTIONS = COST_ENTRY_CATEGORIES.map((c) => ({ value: c, label: costCategoryLabel(c) }))
const STATUS_OPTIONS = COST_STATUSES.map((s) => ({ value: s, label: humanize(s) }))

/** Add a cost to one CRM. The cost only exists in this browser tab: no provider or accounting system is changed. */
export function AddCostDialog({
  crm,
  costs,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The costs the product has now, to give the new one an id of its own. */
  costs: readonly CostRecord[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add cost</DialogTitle>
          <DialogDescription>
            A cost of the {crmOption(crm).label} only, in US dollars. Sample data: it stays in this browser
            tab and changes no real provider or accounting system.
          </DialogDescription>
        </DialogHeader>
        {open && <AddCostForm crm={crm} costs={costs} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function AddCostForm({
  crm,
  costs,
  onDone,
}: {
  crm: CrmModule
  costs: readonly CostRecord[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setValue, getValues } = useForm<CostFormInput, unknown, CostFormValues>({
    resolver: zodResolver(costSchema),
    defaultValues: emptyCostForm,
  })
  const category = useWatch({ control, name: 'category' })
  useEffect(() => {
    setValue('provider', providerAfterCategory(category, getValues('provider')))
  }, [category, getValues, setValue])

  const tenantOptions = [
    { value: NO_TENANT, label: 'Not attributed to a customer' },
    ...costTenantOptions(crm),
  ]

  const onSubmit = (values: CostFormValues) => {
    const cost = formToCost(crm, values, nextCostId(crm, costs), new Date().toISOString())
    dispatch(costAdded(cost))
    notify.success(
      'Cost added',
      `${cost.description} (${formatMoney(cost.amount)}) was added in this session only.`,
    )
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Add cost">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={control} name="category" label="Category" options={CATEGORY_OPTIONS} />
          <TextField
            control={control}
            name="provider"
            label="Provider"
            autoComplete="off"
            placeholder="For example Amazon Web Services"
          />
        </div>
        <TextField
          control={control}
          name="description"
          label="Description"
          autoComplete="off"
          placeholder="For example EC2 instances for the API"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            control={control}
            name="amount"
            label="Amount (USD)"
            inputMode="decimal"
            placeholder="0.00"
          />
          <TextField
            control={control}
            name="incurredOn"
            label="Cost date"
            type="date"
            description={`From ${COST_DATE_MIN} to ${COST_DATE_MAX}. The whole amount falls on this day.`}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={control} name="status" label="Status" options={STATUS_OPTIONS} />
          <SelectField control={control} name="tenantId" label="Customer" options={tenantOptions} />
        </div>
        <TextareaField control={control} name="notes" label="Notes (optional)" rows={2} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Add cost</Button>
      </DialogFooter>
    </form>
  )
}
