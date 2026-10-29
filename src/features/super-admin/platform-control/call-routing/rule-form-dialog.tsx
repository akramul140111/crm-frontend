'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useMemo } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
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
import { FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  destinationFromValue,
  destinationOptions,
  escalationOptions,
  tenantOptions,
} from '@/features/super-admin/platform-control/call-routing/destinations'
import {
  emptyRuleForm,
  NO_ESCALATION,
  PLATFORM_DEFAULT,
  priorityOwner,
  ruleSchema,
  ruleToForm,
  type RuleFormValues,
} from '@/features/super-admin/platform-control/call-routing/rule-form'
import {
  AFTER_HOURS_LABEL,
  CONDITION_FIELD_LABEL,
  STRATEGY_HELP,
  STRATEGY_LABEL,
  TIMEZONES,
  nextRuleId,
} from '@/features/super-admin/platform-control/call-routing/routing'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import {
  AFTER_HOURS_ACTIONS,
  ROUTING_CONDITION_FIELDS,
  ROUTING_STRATEGIES,
  WEEKDAYS,
  type RoutingRule,
} from '@/mocks/platform-control/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { ruleAdded, ruleUpdated } from '@/redux/platform-control/call-routing-slice'
import { selectPlatformTeams, selectPlatformUsers } from '@/redux/platform-control/directory-slice'

const FULL_DAY = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
  SUN: 'Sunday',
} as const

const STRATEGY_OPTIONS = ROUTING_STRATEGIES.map((value) => ({
  value,
  label: `${STRATEGY_LABEL[value]}: ${STRATEGY_HELP[value]}`,
}))
const FIELD_OPTIONS = ROUTING_CONDITION_FIELDS.map((value) => ({
  value,
  label: CONDITION_FIELD_LABEL[value],
}))
const OPERATOR_OPTIONS = [
  { value: 'IS', label: 'is' },
  { value: 'IS_NOT', label: 'is not' },
]
const DAY_OPTIONS = WEEKDAYS.map((value) => ({ value, label: FULL_DAY[value] }))
const AFTER_HOURS_OPTIONS = AFTER_HOURS_ACTIONS.map((value) => ({ value, label: AFTER_HOURS_LABEL[value] }))
const TIMEZONE_OPTIONS = TIMEZONES.map((value) => ({ value, label: value }))

/** Create a routing rule (no `rule`) or edit one. The rule belongs to the page's CRM and can't be moved. */
export function RuleFormDialog({
  crm,
  rule,
  rules,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  rule: RoutingRule | null
  /** The CRM's current rules, to keep priorities unique. */
  rules: readonly RoutingRule[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{rule ? 'Edit routing rule' : 'New routing rule'}</DialogTitle>
          <DialogDescription>
            {rule ? 'Changes apply to' : 'The rule is added to'} the {crmOption(crm).label} only. Sample data:
            no call is routed and nothing is saved to a server.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <RuleForm
            key={rule?.id ?? 'new'}
            crm={crm}
            rule={rule}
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
  rules,
  onDone,
}: {
  crm: CrmModule
  rule: RoutingRule | null
  rules: readonly RoutingRule[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const teams = useAppSelector(selectPlatformTeams)
  const users = useAppSelector(selectPlatformUsers)
  const destinations = useMemo(() => destinationOptions(crm, teams, users), [crm, teams, users])
  const escalations = useMemo(() => escalationOptions(crm, users), [crm, users])
  const tenants = useMemo(() => tenantOptions(crm), [crm])
  const nextPriority = rules.reduce((max, r) => Math.max(max, r.priority), 0) + 1

  const { control, handleSubmit, setError } = useForm<RuleFormValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: rule ? ruleToForm(rule) : emptyRuleForm(Math.min(nextPriority, 99)),
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'conditions' })

  const onSubmit = (values: RuleFormValues) => {
    const priority = Number(values.priority)
    const owner = priorityOwner(rules, priority, rule?.id)
    if (owner) {
      setError('priority', { message: `Priority ${priority} is already used by "${owner.name}"` })
      return
    }
    const destination = destinationFromValue(values.destination, destinations)
    if (!destination) {
      setError('destination', { message: 'Choose one of the destinations of this CRM' })
      return
    }
    const changes = {
      name: values.name,
      description: values.description,
      priority,
      tenantId: values.tenantId === PLATFORM_DEFAULT ? null : values.tenantId,
      conditions: values.conditions.map((c) => ({ ...c })),
      strategy: values.strategy,
      destination,
      businessHours: {
        days: [...values.days],
        start: values.start,
        end: values.end,
        timezone: values.timezone,
      },
      afterHoursAction: values.afterHoursAction,
      queueLimit: Number(values.queueLimit),
      maxWaitSeconds: Number(values.maxWaitSeconds),
      escalateAfterSeconds: Number(values.escalateAfterSeconds),
      escalateToUserId: values.escalateToUserId === NO_ESCALATION ? null : values.escalateToUserId,
      status: values.active ? ('ACTIVE' as const) : ('INACTIVE' as const),
    }
    const stamp = { updatedAt: new Date().toISOString(), updatedByUserId: actingUserId }
    if (rule) {
      dispatch(ruleUpdated({ crm, id: rule.id, changes, ...stamp }))
      notify.success('Rule updated', `${values.name} was changed in this session only.`)
    } else {
      dispatch(ruleAdded({ id: nextRuleId(crm, rules), crm, sourceRuleId: null, ...changes, ...stamp }))
      notify.success('Rule created', `${values.name} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <TextField control={control} name="name" label="Rule name" autoComplete="off" />
          <TextField
            control={control}
            name="priority"
            label="Priority"
            description="1 is tried first."
            inputMode="numeric"
            autoComplete="off"
          />
        </div>
        <TextareaField control={control} name="description" label="Description" rows={2} />
        <SelectField
          control={control}
          name="tenantId"
          label="Applies to"
          description="One tenant of this CRM, or every tenant that has no rule of its own."
          options={tenants}
        />

        <FieldSet>
          <FieldLegend variant="label">Conditions</FieldLegend>
          <p className="text-muted-foreground text-sm">
            A call must match every condition. With none, the rule matches any call.
          </p>
          {fields.map((field, index) => (
            <div key={field.id} className="grid items-start gap-2 sm:grid-cols-[1fr_7rem_1fr_auto]">
              <SelectField
                control={control}
                name={`conditions.${index}.field`}
                label="Condition"
                options={FIELD_OPTIONS}
              />
              <SelectField
                control={control}
                name={`conditions.${index}.operator`}
                label="Operator"
                options={OPERATOR_OPTIONS}
              />
              <TextField
                control={control}
                name={`conditions.${index}.value`}
                label="Value"
                autoComplete="off"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="sm:mt-6"
                onClick={() => remove(index)}
                aria-label={`Remove condition ${index + 1}`}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={fields.length >= 3}
              onClick={() => append({ field: 'CALLER_TYPE', operator: 'IS', value: '' })}
            >
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add condition
            </Button>
          </div>
        </FieldSet>

        <SelectField control={control} name="strategy" label="Routing strategy" options={STRATEGY_OPTIONS} />
        <SelectField
          control={control}
          name="destination"
          label="Destination"
          description="Only teams, people and the default queue of this CRM are offered."
          options={destinations}
        />

        <FieldSet>
          <FieldLegend variant="label">Business hours</FieldLegend>
          <CheckboxGroupField control={control} name="days" label="Days" options={DAY_OPTIONS} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField control={control} name="start" label="From" placeholder="08:00" autoComplete="off" />
            <TextField control={control} name="end" label="To" placeholder="18:00" autoComplete="off" />
            <SelectField control={control} name="timezone" label="Time zone" options={TIMEZONE_OPTIONS} />
          </div>
          <SelectField
            control={control}
            name="afterHoursAction"
            label="Outside these hours"
            options={AFTER_HOURS_OPTIONS}
          />
        </FieldSet>

        <FieldSet>
          <FieldLegend variant="label">Queue and escalation</FieldLegend>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              control={control}
              name="queueLimit"
              label="Callers that can wait"
              inputMode="numeric"
              autoComplete="off"
            />
            <TextField
              control={control}
              name="maxWaitSeconds"
              label="Longest wait (seconds)"
              inputMode="numeric"
              autoComplete="off"
            />
            <TextField
              control={control}
              name="escalateAfterSeconds"
              label="Escalate after (seconds)"
              inputMode="numeric"
              autoComplete="off"
            />
          </div>
          <SelectField control={control} name="escalateToUserId" label="Escalate to" options={escalations} />
        </FieldSet>

        <SwitchField
          control={control}
          name="active"
          label="Active"
          description="An inactive rule is skipped when a call is routed."
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{rule ? 'Save changes' : 'Create rule'}</Button>
      </DialogFooter>
    </form>
  )
}
