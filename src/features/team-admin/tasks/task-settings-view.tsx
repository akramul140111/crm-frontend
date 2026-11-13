'use client'

import { PlusIcon, PowerIcon, SaveIcon } from 'lucide-react'
import { useState } from 'react'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { STATUS_LABEL } from '@/features/team-admin/tasks/task-model'
import { TASK_STATUSES } from '@/features/team-admin/tasks/task-types'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { useAppDispatch } from '@/redux/hooks'
import { statusLabelsSaved, taskTypeAdded, taskTypeToggled } from '@/redux/team-admin/tasks-slice'

/**
 * How the organization sets tasks up: the names it gives the statuses (`taskStatusLabels`), and its own task types beside
 * the standard ones. OVERDUE is worked out from the due time, so it can be renamed but never set by hand.
 */
export function TaskSettingsView({ scope }: { scope: TenantTasks }) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const canEdit = people.can('task:update')
  const [labels, setLabels] = useState<Record<string, string>>(scope.statusLabels)
  const [name, setName] = useState('')
  const dirty = TASK_STATUSES.some((s) => (labels[s] ?? '') !== (scope.statusLabels[s] ?? ''))
  const taken = scope.types.some((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase())

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Status names</CardTitle>
          <CardDescription>
            Call a status what your team calls it, such as “Waiting on Client”. Leave a box empty to use the
            standard name.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3"
            aria-label="Status names"
            onSubmit={(e) => {
              e.preventDefault()
              dispatch(statusLabelsSaved({ tenantId: people.tenantId, labels }))
              notify.success(
                'Status names saved',
                'They show on every task page of your organization in this session.',
              )
            }}
          >
            <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2">
              {TASK_STATUSES.map((status) => (
                <Field key={status}>
                  <FieldLabel htmlFor={`label-${status}`}>{STATUS_LABEL[status]}</FieldLabel>
                  <Input
                    id={`label-${status}`}
                    value={labels[status] ?? ''}
                    maxLength={30}
                    placeholder={STATUS_LABEL[status]}
                    onChange={(e) => setLabels((l) => ({ ...l, [status]: e.target.value }))}
                  />
                </Field>
              ))}
            </fieldset>
            {canEdit && (
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!dirty}
                  onClick={() => setLabels(scope.statusLabels)}
                >
                  Discard
                </Button>
                <Button type="submit" disabled={!dirty}>
                  <SaveIcon data-icon="inline-start" aria-hidden />
                  Save names
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Task types</CardTitle>
          <CardDescription>
            The standard types every organization has, and your own. You can switch your own off, and nothing
            that uses them is lost.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y rounded-xl border" aria-label="Task types">
            {scope.types.map((t) => {
              const own = t.tenantId === people.tenantId
              const used = scope.tasks.filter((x) => x.taskTypeId === t.id).length
              return (
                <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{t.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {used} {used === 1 ? 'task' : 'tasks'}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge variant="outline">{own ? 'Yours' : 'Standard'}</Badge>
                    <StatusBadge tone={t.isActive ? 'success' : 'neutral'}>
                      {t.isActive ? 'On' : 'Off'}
                    </StatusBadge>
                    {own && canEdit && (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`${t.isActive ? 'Switch off' : 'Switch on'} ${t.name}`}
                        onClick={() => dispatch(taskTypeToggled({ id: t.id, tenantId: people.tenantId }))}
                      >
                        <PowerIcon aria-hidden />
                      </Button>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
          {people.can('task:create') && (
            <form
              className="flex flex-wrap items-end gap-2"
              aria-label="New task type"
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim() || taken) return
                dispatch(taskTypeAdded({ tenantId: people.tenantId, name }))
                notify.success('Task type added', `${name.trim()} can now be chosen on a task.`)
                setName('')
              }}
            >
              <Field className="min-w-48 flex-1" data-invalid={taken || undefined}>
                <FieldLabel htmlFor="new-type">New task type</FieldLabel>
                <Input
                  id="new-type"
                  value={name}
                  maxLength={40}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={taken}
                />
                {taken && (
                  <p className="text-destructive text-xs">A task type with this name already exists.</p>
                )}
              </Field>
              <Button type="submit" disabled={!name.trim() || taken}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                Add type
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
