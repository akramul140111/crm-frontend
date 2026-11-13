'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { CheckboxGroupField, SelectField, TextField } from '@/components/admin/form-fields'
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
import { FieldDescription, FieldGroup } from '@/components/ui/field'
import { METHOD_HELP, METHOD_LABEL, nextId, nowIso } from '@/features/team-admin/leads-crm/leads-data'
import { ROUTING_METHODS, type RoutingMethod, type RoutingRule } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { ruleAdded, ruleUpdated, selectLeadsState } from '@/redux/team-admin/leads-slice'

const WHOLE_ORG = 'none'

const ruleSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80, 'Use 80 characters or fewer'),
  method: z.enum(ROUTING_METHODS),
  teamId: z.string(),
  memberUserIds: z.array(z.string()).min(1, 'Choose at least one person'),
  callWithinMinutes: z.string(),
  maxOpenLeadsPerUser: z.string(),
})
type RuleValues = z.infer<typeof ruleSchema>

const positiveInt = (value: string) => /^\d+$/.test(value.trim()) && Number(value) > 0

/** Adds a routing rule, or changes one. The method decides which extra setting it asks for. */
export function RuleFormDialog({
  open,
  onOpenChange,
  scope,
  rule,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: TenantLeads
  /** The rule being edited, or null to add one. */
  rule: RoutingRule | null
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{rule ? 'Edit routing rule' : 'Add a routing rule'}</DialogTitle>
          <DialogDescription>
            A rule decides who gets a new lead. Rules are tried in order. Sample data: changes stay in this
            browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <RuleForm key={rule?.id ?? 'new'} scope={scope} rule={rule} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RuleForm({
  scope,
  rule,
  onDone,
}: {
  scope: TenantLeads
  rule: RoutingRule | null
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectLeadsState)
  const { people } = scope
  const { control, handleSubmit, setError } = useForm<RuleValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: {
      name: rule?.name ?? '',
      method: rule?.method ?? 'ROUND_ROBIN',
      teamId: rule?.teamId ?? WHOLE_ORG,
      memberUserIds: rule?.memberUserIds ?? [],
      callWithinMinutes: String((rule?.conditions.callWithinMinutes as number | undefined) ?? 5),
      maxOpenLeadsPerUser: String((rule?.conditions.maxOpenLeadsPerUser as number | undefined) ?? 40),
    },
  })
  const method = useWatch({ control, name: 'method' }) as RoutingMethod
  const teams = people.teams.filter((t) => t.crm === people.crm && t.status === 'ACTIVE')

  const onSubmit = (v: RuleValues) => {
    const taken = scope.rules.some(
      (r) => r.id !== rule?.id && r.name.toLowerCase() === v.name.trim().toLowerCase(),
    )
    if (taken) return setError('name', { message: 'Another rule already has this name' })
    // The extra setting of the method, kept as the sample rules keep it.
    const conditions: Record<string, unknown> = { ...(rule?.conditions ?? {}) }
    if (v.method === 'SPEED_TO_LEAD') {
      if (!positiveInt(v.callWithinMinutes))
        return setError('callWithinMinutes', { message: 'Enter a whole number of minutes' })
      conditions.callWithinMinutes = Number(v.callWithinMinutes)
    } else delete conditions.callWithinMinutes
    if (v.method === 'OVERFLOW') {
      if (!positiveInt(v.maxOpenLeadsPerUser))
        return setError('maxOpenLeadsPerUser', { message: 'Enter a whole number of leads' })
      conditions.maxOpenLeadsPerUser = Number(v.maxOpenLeadsPerUser)
    } else delete conditions.maxOpenLeadsPerUser
    if (v.method === 'PARTNER_FIXED') conditions.referralPartnerPresent = true
    else delete conditions.referralPartnerPresent

    const teamId = v.teamId === WHOLE_ORG ? null : v.teamId
    if (rule) {
      dispatch(
        ruleUpdated({
          id: rule.id,
          changes: {
            name: v.name.trim(),
            method: v.method,
            teamId,
            memberUserIds: v.memberUserIds,
            conditions,
          },
        }),
      )
      notify.success('Rule updated', `${v.name.trim()} was updated in this session only.`)
    } else {
      const priority = scope.rules.reduce((max, r) => Math.max(max, r.priority), 0) + 1
      dispatch(
        ruleAdded({
          id: nextId('routing_rule', everyone.rules),
          tenantId: people.tenantId,
          name: v.name.trim(),
          method: v.method,
          teamId,
          memberUserIds: v.memberUserIds,
          priority,
          conditions,
          isActive: true,
          createdByUserId: people.actorId,
          createdAt: nowIso(),
        }),
      )
      notify.success('Rule added', `${v.name.trim()} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Rule name" autoComplete="off" />
        <SelectField
          control={control}
          name="method"
          label="Method"
          description={METHOD_HELP[method]}
          options={ROUTING_METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))}
        />
        <SelectField
          control={control}
          name="teamId"
          label="Applies to"
          options={[
            { value: WHOLE_ORG, label: 'Whole organization' },
            ...teams.map((t) => ({ value: t.id, label: t.name })),
          ]}
        />
        {method === 'SPEED_TO_LEAD' && (
          <TextField
            control={control}
            name="callWithinMinutes"
            label="Call within (minutes)"
            inputMode="numeric"
          />
        )}
        {method === 'OVERFLOW' && (
          <TextField
            control={control}
            name="maxOpenLeadsPerUser"
            label="Overflow above (open leads each)"
            inputMode="numeric"
          />
        )}
        {method === 'PARTNER_FIXED' && (
          <FieldDescription>This rule applies to leads that come from a referral partner.</FieldDescription>
        )}
        <CheckboxGroupField
          control={control}
          name="memberUserIds"
          label="Who gets leads"
          options={people.users
            .filter((u) => u.status === 'ACTIVE')
            .map((u) => ({ value: u.id, label: fullName(u) }))}
        />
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
