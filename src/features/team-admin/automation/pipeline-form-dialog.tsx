'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef } from 'react'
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
  describeChanges,
  removalProblem,
  removedStages,
  summarizeChanges,
} from '@/features/team-admin/automation/pipeline-model'
import type { TenantAutomation } from '@/features/team-admin/automation/use-tenant-automation'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  emptyPipelineForm,
  pipelineNameTaken,
  pipelineSchema,
  pipelineToForm,
  stagesFromTemplate,
  type PipelineFormInput,
  type PipelineFormValues,
} from '@/features/super-admin/pipeline-builder/pipelines/pipelines'
import { statusOptions, typeOptions } from '@/features/super-admin/pipeline-builder/shared/labels'
import { nextRecordId } from '@/features/super-admin/pipeline-builder/shared/records'
import { StageEditor } from '@/features/super-admin/pipeline-builder/shared/stage-editor'
import { formToStages } from '@/features/super-admin/pipeline-builder/shared/stage-form'
import type { Pipeline } from '@/mocks/pipeline-builder/types'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  pipelineAdded,
  pipelineUpdated,
  selectPipelines,
} from '@/redux/pipeline-builder/pipeline-builder-slice'
import { stageTasksPruned, versionLogged } from '@/redux/team-admin/automation-slice'

/**
 * Makes a pipeline for the organization, or changes one of its own. A new pipeline starts from a template, which copies its
 * stages into the form. A stage that still has leads or automations cannot be taken out. Every change goes into the
 * pipeline's history.
 */
export function PipelineFormDialog({
  scope,
  pipeline,
  templateId,
  open,
  onOpenChange,
}: {
  scope: TenantAutomation
  /** The pipeline to change, or null to make one. */
  pipeline: Pipeline | null
  /** The template a new pipeline starts from, when the person came from the templates view. */
  templateId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const crm = scope.tasks.people.crm
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{pipeline ? `Edit ${pipeline.name}` : 'New pipeline'}</DialogTitle>
          <DialogDescription>
            A pipeline of the {crmOption(crm).label} for {scope.tasks.people.tenantName}.{' '}
            {pipeline
              ? 'Every change is kept in its history. Sample data: it stays in this browser tab.'
              : 'Choose a template to copy its stages. Sample data: it stays in this browser tab.'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <PipelineForm
            key={pipeline?.id ?? `new-${templateId ?? ''}`}
            scope={scope}
            pipeline={pipeline}
            templateId={templateId}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PipelineForm({
  scope,
  pipeline,
  templateId: startTemplateId,
  onDone,
}: {
  scope: TenantAutomation
  pipeline: Pipeline | null
  templateId?: string
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.tasks
  const crm = people.crm
  const all = useAppSelector((s) => selectPipelines(s, crm))
  const { control, handleSubmit, setError, setValue } = useForm<
    PipelineFormInput,
    unknown,
    PipelineFormValues
  >({
    resolver: zodResolver(pipelineSchema),
    defaultValues: pipeline
      ? pipelineToForm(pipeline)
      : { ...emptyPipelineForm(crm), tenantId: people.tenantId, templateId: startTemplateId ?? '' },
  })

  const templateOptions = scope.templates
    .filter((t) => t.id === pipeline?.templateId || t.status === 'ACTIVE')
    .map((t) => ({ value: t.id, label: t.name }))

  // Choosing a template for a new pipeline copies its stages and its kind into the form.
  const templateId = useWatch({ control, name: 'templateId' })
  const applied = useRef<string | null>(null)
  useEffect(() => {
    if (pipeline || !templateId || applied.current === templateId) return
    const template = scope.templates.find((t) => t.id === templateId)
    if (!template) return
    applied.current = templateId
    setValue('stages', stagesFromTemplate(template))
    setValue('pipelineType', template.pipelineType)
  }, [pipeline, templateId, scope.templates, setValue])

  const onSubmit = (values: PipelineFormValues) => {
    const template = scope.allTemplates.find((t) => t.id === values.templateId)
    if (!template) {
      setError('templateId', { message: 'Choose a template' })
      return
    }
    if (pipelineNameTaken(all, people.tenantId, values.name, pipeline?.id)) {
      setError('name', { message: 'You already have a pipeline with this name' })
      return
    }
    const at = communicationNowIso()
    if (pipeline) {
      const stages = formToStages(values.stages, pipeline.id)
      const removed = removedStages(
        pipeline.stages,
        new Set(stages.map((s) => s.id)),
        pipeline.id,
        scope.leads.allLeads,
        scope.own,
      )
      const problem = removalProblem(removed)
      if (problem) {
        setError('stages', { message: problem })
        return
      }
      const next = {
        name: values.name.trim(),
        description: values.description.trim(),
        pipelineType: values.pipelineType,
        status: values.status,
        stages,
      }
      const changes = describeChanges(pipeline, next)
      dispatch(pipelineUpdated({ crm, id: pipeline.id, changes: next, at }))
      if (removed.length > 0)
        dispatch(stageTasksPruned({ pipelineId: pipeline.id, stageIds: removed.map((r) => r.stage.id) }))
      dispatch(
        versionLogged({
          tenantId: people.tenantId,
          pipelineId: pipeline.id,
          version: pipeline.version + 1,
          summary: summarizeChanges(changes),
          previousValues: Object.assign({}, ...changes.map((c) => c.previous)),
          byUserId: people.actorId,
          at,
        }),
      )
      notify.success('Pipeline updated', `${next.name} is now version ${pipeline.version + 1}.`)
    } else {
      const id = nextRecordId(
        'pipe',
        crm,
        all.map((p) => p.id),
      )
      dispatch(
        pipelineAdded({
          id,
          crm,
          tenantId: people.tenantId,
          name: values.name.trim(),
          description: values.description.trim(),
          pipelineType: values.pipelineType,
          status: values.status,
          templateId: template.id,
          version: 1,
          isLocked: template.isLocked,
          stages: formToStages(values.stages, id),
          createdByUserId: people.actorId,
          createdAt: at,
          updatedAt: at,
        }),
      )
      dispatch(
        versionLogged({
          tenantId: people.tenantId,
          pipelineId: id,
          version: 1,
          summary: `Created from “${template.name}”`,
          previousValues: {},
          byUserId: people.actorId,
          at,
        }),
      )
      notify.success('Pipeline added', `${values.name.trim()} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Pipeline">
      <FieldGroup>
        <TextField control={control} name="name" label="Pipeline name" autoComplete="off" />
        <TextareaField control={control} name="description" label="Description" rows={2} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name="templateId"
            label="Template"
            options={templateOptions}
            disabled={pipeline !== null}
            description={
              pipeline
                ? 'The template the pipeline was made from.'
                : 'Choosing a template copies its stages into the form.'
            }
          />
          <SelectField control={control} name="pipelineType" label="Type" options={typeOptions(crm)} />
          <SelectField control={control} name="status" label="Status" options={statusOptions} />
        </div>
        <StageEditor control={control} crm={crm} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{pipeline ? 'Save changes' : 'Add pipeline'}</Button>
      </DialogFooter>
    </form>
  )
}
