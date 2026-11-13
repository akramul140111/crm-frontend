'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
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
  dateOf,
  MODULE_LABEL,
  PRIORITY_LABEL,
  ruleFrom,
  nextRunAfter,
  WEEKDAYS,
} from '@/features/team-admin/tasks/task-model'
import {
  emptyTaskForm,
  taskSchema,
  taskToForm,
  type TaskInput,
  type TaskValues,
} from '@/features/team-admin/tasks/task-model'
import { MODULES, PRIORITIES, type TaskRecord } from '@/features/team-admin/tasks/task-types'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { fullName } from '@/features/team-admin/people/people-data'
import { useTenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { scheduleSaved, taskCreated, taskEdited, type TaskFields } from '@/redux/team-admin/tasks-slice'

const NONE = ''

/**
 * Makes a task, or changes one. A task needs a title, a type, a priority, a due time and, when it is about a lead, the lead.
 * It can be given to a person or left to the team, hidden from its assignee until a day (a scheduled task), or repeated
 * every week or month, which also makes the recurring schedule.
 */
export function TaskFormDialog({
  scope,
  task,
  open,
  onOpenChange,
}: {
  scope: TenantTasks
  /** The task to change, or null to make one. */
  task: TaskRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const leads = useTenantLeads()
  const { people } = scope
  const today = dateOf(scope.now)
  const form = useForm<TaskInput, unknown, TaskValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: task ? taskToForm(task) : emptyTaskForm(today, people.actorId),
  })

  useEffect(() => {
    if (open) form.reset(task ? taskToForm(task) : emptyTaskForm(today, people.actorId))
    // Starts afresh each time the dialog opens, for the task it is opened for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id])

  const activeTypes = scope.types.filter((t) => t.isActive || t.id === task?.taskTypeId)
  const assignees = people.users.filter((u) => u.status === 'ACTIVE' || u.id === task?.assignedUserId)

  const submit = (values: TaskValues) => {
    const assignedUserId = values.assignedUserId || null
    if (values.repeat !== 'NONE' && !assignedUserId) {
      form.setError('assignedUserId', { message: 'Choose who the repeating task goes to' })
      return
    }
    const lead = leads?.allLeads.find((l) => l.id === values.leadId)
    const fields: TaskFields = {
      title: values.title,
      description: values.description || null,
      taskTypeId: values.taskTypeId,
      priorityLabel: values.priorityLabel,
      dueDate: values.dueDate,
      dueTime: values.dueTime,
      assignedUserId,
      assignedTeamId: scope.teamOf(assignedUserId),
      relatedModule: values.relatedModule,
      relatedEntityType: lead ? 'LEAD' : null,
      relatedEntityId: lead ? lead.id : null,
      linkedFeaturePath: lead ? `/leads/${lead.id}` : null,
      visibleFrom: values.visibleOn ? `${values.visibleOn}T06:00:00Z` : null,
    }
    const stamp = { byUserId: people.actorId, at: communicationNowIso() }
    if (task) {
      dispatch(taskEdited({ id: task.id, fields, ...stamp }))
      notify.success('Task updated', `${values.title} was changed in this session only.`)
    } else {
      const origin =
        values.relatedModule === 'REALTOR' ||
        values.relatedModule === 'MARKETING' ||
        values.relatedModule === 'HR' ||
        values.relatedModule === 'ADMIN' ||
        values.relatedModule === 'MORTGAGE'
          ? values.relatedModule
          : people.crm === 'mortgage'
            ? 'MORTGAGE'
            : 'REALTOR'
      dispatch(taskCreated({ tenantId: people.tenantId, origin, fields, ...stamp }))
      if (values.repeat !== 'NONE' && assignedUserId) {
        const weekday = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][
          new Date(`${values.dueDate}T00:00:00Z`).getUTCDay()
        ]
        const rule =
          values.repeat === 'WEEKLY'
            ? ruleFrom('WEEKLY', weekday)
            : ruleFrom('MONTHLY', String(Number(values.dueDate.slice(8, 10))))
        dispatch(
          scheduleSaved({
            id: null,
            tenantId: people.tenantId,
            title: values.title,
            recurrenceRule: rule,
            assignedUserId,
            taskTypeId: values.taskTypeId,
            origin,
            nextRunDate: nextRunAfter(rule, values.dueDate),
            ...stamp,
          }),
        )
      }
      notify.success(
        'Task created',
        values.repeat === 'NONE'
          ? `${values.title} is on the list.`
          : `${values.title} is on the list and repeats.`,
      )
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{task ? 'Edit task' : 'New task'}</DialogTitle>
          <DialogDescription>
            {task
              ? 'Change what the task says, when it is due, how urgent it is or who has it. Every change is kept in its history.'
              : 'Give the task a title, a type, a priority and a due time. Sample data: it stays in this browser tab.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Task">
          <FieldGroup>
            <TextField control={form.control} name="title" label="Title" />
            <TextareaField control={form.control} name="description" label="Description" rows={3} />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="taskTypeId"
                label="Task type"
                options={activeTypes.map((t) => ({ value: t.id, label: t.name }))}
              />
              <SelectField
                control={form.control}
                name="priorityLabel"
                label="Priority"
                options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={form.control} name="dueDate" label="Due date" type="date" />
              <TextField
                control={form.control}
                name="dueTime"
                label="Due time (UTC)"
                description="24-hour time, such as 17:00"
              />
            </div>
            <SelectField
              control={form.control}
              name="assignedUserId"
              label="Assigned to"
              placeholder="Unassigned (the team)"
              options={[
                { value: NONE, label: 'Unassigned (the team)' },
                ...assignees.map((u) => ({ value: u.id, label: fullName(u) })),
              ]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="relatedModule"
                label="About"
                options={MODULES.map((m) => ({ value: m, label: MODULE_LABEL[m] }))}
              />
              <SelectField
                control={form.control}
                name="leadId"
                label="Linked lead"
                placeholder="No lead"
                options={[
                  { value: NONE, label: 'No lead' },
                  ...(leads?.allLeads ?? []).map((l) => ({ value: l.id, label: l.contactName })),
                ]}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="visibleOn"
                label="Show to the assignee from"
                type="date"
                description="A scheduled task stays hidden until then. Leave empty to show it now."
              />
              {!task && (
                <SelectField
                  control={form.control}
                  name="repeat"
                  label="Repeat"
                  options={[
                    { value: 'NONE', label: 'Does not repeat' },
                    { value: 'WEEKLY', label: 'Every week' },
                    { value: 'MONTHLY', label: 'Every month' },
                  ]}
                />
              )}
            </div>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{task ? 'Save task' : 'Create task'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export { WEEKDAYS }
