'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { SelectField, SwitchField, TextField, TextareaField } from '@/components/admin/form-fields'
import { FilterSelect } from '@/components/admin/filter-bar'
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
import { PLACEHOLDERS } from '@/features/super-admin/communication/shared/placeholders'
import { CATEGORY_LABEL, templateStatusOptions } from '@/features/super-admin/communication/shared/labels'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { TemplatePreview } from '@/features/super-admin/communication/templates/template-preview'
import {
  CATEGORIES,
  emptyTemplateForm,
  formToTemplate,
  templateNameTaken,
  templateSchema,
  templateToForm,
  type TemplateValues,
} from '@/features/super-admin/communication/templates/template-form'
import type { CrmModule } from '@/lib/crm-module'
import type { Template } from '@/mocks/communication/types'
import { isLive, nextRecordId, templateSaved, templateUsers } from '@/redux/communication/communication-slice'

/**
 * Create or edit a template or snippet of one CRM. Only the documented variables can be used, and the preview
 * fills them with sample values. A template that live sequences or campaigns send keeps its channel and stays active.
 */
export function TemplateFormDialog({
  crm,
  template,
  defaultChannel,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  /** The template to edit, or null to create one. */
  template: Template | null
  defaultChannel: 'SMS' | 'EMAIL'
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const form = useForm<TemplateValues>({
    resolver: zodResolver(templateSchema),
    defaultValues: template ? templateToForm(template) : emptyTemplateForm(defaultChannel),
  })

  useEffect(() => {
    if (open) form.reset(template ? templateToForm(template) : emptyTemplateForm(defaultChannel))
  }, [open, template, defaultChannel, form])

  const channel = useWatch({ control: form.control, name: 'channel' })
  const subject = useWatch({ control: form.control, name: 'subject' })
  const body = useWatch({ control: form.control, name: 'body' })
  const usedBy = template ? templateUsers(data, template.id) : []
  const live = template ? isLive(data, template.id) : false

  const insert = (name: string) => {
    const current = form.getValues('body')
    form.setValue('body', `${current}${current && !current.endsWith(' ') ? ' ' : ''}{{${name}}}`, {
      shouldValidate: true,
      shouldDirty: true,
    })
  }

  const submit = (values: TemplateValues) => {
    if (templateNameTaken(data.templates, values.name, values.channel, template?.id)) {
      form.setError('name', { message: 'A template with this name already exists for this channel' })
      return
    }
    if (live && values.status !== 'ACTIVE') {
      form.setError('status', {
        message: 'A live sequence or campaign sends this template, so it must stay active',
      })
      return
    }
    const id = template?.id ?? nextRecordId(crm, 'tpl', data.templates)
    dispatch(templateSaved({ crm, template: formToTemplate(values, { id, crm }, stamp()) }))
    notify.success(
      template ? 'Template saved' : 'Template created',
      `${values.name.trim()} was saved in this session only.`,
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{template ? 'Edit template' : 'New template'}</DialogTitle>
          <DialogDescription>
            Write a text or an email with variables such as {'{{firstName}}'}. Templates are kept per CRM.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-4">
          <FieldGroup>
            <TextField control={form.control} name="name" label="Name" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="channel"
                label="Channel"
                disabled={usedBy.length > 0}
                description={usedBy.length > 0 ? 'In use, so the channel cannot change' : undefined}
                options={[
                  { value: 'SMS', label: 'SMS' },
                  { value: 'EMAIL', label: 'Email' },
                ]}
              />
              <SelectField
                control={form.control}
                name="category"
                label="Category"
                options={CATEGORIES[crm].map((c) => ({ value: c, label: CATEGORY_LABEL[c] ?? c }))}
              />
            </div>
            {channel === 'EMAIL' && <TextField control={form.control} name="subject" label="Subject" />}
            <TextareaField
              control={form.control}
              name="body"
              label={channel === 'EMAIL' ? 'Email body' : 'Text message'}
              rows={channel === 'EMAIL' ? 8 : 4}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FilterSelect
                label="Insert a variable"
                value="NONE"
                onValueChange={(v) => v !== 'NONE' && insert(v)}
                options={[
                  { value: 'NONE', label: 'Insert a variable' },
                  ...PLACEHOLDERS.map((p) => ({ value: p.name, label: `{{${p.name}}} - ${p.description}` })),
                ]}
              />
              <p className="text-muted-foreground text-xs">{body.length} characters</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                control={form.control}
                name="status"
                label="Status"
                options={templateStatusOptions}
              />
              <div className="flex flex-col gap-4">
                <SwitchField
                  control={form.control}
                  name="isSnippet"
                  label="Snippet"
                  description="A short reusable piece, not a full message"
                />
                <SwitchField
                  control={form.control}
                  name="approvedForAiUse"
                  label="Approved for AI drafting"
                />
              </div>
            </div>
          </FieldGroup>
          <TemplatePreview channel={channel} subject={subject} body={body} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{template ? 'Save template' : 'Create template'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
