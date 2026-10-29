'use client'

import { zodResolver } from '@hookform/resolvers/zod'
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
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import {
  CRM_PIPELINE_TYPES,
  statusOptions,
  typeOptions,
} from '@/features/super-admin/pipeline-builder/shared/labels'
import { nextRecordId } from '@/features/super-admin/pipeline-builder/shared/records'
import { StageEditor } from '@/features/super-admin/pipeline-builder/shared/stage-editor'
import { formToStages } from '@/features/super-admin/pipeline-builder/shared/stage-form'
import {
  emptyTemplateForm,
  templateNameTaken,
  templateSchema,
  templateToForm,
  type TemplateFormInput,
  type TemplateFormValues,
} from '@/features/super-admin/pipeline-builder/templates/templates'
import type { CrmModule } from '@/lib/crm-module'
import type { PipelineTemplate } from '@/mocks/pipeline-builder/types'
import { useAppDispatch } from '@/redux/hooks'
import { templateAdded, templateUpdated } from '@/redux/pipeline-builder/pipeline-builder-slice'

/** Create or edit a template of one CRM. The template only exists in this browser tab: no tenant is changed. */
export function TemplateFormDialog({
  crm,
  template,
  templates,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The template to edit, or null to create one. */
  template: PipelineTemplate | null
  templates: readonly PipelineTemplate[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{template ? `Edit ${template.name}` : 'New template'}</DialogTitle>
          <DialogDescription>
            A pipeline template of the {crmOption(crm).label} only. Sample data: it stays in this browser tab
            and is not pushed to any tenant.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <TemplateForm
            key={template?.id ?? 'new'}
            crm={crm}
            template={template}
            templates={templates}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function TemplateForm({
  crm,
  template,
  templates,
  onDone,
}: {
  crm: CrmModule
  template: PipelineTemplate | null
  templates: readonly PipelineTemplate[]
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const { control, handleSubmit, setError } = useForm<TemplateFormInput, unknown, TemplateFormValues>({
    resolver: zodResolver(templateSchema),
    defaultValues: template ? templateToForm(template) : emptyTemplateForm(crm),
  })

  const onSubmit = (values: TemplateFormValues) => {
    if (!CRM_PIPELINE_TYPES[crm].includes(values.pipelineType)) {
      setError('pipelineType', { message: `This category is not one of the ${crmOption(crm).label}` })
      return
    }
    if (templateNameTaken(templates, values.name, template?.id)) {
      setError('name', { message: 'Another template of this product already has this name' })
      return
    }
    const at = new Date().toISOString()
    if (template) {
      dispatch(
        templateUpdated({
          crm,
          id: template.id,
          changes: {
            name: values.name.trim(),
            description: values.description.trim(),
            pipelineType: values.pipelineType,
            status: values.status,
            stages: formToStages(values.stages, template.id),
          },
          at,
        }),
      )
      notify.success('Template updated', `${values.name.trim()} was changed in this session only.`)
    } else {
      const id = nextRecordId(
        'tpl',
        crm,
        templates.map((t) => t.id),
      )
      dispatch(
        templateAdded({
          id,
          crm,
          scope: 'SYSTEM',
          resellerId: null,
          name: values.name.trim(),
          description: values.description.trim(),
          pipelineType: values.pipelineType,
          status: values.status,
          version: 1,
          isLocked: false,
          lockedByUserId: null,
          pushedToTenantIds: [],
          sourceTemplateId: null,
          stages: formToStages(values.stages, id),
          createdByUserId: actorUserId,
          createdAt: at,
          updatedAt: at,
        }),
      )
      notify.success('Template added', `${values.name.trim()} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Template">
      <FieldGroup>
        <TextField control={control} name="name" label="Template name" autoComplete="off" />
        <TextareaField control={control} name="description" label="Description" rows={2} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={control} name="pipelineType" label="Category" options={typeOptions(crm)} />
          <SelectField control={control} name="status" label="Status" options={statusOptions} />
        </div>
        <StageEditor control={control} crm={crm} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{template ? 'Save changes' : 'Add template'}</Button>
      </DialogFooter>
    </form>
  )
}
