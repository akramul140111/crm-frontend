'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  periodStartFor,
  type GoalFields,
  type GoalPeriod,
  type GoalScope,
  type ProductionGoal,
} from '@/redux/team-admin/reports-slice'

export interface GoalOptions {
  teams: Array<{ id: string; name: string }>
  people: Array<{ id: string; name: string }>
  /** The goals that exist, to refuse a second one for the same scope and period. */
  goals: readonly ProductionGoal[]
  today: string
}

const SCOPE_LABEL: Record<GoalScope, string> = {
  COMPANY: 'The whole company',
  TEAM: 'A team',
  INDIVIDUAL: 'A person',
}

/** What is wrong with a goal, by field; empty when it can be saved. */
export function goalErrors(
  f: {
    scopeType: GoalScope
    teamId: string
    userId: string
    period: GoalPeriod
    start: string
    revenue: string
    units: string
  },
  goals: readonly ProductionGoal[],
  editing: string | null,
): Record<string, string> {
  const errors: Record<string, string> = {}
  if (f.scopeType === 'TEAM' && !f.teamId) errors.teamId = 'Choose a team.'
  if (f.scopeType === 'INDIVIDUAL' && !f.userId) errors.userId = 'Choose a person.'
  const revenue = Number(f.revenue)
  if (f.revenue.trim() === '' || !Number.isFinite(revenue) || revenue <= 0)
    errors.revenue = 'Enter a revenue goal above zero.'
  const units = Number(f.units)
  if (f.units.trim() === '' || !Number.isInteger(units) || units < 0)
    errors.units = 'Enter a whole number of units, zero or more.'
  if (!f.start) errors.start = f.period === 'YEARLY' ? 'Choose a year.' : 'Choose a month.'
  else {
    const periodStart = periodStartFor(f.period, f.period === 'YEARLY' ? `${f.start}-01-01` : `${f.start}-01`)
    const clash = goals.some(
      (g) =>
        g.id !== editing &&
        g.scopeType === f.scopeType &&
        g.period === f.period &&
        g.periodStart === periodStart &&
        (f.scopeType === 'COMPANY' ||
          (f.scopeType === 'TEAM' ? g.teamId === f.teamId : g.userId === f.userId)),
    )
    if (clash) errors.start = 'There is already a goal for this scope and period. Change that one instead.'
  }
  return errors
}

/** Makes a production goal or changes one: for the company, a team or a person, over a year or a month. */
export function GoalDialog({
  goal,
  open,
  options,
  onClose,
  onSave,
}: {
  goal: ProductionGoal | null
  open: boolean
  options: GoalOptions
  onClose: () => void
  onSave: (id: string | null, fields: GoalFields) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {open && (
          <GoalForm key={goal?.id ?? 'new'} goal={goal} options={options} onClose={onClose} onSave={onSave} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function GoalForm({
  goal,
  options,
  onClose,
  onSave,
}: {
  goal: ProductionGoal | null
  options: GoalOptions
  onClose: () => void
  onSave: (id: string | null, fields: GoalFields) => void
}) {
  const [scopeType, setScopeType] = useState<GoalScope>(goal?.scopeType ?? 'COMPANY')
  const [teamId, setTeamId] = useState(goal?.teamId ?? '')
  const [userId, setUserId] = useState(goal?.userId ?? '')
  const [period, setPeriod] = useState<GoalPeriod>(goal?.period ?? 'YEARLY')
  const [start, setStart] = useState(
    goal
      ? goal.period === 'YEARLY'
        ? goal.periodStart.slice(0, 4)
        : goal.periodStart.slice(0, 7)
      : options.today.slice(0, 4),
  )
  const [revenue, setRevenue] = useState(goal ? String(goal.revenueGoal) : '')
  const [units, setUnits] = useState(goal ? String(goal.unitsGoal) : '')
  const [tried, setTried] = useState(false)

  const errors = goalErrors(
    { scopeType, teamId, userId, period, start, revenue, units },
    options.goals,
    goal?.id ?? null,
  )
  const show = (k: string) => (tried ? errors[k] : undefined)

  const changePeriod = (next: GoalPeriod) => {
    setPeriod(next)
    setStart(next === 'YEARLY' ? options.today.slice(0, 4) : options.today.slice(0, 7))
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(errors).length > 0) return
    onSave(goal?.id ?? null, {
      scopeType,
      teamId: scopeType === 'TEAM' ? teamId : null,
      userId: scopeType === 'INDIVIDUAL' ? userId : null,
      period,
      periodStart: periodStartFor(period, period === 'YEARLY' ? `${start}-01-01` : `${start}-01`),
      revenueGoal: Number(revenue),
      unitsGoal: Number(units),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{goal ? 'Change production goal' : 'Set a production goal'}</DialogTitle>
        <DialogDescription>
          What the company, a team or a person is expected to earn and close over a year or a month.
        </DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel htmlFor="goal-scope">Goal for</FieldLabel>
        <NativeSelect
          id="goal-scope"
          className="w-full"
          value={scopeType}
          disabled={goal !== null}
          onChange={(e) => setScopeType(e.target.value as GoalScope)}
        >
          {(Object.keys(SCOPE_LABEL) as GoalScope[]).map((s) => (
            <NativeSelectOption key={s} value={s}>
              {SCOPE_LABEL[s]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {scopeType === 'TEAM' && (
        <Field data-invalid={show('teamId') ? true : undefined}>
          <FieldLabel htmlFor="goal-team">Team</FieldLabel>
          <NativeSelect
            id="goal-team"
            className="w-full"
            value={teamId}
            disabled={goal !== null}
            onChange={(e) => setTeamId(e.target.value)}
          >
            <NativeSelectOption value="">Choose a team</NativeSelectOption>
            {options.teams.map((t) => (
              <NativeSelectOption key={t.id} value={t.id}>
                {t.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {show('teamId') && <FieldError>{errors.teamId}</FieldError>}
        </Field>
      )}
      {scopeType === 'INDIVIDUAL' && (
        <Field data-invalid={show('userId') ? true : undefined}>
          <FieldLabel htmlFor="goal-person">Person</FieldLabel>
          <NativeSelect
            id="goal-person"
            className="w-full"
            value={userId}
            disabled={goal !== null}
            onChange={(e) => setUserId(e.target.value)}
          >
            <NativeSelectOption value="">Choose a person</NativeSelectOption>
            {options.people.map((p) => (
              <NativeSelectOption key={p.id} value={p.id}>
                {p.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {show('userId') && <FieldError>{errors.userId}</FieldError>}
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="goal-period">Over a</FieldLabel>
          <NativeSelect
            id="goal-period"
            className="w-full"
            value={period}
            disabled={goal !== null}
            onChange={(e) => changePeriod(e.target.value as GoalPeriod)}
          >
            <NativeSelectOption value="YEARLY">Year</NativeSelectOption>
            <NativeSelectOption value="MONTHLY">Month</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field data-invalid={show('start') ? true : undefined}>
          <FieldLabel htmlFor="goal-start">{period === 'YEARLY' ? 'Year' : 'Month'}</FieldLabel>
          {period === 'YEARLY' ? (
            <Input
              id="goal-start"
              inputMode="numeric"
              maxLength={4}
              value={start}
              disabled={goal !== null}
              aria-invalid={show('start') ? true : undefined}
              onChange={(e) => setStart(e.target.value.replace(/\D/g, ''))}
            />
          ) : (
            <Input
              id="goal-start"
              type="month"
              value={start}
              disabled={goal !== null}
              aria-invalid={show('start') ? true : undefined}
              onChange={(e) => setStart(e.target.value)}
            />
          )}
          {show('start') && <FieldError>{errors.start}</FieldError>}
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={show('revenue') ? true : undefined}>
          <FieldLabel htmlFor="goal-revenue">Revenue goal ($)</FieldLabel>
          <Input
            id="goal-revenue"
            inputMode="decimal"
            value={revenue}
            aria-invalid={show('revenue') ? true : undefined}
            onChange={(e) => setRevenue(e.target.value)}
          />
          {show('revenue') && <FieldError>{errors.revenue}</FieldError>}
        </Field>
        <Field data-invalid={show('units') ? true : undefined}>
          <FieldLabel htmlFor="goal-units">Units goal</FieldLabel>
          <Input
            id="goal-units"
            inputMode="numeric"
            value={units}
            aria-invalid={show('units') ? true : undefined}
            onChange={(e) => setUnits(e.target.value)}
          />
          {show('units') && <FieldError>{errors.units}</FieldError>}
        </Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{goal ? 'Save goal' : 'Set goal'}</Button>
      </DialogFooter>
    </form>
  )
}
