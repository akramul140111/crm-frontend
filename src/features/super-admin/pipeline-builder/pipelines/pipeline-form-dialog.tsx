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
import {
  CRM_PIPELINE_TYPES,
  statusOptions,
  typeOptions,
} from '@/features/super-admin/pipeline-builder/shared/labels'
import { crmTenantOptions, nextRecordId } from '@/features/super-admin/pipeline-builder/shared/records'
import { StageEditor } from '@/features/super-admin/pipeline-builder/shared/stage-editor'
import { formToStages } from '@/features/super-admin/pipeline-builder/shared/stage-form'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import type { Pipeline, PipelineTemplate } from '@/mocks/pipeline-builder/types'
import { useAppDispatch } from '@/redux/hooks'
import { pipelineAdded, pipelineUpdated } from '@/redux/pipeline-builder/pipeline-builder-slice'

/**
 * Create or edit a pipeline of one CRM. A new pipeline starts from one of the CRM's active templates, which
 * copies its stages into the form; the template and the customer cannot be changed afterwards. The pipeline
 * only exists in this browser tab: no tenant is changed.
 */
export function PipelineFormDialog({
  crm,
  pipeline,
  pipelines,
  templates,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The pipeline to edit, or null to create one. */
  pipeline: Pipeline | null
  pipelines: readonly Pipeline[]
  /** The templates of this CRM only. */
  templates: readonly PipelineTemplate[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{pipeline ? `Edit ${pipeline.name}` : 'New pipeline'}</DialogTitle>
          <DialogDescription>
            A pipeline of the {crmOption(crm).label} only, made from one of its templates. Sample data: it
            stays in this browser tab and changes no tenant.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <PipelineForm
            key={pipeline?.id ?? 'new'}
            crm={crm}
            pipeline={pipeline}
            pipelines={pipelines}
            templates={templates}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PipelineForm({
  crm,
  pipeline,
  pipelines,
  templates,
  onDone,
}: {
  crm: CrmModule
  pipeline: Pipeline | null
  pipelines: readonly Pipeline[]
  templates: readonly PipelineTemplate[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const { control, handleSubmit, setError, setValue } = useForm<
    PipelineFormInput,
    unknown,
    PipelineFormValues
  >({
    resolver: zodResolver(pipelineSchema),
    defaultValues: pipeline ? pipelineToForm(pipeline) : emptyPipelineForm(crm),
  })

  // The templates a pipeline can be made from: the active ones, and the one an existing pipeline already uses.
  const templateOptions = templates
    .filter((t) => t.status === 'ACTIVE' || t.id === pipeline?.templateId)
    .map((t) => ({ value: t.id, label: t.name }))

  // Choosing a template for a new pipeline copies its stages and its category into the form.
  const templateId = useWatch({ control, name: 'templateId' })
  const applied = useRef<string | null>(null)
  useEffect(() => {
    if (pipeline || !templateId || applied.current === templateId) return
    const template = templates.find((t) => t.id === templateId)
    if (!template) return
    applied.current = templateId
    setValue('stages', stagesFromTemplate(template))
    setValue('pipelineType', template.pipelineType)
  }, [pipeline, templateId, templates, setValue])

  const onSubmit = (values: PipelineFormValues) => {
    const template = templates.find((t) => t.id === values.templateId)
    if (!template) {
      setError('templateId', { message: `Choose a template of the ${crmOption(crm).label}` })
      return
    }
    if (!CRM_PIPELINE_TYPES[crm].includes(values.pipelineType)) {
      setError('pipelineType', { message: `This type is not one of the ${crmOption(crm).label}` })
      return
    }
    if (pipelineNameTaken(pipelines, values.tenantId, values.name, pipeline?.id)) {
      setError('name', { message: 'This customer already has a pipeline with this name' })
      return
    }
    const at = new Date().toISOString()
    if (pipeline) {
      dispatch(
        pipelineUpdated({
          crm,
          id: pipeline.id,
          changes: {
            name: values.name.trim(),
            description: values.description.trim(),
            pipelineType: values.pipelineType,
            status: values.status,
            stages: formToStages(values.stages, pipeline.id),
          },
          at,
        }),
      )
      notify.success('Pipeline updated', `${values.name.trim()} was changed in this session only.`)
    } else {
      const id = nextRecordId(
        'pipe',
        crm,
        pipelines.map((p) => p.id),
      )
      dispatch(
        pipelineAdded({
          id,
          crm,
          tenantId: values.tenantId,
          name: values.name.trim(),
          description: values.description.trim(),
          pipelineType: values.pipelineType,
          status: values.status,
          templateId: template.id,
          version: 1,
          isLocked: template.isLocked,
          stages: formToStages(values.stages, id),
          createdByUserId: actorUserId,
          createdAt: at,
          updatedAt: at,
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
            name="tenantId"
            label="Customer"
            options={crmTenantOptions(crm)}
            disabled={pipeline !== null}
            description={pipeline ? 'A pipeline stays with its customer.' : undefined}
          />
          <SelectField
            control={control}
            name="templateId"
            label="Template"
            options={templateOptions}
            disabled={pipeline !== null}
            description={
              pipeline
                ? 'The template the pipeline was made from.'
                : `Active templates of the ${crmOption(crm).label}. Choosing one copies its stages.`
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
