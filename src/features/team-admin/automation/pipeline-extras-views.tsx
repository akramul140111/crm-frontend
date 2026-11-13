'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { EyeIcon, PencilIcon, PlusIcon, RocketIcon, Trash2Icon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FilterSelect } from '@/components/admin/filter-bar'
import { SelectField, SwitchField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ALL } from '@/components/admin/table-state'
import { FieldGroup } from '@/components/ui/field'
import { PIPELINE_TYPE_LABEL, SCOPE_LABEL } from '@/features/super-admin/pipeline-builder/shared/labels'
import { StageFlow } from '@/features/super-admin/pipeline-builder/shared/stage-flow'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { tasksOfStage } from '@/features/team-admin/automation/pipeline-model'
import type { StageTask } from '@/features/team-admin/automation/automation-types'
import type { TenantAutomation } from '@/features/team-admin/automation/use-tenant-automation'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import type { PipelineTemplate } from '@/mocks/pipeline-builder/types'
import { useAppDispatch } from '@/redux/hooks'
import { stageTaskDeleted, stageTaskSaved } from '@/redux/team-admin/automation-slice'

// --- Templates ----------------------------------------------------------------------------------------------------

/** The templates the organization can start a pipeline from: the platform's and the ones its partner pushed to it. */
export function TemplatesView({
  scope,
  onUse,
}: {
  scope: TenantAutomation
  onUse: (template: PipelineTemplate) => void
}) {
  const canCreate = scope.tasks.people.can('pipeline:create')
  const [preview, setPreview] = useState<PipelineTemplate | null>(null)
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Templates to start from</CardTitle>
          <CardDescription>
            The platform&apos;s default pipelines, and the ones your partner pushed to you. They are made and
            kept up to date by them, so you copy one into a pipeline of your own and change that.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MiniTable
            caption="Templates"
            rows={scope.templates}
            getKey={(t) => t.id}
            empty="No template is available."
            columns={[
              {
                header: 'Template',
                cell: (t) => (
                  <span className="flex flex-col">
                    <span className="font-medium">{t.name}</span>
                    <span className="text-muted-foreground text-xs">{t.description}</span>
                  </span>
                ),
              },
              { header: 'Type', cell: (t) => PIPELINE_TYPE_LABEL[t.pipelineType] },
              {
                header: 'From',
                cell: (t) => (
                  <Badge variant={t.scope === 'SYSTEM' ? 'outline' : 'secondary'}>
                    {t.scope === 'SYSTEM' ? SCOPE_LABEL.SYSTEM : 'Your partner'}
                    {t.isLocked ? ' · locked' : ''}
                  </Badge>
                ),
              },
              { header: 'Stages', cell: (t) => t.stages.length, className: 'tabular-nums' },
              {
                header: 'Yours',
                cell: (t) => scope.pipelines.filter((p) => p.templateId === t.id).length,
                className: 'tabular-nums',
              },
              {
                header: 'Action',
                cell: (t) => (
                  <span className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Preview ${t.name}`}
                      onClick={() => setPreview(t)}
                    >
                      <EyeIcon data-icon="inline-start" aria-hidden />
                      Stages
                    </Button>
                    {canCreate && (
                      <Button size="sm" aria-label={`Use ${t.name}`} onClick={() => onUse(t)}>
                        <RocketIcon data-icon="inline-start" aria-hidden />
                        Use
                      </Button>
                    )}
                  </span>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>
      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle>{preview.name}</DialogTitle>
                <DialogDescription>
                  Version {preview.version} · {preview.stages.length} stages
                </DialogDescription>
              </DialogHeader>
              <StageFlow stages={preview.stages} label={`Stages of ${preview.name}`} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

// --- Stage tasks --------------------------------------------------------------------------------------------------

const taskSchema = z.object({
  stageId: z.string().min(1, 'Choose the stage'),
  title: z.string().trim().min(1, 'Name the task').max(120, 'Use 120 characters or fewer'),
  taskTypeId: z.string().min(1, 'Choose a task type'),
  assigneeRoleId: z.string().min(1, 'Choose who does it'),
  dueOffsetHours: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Use whole hours')
    .refine((v) => Number(v) <= 720, 'Use 720 hours or fewer'),
  isMandatory: z.boolean(),
})
type TaskInput = z.input<typeof taskSchema>
type TaskValues = z.output<typeof taskSchema>

function StageTaskDialog({
  scope,
  pipelineId,
  task,
  open,
  onOpenChange,
}: {
  scope: TenantAutomation
  pipelineId: string
  task: StageTask | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const pipeline = scope.pipelines.find((p) => p.id === pipelineId)
  const form = useForm<TaskInput, unknown, TaskValues>({
    resolver: zodResolver(taskSchema),
    values: task
      ? {
          stageId: task.stageId,
          title: task.title,
          taskTypeId: task.taskTypeId,
          assigneeRoleId: task.assigneeRoleId,
          dueOffsetHours: String(task.dueOffsetHours),
          isMandatory: task.isMandatory,
        }
      : {
          stageId: '',
          title: '',
          taskTypeId: '',
          assigneeRoleId: '',
          dueOffsetHours: '24',
          isMandatory: false,
        },
  })
  const submit = (v: TaskValues) => {
    dispatch(
      stageTaskSaved({
        id: task?.id ?? null,
        tenantId: scope.tasks.people.tenantId,
        pipelineId,
        stageId: v.stageId,
        fields: {
          title: v.title,
          taskTypeId: v.taskTypeId,
          isMandatory: v.isMandatory,
          dueOffsetHours: Number(v.dueOffsetHours),
          assigneeRoleId: v.assigneeRoleId,
        },
      }),
    )
    notify.success(
      task ? 'Stage task updated' : 'Stage task added',
      `${v.title} was saved in this session only.`,
    )
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{task ? 'Edit stage task' : 'New stage task'}</DialogTitle>
          <DialogDescription>
            Every file that enters the stage of {pipeline?.name ?? 'the pipeline'} gets this task. A required
            task must be done before the file can leave the stage.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Stage task">
          <FieldGroup>
            <SelectField
              control={form.control}
              name="stageId"
              label="Stage"
              disabled={task !== null}
              options={(pipeline?.stages ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
            <TextField control={form.control} name="title" label="Task" autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="taskTypeId"
                label="Task type"
                options={scope.tasks.types
                  .filter((t) => t.isActive)
                  .map((t) => ({ value: t.id, label: t.name }))}
              />
              <SelectField
                control={form.control}
                name="assigneeRoleId"
                label="Done by"
                options={scope.tasks.people.roles.map((r) => ({ value: r.id, label: r.name }))}
              />
            </div>
            <TextField
              control={form.control}
              name="dueOffsetHours"
              label="Due after (hours)"
              description="Hours after the file enters the stage."
            />
            <SwitchField
              control={form.control}
              name="isMandatory"
              label="Required to leave the stage"
              description="A file cannot move on until this task is done."
            />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{task ? 'Save task' : 'Add task'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The tasks each stage of a pipeline gives its files: required ones and optional ones. */
export function StageTasksView({
  scope,
  pipelineId: fixedId,
}: {
  scope: TenantAutomation
  pipelineId?: string
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const canUpdate = people.can('pipeline:update')
  const [pickedId, setPipelineId] = useState(scope.pipelines[0]?.id ?? '')
  const pipelineId = fixedId ?? pickedId
  const [editing, setEditing] = useState<{ task: StageTask | null } | null>(null)
  const [toDelete, setToDelete] = useState<StageTask | null>(null)
  const pipeline =
    scope.pipelines.find((p) => p.id === pipelineId) ?? (fixedId ? undefined : scope.pipelines[0])
  const editable = canUpdate && pipeline !== undefined && !pipeline.isLocked
  const rows = useMemo(
    () =>
      pipeline
        ? pipeline.stages.flatMap((s) =>
            tasksOfStage(scope.stageTasks, pipeline.id, s.id).map((t) => ({ t, stage: s.name })),
          )
        : [],
    [pipeline, scope.stageTasks],
  )
  const actionsFor = (task: StageTask): RowAction[] => [
    { label: 'Edit', icon: PencilIcon, onSelect: () => setEditing({ task }) },
    {
      label: 'Delete',
      icon: Trash2Icon,
      destructive: true,
      separated: true,
      onSelect: () => setToDelete(task),
    },
  ]
  if (!pipeline) {
    return (
      <Card>
        <CardContent className="text-muted-foreground p-6 text-sm">
          There is no pipeline to give tasks to yet.
        </CardContent>
      </Card>
    )
  }
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Stage tasks</CardTitle>
          <CardDescription>
            The tasks a file gets when it enters a stage. Required tasks hold the file in the stage until they
            are done; optional ones are reminders.
            {pipeline.isLocked && ' This pipeline is locked by your partner, so its tasks are read only.'}
          </CardDescription>
          <div className="flex flex-wrap items-end gap-3 pt-2">
            {!fixedId && (
              <FilterSelect
                label="Pipeline"
                value={pipeline.id}
                onValueChange={setPipelineId}
                options={scope.pipelines.map((p) => ({ value: p.id, label: p.name }))}
              />
            )}
            {editable && (
              <Button onClick={() => setEditing({ task: null })}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                New stage task
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <MiniTable
            caption="Stage tasks"
            rows={rows}
            getKey={({ t }) => t.id}
            empty="This pipeline has no stage tasks."
            columns={[
              { header: 'Stage', cell: ({ stage }) => stage },
              { header: 'Task', cell: ({ t }) => <span className="font-medium">{t.title}</span> },
              { header: 'Type', cell: ({ t }) => scope.taskTypeName(t.taskTypeId) },
              {
                header: 'Required',
                cell: ({ t }) => (
                  <StatusBadge tone={t.isMandatory ? 'warning' : 'neutral'}>
                    {t.isMandatory ? 'Required' : 'Optional'}
                  </StatusBadge>
                ),
              },
              { header: 'Due after', cell: ({ t }) => `${t.dueOffsetHours} h`, className: 'tabular-nums' },
              { header: 'Done by', cell: ({ t }) => scope.roleName(t.assigneeRoleId) },
              ...(editable
                ? [
                    {
                      header: 'Action',
                      cell: ({ t }: { t: StageTask }) => (
                        <RowActionsMenu label={t.title} actions={actionsFor(t)} />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </CardContent>
      </Card>
      <StageTaskDialog
        key={editing?.task?.id ?? 'new'}
        scope={scope}
        pipelineId={pipeline.id}
        task={editing?.task ?? null}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this stage task?"
        description="New files entering the stage no longer get it. Tasks already made stay."
        confirmLabel="Delete task"
        destructive
        onConfirm={() =>
          toDelete && dispatch(stageTaskDeleted({ id: toDelete.id, tenantId: people.tenantId }))
        }
      />
    </>
  )
}

// --- History ------------------------------------------------------------------------------------------------------

/** Every change to the organization's pipelines, newest first: what changed, who changed it and what it was before. */
export function HistoryView({ scope }: { scope: TenantAutomation }) {
  const [pipelineId, setPipelineId] = useState(ALL)
  const rows = scope.versions
    .filter((v) => pipelineId === ALL || v.pipelineId === pipelineId)
    .sort((a, b) => Date.parse(b.changedAt) - Date.parse(a.changedAt))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Change history</CardTitle>
        <CardDescription>
          Every change to a pipeline, with who made it and when. Saving a pipeline starts a new version.
        </CardDescription>
        <div className="pt-2">
          <FilterSelect
            label="Pipeline"
            value={pipelineId}
            onValueChange={setPipelineId}
            allLabel="All pipelines"
            options={scope.pipelines.map((p) => ({ value: p.id, label: p.name }))}
          />
        </div>
      </CardHeader>
      <CardContent>
        <MiniTable
          caption="Pipeline history"
          rows={rows}
          getKey={(v) => v.id}
          empty="No change has been recorded."
          columns={[
            { header: 'Pipeline', cell: (v) => scope.pipelineName(v.pipelineId) },
            { header: 'Version', cell: (v) => `v${v.version}`, className: 'tabular-nums' },
            { header: 'What changed', cell: (v) => v.changeSummary },
            {
              header: 'Before',
              cell: (v) =>
                Object.keys(v.previousValues).length === 0 ? (
                  <span className="text-muted-foreground">Nothing</span>
                ) : (
                  <code className="text-xs break-words">{JSON.stringify(v.previousValues)}</code>
                ),
            },
            { header: 'By', cell: (v) => scope.nameOf(v.changedByUserId) },
            { header: 'When', cell: (v) => formatDate(v.changedAt) },
          ]}
        />
      </CardContent>
    </Card>
  )
}
