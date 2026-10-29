'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { SelectField, SwitchField, TextField } from '@/components/admin/form-fields'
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
  ALL_PLANS,
  emptyRuleForm,
  ruleNameTaken,
  ruleSchema,
  ruleToForm,
  type RuleFormInput,
  type RuleFormValues,
} from '@/features/super-admin/commercial/billing-automation/automation'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { humanize, MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { nextRunAfter } from '@/mocks/commercial/schedule'
import { RULE_FREQUENCIES, RULE_TYPES, type BillingRule, type Plan } from '@/mocks/commercial/types'
import { useAppDispatch } from '@/redux/hooks'
import { billingRuleAdded, billingRuleUpdated } from '@/redux/commercial/commercial-slice'

const TYPE_OPTIONS = RULE_TYPES.map((t) => ({ value: t, label: humanize(t) }))
const FREQUENCY_OPTIONS = RULE_FREQUENCIES.map((f) => ({ value: f, label: humanize(f) }))

/** Create or edit a billing rule of one CRM. The rule only exists in this browser tab; it runs nothing. */
export function RuleFormDialog({
  crm,
  rule,
  plans,
  rules,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The rule to edit, or null to create one. */
  rule: BillingRule | null
  plans: readonly Plan[]
  rules: readonly BillingRule[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{rule ? 'Edit billing rule' : 'New billing rule'}</DialogTitle>
          <DialogDescription>
            A rule of the {crmOption(crm).label} only. Sample data: it stays in this browser tab and runs no
            real billing job.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <RuleForm
            key={rule?.id ?? 'new'}
            crm={crm}
            rule={rule}
            plans={plans}
            rules={rules}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RuleForm({
  crm,
  rule,
  plans,
  rules,
  onDone,
}: {
  crm: CrmModule
  rule: BillingRule | null
  plans: readonly Plan[]
  rules: readonly BillingRule[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { control, handleSubmit, setError } = useForm<RuleFormInput, unknown, RuleFormValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: rule ? ruleToForm(rule) : emptyRuleForm,
  })
  const frequency = useWatch({ control, name: 'frequency' })
  const planOptions = [
    { value: ALL_PLANS, label: 'Every plan' },
    ...plans.map((p) => ({ value: p.id, label: p.name })),
  ]

  const onSubmit = (values: RuleFormValues) => {
    if (ruleNameTaken(rules, values.name, rule?.id)) {
      setError('name', { message: 'Another rule already has this name' })
      return
    }
    const at = new Date().toISOString()
    const changes = {
      name: values.name.trim(),
      type: values.type,
      frequency: values.frequency,
      planId: values.planId === ALL_PLANS ? null : values.planId,
      trigger: values.trigger.trim(),
      runHourUtc: values.runHourUtc,
    }
    if (rule) {
      dispatch(billingRuleUpdated({ crm, id: rule.id, changes, at, now: MOCK_NOW }))
      notify.success('Rule updated', `${changes.name} was changed in this session only.`)
    } else {
      const status = values.active ? ('ACTIVE' as const) : ('PAUSED' as const)
      dispatch(
        billingRuleAdded({
          ...changes,
          id: `rule_${crm[0]}_${String(rules.length + 1).padStart(2, '0')}`,
          crm,
          status,
          nextRunAt: status === 'ACTIVE' ? nextRunAfter(changes, MOCK_NOW) : null,
          lastRunAt: null,
          lastStatus: null,
          createdAt: at,
          updatedAt: at,
        }),
      )
      notify.success('Rule added', `${changes.name} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Rule name" autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={control} name="type" label="Rule type" options={TYPE_OPTIONS} />
          <SelectField
            control={control}
            name="frequency"
            label="Billing frequency"
            options={FREQUENCY_OPTIONS}
          />
        </div>
        <SelectField control={control} name="planId" label="Applies to" options={planOptions} />
        <TextField control={control} name="trigger" label="Trigger or condition" autoComplete="off" />
        {frequency !== 'ON_EVENT' && (
          <TextField
            control={control}
            name="runHourUtc"
            label="Run hour (UTC)"
            inputMode="numeric"
            description="A whole hour from 0 to 23."
          />
        )}
        {!rule && <SwitchField control={control} name="active" label="Start active" />}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{rule ? 'Save changes' : 'Add rule'}</Button>
      </DialogFooter>
    </form>
  )
}
