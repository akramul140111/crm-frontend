'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useFieldArray, useForm, useFormState, useWatch, type Control } from 'react-hook-form'
import { CheckboxGroupField, SelectField, SwitchField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
  ACTION_LABEL,
  DEADLINE_MILESTONES,
  MAX_ACTIONS,
  MILESTONES,
  NOTIFY_TARGETS,
  ROUTING_OPTIONS,
  SCOPED_TRIGGERS,
  SOURCE_CATEGORIES,
  TRIGGER_HELP,
  TRIGGER_LABEL,
  automationNameTaken,
  automationSchema,
  automationToForm,
  emptyActionForm,
  emptyAutomationForm,
  formToFields,
  labelOf,
  sendsMessages,
  type AutomationFormInput,
  type AutomationFormValues,
} from '@/features/team-admin/automation/automation-model'
import {
  ACTION_TYPES,
  TRIGGER_TYPES,
  type Automation,
  type AutomationAction,
} from '@/features/team-admin/automation/automation-types'
import type { TenantAutomation } from '@/features/team-admin/automation/use-tenant-automation'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { automationSaved } from '@/redux/team-admin/automation-slice'

const triggerOptions = TRIGGER_TYPES.map((t) => ({ value: t, label: TRIGGER_LABEL[t] }))
const actionOptions = ACTION_TYPES.map((t) => ({ value: t, label: ACTION_LABEL[t] }))
const humanOptions = (values: readonly string[]) => values.map((v) => ({ value: v, label: labelOf({}, v) }))

/**
 * Makes an automation, or changes one of the organization's own: what starts it, where it applies, the steps it takes in
 * order, and whether AI-written messages wait for a person. Saving a change starts a new version. Nothing runs: it is a
 * rule kept in this browser tab.
 */
export function AutomationFormDialog({
  scope,
  automation,
  open,
  onOpenChange,
}: {
  scope: TenantAutomation
  /** The automation to change, or null to make one. */
  automation: Automation | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{automation ? `Edit ${automation.name}` : 'New automation'}</DialogTitle>
          <DialogDescription>
            When something happens, do these steps in order. Sample data: nothing runs, and it stays in this
            browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <AutomationForm
            key={automation?.id ?? 'new'}
            scope={scope}
            automation={automation}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function AutomationForm({
  scope,
  automation,
  onDone,
}: {
  scope: TenantAutomation
  automation: Automation | null
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const form = useForm<AutomationFormInput, unknown, AutomationFormValues>({
    resolver: zodResolver(automationSchema),
    defaultValues: automation ? automationToForm(automation) : emptyAutomationForm(),
  })
  const { control, handleSubmit, setError, setValue } = form
  const array = useFieldArray({ control, name: 'actions' })
  const triggerType = useWatch({ control, name: 'triggerType' })
  const pipelineId = useWatch({ control, name: 'pipelineId' })
  const stageId = useWatch({ control, name: 'stageId' })
  const actions = useWatch({ control, name: 'actions' })
  const hitl = useWatch({ control, name: 'requiresHitlForAiContent' })
  const scoped = SCOPED_TRIGGERS.has(triggerType)
  const stages = useMemo(
    () => scope.pipelines.find((p) => p.id === pipelineId)?.stages ?? [],
    [scope.pipelines, pipelineId],
  )

  // A stage belongs to one pipeline: choosing another pipeline clears a stage that is not in it.
  useEffect(() => {
    if (stageId !== '' && !stages.some((s) => s.id === stageId)) setValue('stageId', '')
  }, [stageId, stages, setValue])

  // Choosing a kind of step that needs a setting starts it on the usual one.
  useEffect(() => {
    actions?.forEach((a, i) => {
      if (a.type === 'NOTIFY_USER' && a.target === '') setValue(`actions.${i}.target`, 'MANAGER')
      if (a.type === 'ASSIGN' && a.routing === '') setValue(`actions.${i}.routing`, 'SPEED_TO_LEAD')
    })
  }, [actions, setValue])

  const messages = sendsMessages((actions ?? []).map((a) => ({ type: a.type }) satisfies AutomationAction))

  const onSubmit = (values: AutomationFormValues) => {
    if (automationNameTaken(scope.automations, people.tenantId, values.name, automation?.id)) {
      setError('name', { message: 'You already have an automation with this name' })
      return
    }
    dispatch(
      automationSaved({
        id: automation?.id ?? null,
        tenantId: people.tenantId,
        fields: formToFields(values),
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      automation ? 'Automation updated' : 'Automation added',
      automation
        ? `${values.name.trim()} is now version ${automation.version + 1}.`
        : `${values.name.trim()} was added in this session only.`,
    )
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Automation">
      <FieldGroup>
        <TextField control={control} name="name" label="Automation name" autoComplete="off" />

        <fieldset className="grid gap-3 rounded-xl border p-4">
          <legend className="px-1 text-sm font-medium">When</legend>
          <SelectField
            control={control}
            name="triggerType"
            label="This happens"
            options={triggerOptions}
            description={TRIGGER_HELP[triggerType]}
          />
          {triggerType === 'NO_ACTIVITY' && (
            <TextField
              control={control}
              name="idleDays"
              label="Days without activity"
              inputMode="numeric"
              description={`Your organization escalates an untouched file after ${scope.sla.untouchedFileEscalationDays} days.`}
            />
          )}
          {triggerType === 'SLA_TIMER' && (
            <TextField
              control={control}
              name="overdueHours"
              label="Hours overdue"
              inputMode="numeric"
              description={`Your organization escalates an overdue task after ${scope.sla.overdueTaskEscalationHours} hours.`}
            />
          )}
          {triggerType === 'DEADLINE' && (
            <TextField
              control={control}
              name="daysBefore"
              label="Days before the deadline"
              inputMode="numeric"
            />
          )}
          {triggerType === 'MILESTONE' && (
            <SelectField
              control={control}
              name="milestone"
              label="Milestone"
              options={humanOptions(MILESTONES)}
            />
          )}
          {triggerType === 'LEAD_CREATED' && (
            <CheckboxGroupField
              control={control}
              name="sourceCategories"
              label="Only from these sources"
              description="Leave all unticked for every source."
              options={humanOptions(SOURCE_CATEGORIES)}
            />
          )}
          {scoped && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={control}
                name="pipelineId"
                label={triggerType === 'STAGE_CHANGE' ? 'Pipeline' : 'Pipeline (optional)'}
                placeholder="All pipelines"
                options={[
                  ...(triggerType === 'STAGE_CHANGE' ? [] : [{ value: '', label: 'All pipelines' }]),
                  ...scope.pipelines.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
              <SelectField
                control={control}
                name="stageId"
                label={triggerType === 'STAGE_CHANGE' ? 'Stage' : 'Stage (optional)'}
                placeholder="Any stage"
                disabled={pipelineId === ''}
                options={[
                  ...(triggerType === 'STAGE_CHANGE' ? [] : [{ value: '', label: 'Any stage' }]),
                  ...stages.map((s) => ({ value: s.id, label: s.name })),
                ]}
              />
            </div>
          )}
        </fieldset>

        <fieldset className="grid gap-3 rounded-xl border p-4">
          <legend className="px-1 text-sm font-medium">
            Then <span className="text-muted-foreground font-normal">({array.fields.length})</span>
          </legend>
          <ol className="grid gap-3" aria-label="Actions">
            {array.fields.map((field, index) => (
              <li key={field.id} className="bg-muted/40 grid gap-3 rounded-lg p-3" data-slot="action-row">
                <div className="flex flex-wrap items-end gap-2">
                  <span
                    aria-hidden
                    className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium"
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-48 flex-1">
                    <SelectField
                      control={control}
                      name={`actions.${index}.type`}
                      label={`Action ${index + 1}`}
                      options={actionOptions}
                    />
                  </div>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Move action ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => array.move(index, index - 1)}
                    >
                      <ArrowUpIcon aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Move action ${index + 1} down`}
                      disabled={index === array.fields.length - 1}
                      onClick={() => array.move(index, index + 1)}
                    >
                      <ArrowDownIcon aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Remove action ${index + 1}`}
                      disabled={array.fields.length <= 1}
                      onClick={() => array.remove(index)}
                    >
                      <Trash2Icon aria-hidden />
                    </Button>
                  </div>
                </div>
                <ActionFields control={control} index={index} scope={scope} type={actions?.[index]?.type} />
              </li>
            ))}
          </ol>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={array.fields.length >= MAX_ACTIONS}
              onClick={() => array.append(emptyActionForm())}
            >
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add action
            </Button>
            {array.fields.length >= MAX_ACTIONS && (
              <span className="text-muted-foreground ml-2 text-xs">The most actions is {MAX_ACTIONS}.</span>
            )}
          </div>
          <ActionsError control={control} />
        </fieldset>

        {messages && (
          <SwitchField
            control={control}
            name="requiresHitlForAiContent"
            label="Hold AI-written messages for approval"
            description="A person approves any message the AI writes before it goes out. Recommended."
          />
        )}
        {messages && !hitl && (
          <Alert>
            <AlertTitle>AI messages will go out without approval</AlertTitle>
            <AlertDescription>
              Switch the approval back on to keep a person in the loop for anything the AI writes.
            </AlertDescription>
          </Alert>
        )}
        <SwitchField
          control={control}
          name="isActive"
          label="Switched on"
          description="An automation that is off never runs."
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{automation ? 'Save changes' : 'Add automation'}</Button>
      </DialogFooter>
    </form>
  )
}

function ActionsError({ control }: { control: Control<AutomationFormInput> }) {
  const { errors } = useFormState({ control, name: 'actions' })
  const state = errors.actions
  const message = state?.message ?? state?.root?.message
  return message ? (
    <p role="alert" className="text-destructive text-sm">
      {message}
    </p>
  ) : null
}

/** The settings of one action: only the ones its type uses. */
function ActionFields({
  control,
  index,
  scope,
  type,
}: {
  control: Control<AutomationFormInput>
  index: number
  scope: TenantAutomation
  type: AutomationAction['type'] | undefined
}) {
  const field = (
    name:
      | 'target'
      | 'toRoleId'
      | 'taskTypeId'
      | 'dueInMinutes'
      | 'templateKey'
      | 'routing'
      | 'sequenceKey'
      | 'milestones',
  ) => `actions.${index}.${name}` as const
  switch (type) {
    case 'CREATE_TASK':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name={field('taskTypeId')}
            label={`Task type of action ${index + 1}`}
            options={scope.tasks.types.filter((t) => t.isActive).map((t) => ({ value: t.id, label: t.name }))}
          />
          <TextField
            control={control}
            name={field('dueInMinutes')}
            label={`Due in minutes of action ${index + 1}`}
            inputMode="numeric"
            description="Leave empty for the task type's usual time."
          />
        </div>
      )
    case 'NOTIFY_USER':
      return (
        <SelectField
          control={control}
          name={field('target')}
          label={`Who is told by action ${index + 1}`}
          options={NOTIFY_TARGETS.map((t) => ({ value: t.value, label: t.label }))}
        />
      )
    case 'ESCALATE':
      return (
        <SelectField
          control={control}
          name={field('toRoleId')}
          label={`Escalate to of action ${index + 1}`}
          placeholder="The manager"
          options={[
            { value: '', label: 'The manager' },
            ...scope.tasks.people.roles.map((r) => ({ value: r.id, label: r.name })),
          ]}
        />
      )
    case 'SEND_SMS':
    case 'SEND_EMAIL':
      return (
        <TextField
          control={control}
          name={field('templateKey')}
          label={`Template key of action ${index + 1}`}
          description="The key of a template in Outreach & Compliance, such as WELCOME."
          autoComplete="off"
        />
      )
    case 'ASSIGN':
      return (
        <SelectField
          control={control}
          name={field('routing')}
          label={`How action ${index + 1} assigns`}
          options={ROUTING_OPTIONS.map((r) => ({ value: r.value, label: r.label }))}
        />
      )
    case 'ENROLL_SEQUENCE':
      return (
        <TextField
          control={control}
          name={field('sequenceKey')}
          label={`Sequence key of action ${index + 1}`}
          description="The key of a follow-up sequence, such as PAST_CLIENT."
          autoComplete="off"
        />
      )
    case 'CREATE_DEADLINES':
      return (
        <CheckboxGroupField
          control={control}
          name={field('milestones')}
          label={`Deadlines of action ${index + 1}`}
          options={humanOptions(DEADLINE_MILESTONES)}
        />
      )
    default:
      return null
  }
}
