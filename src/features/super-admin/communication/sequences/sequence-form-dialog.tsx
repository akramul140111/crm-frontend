'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { SelectField, SwitchField, TextField, TextareaField } from '@/components/admin/form-fields'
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
  emptySequenceForm,
  formToSequence,
  sequenceNameTaken,
  sequenceSchema,
  sequenceToForm,
  type SequenceInput,
  type SequenceValues,
} from '@/features/super-admin/communication/sequences/sequence-form'
import { sequenceStatusOptions } from '@/features/super-admin/communication/shared/labels'
import { StepsEditor } from '@/features/super-admin/communication/shared/steps-editor'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import type { Sequence } from '@/mocks/communication/types'
import { activationProblem, nextRecordId, sequenceSaved } from '@/redux/communication/communication-slice'

/**
 * Create or edit a follow-up sequence of one CRM. A sequence only describes steps; this prototype runs none of
 * them. To be active, every template it uses has to be active.
 */
export function SequenceFormDialog({
  crm,
  sequence,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  sequence: Sequence | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const form = useForm<SequenceInput, unknown, SequenceValues>({
    resolver: zodResolver(sequenceSchema),
    defaultValues: sequence ? sequenceToForm(sequence) : emptySequenceForm(),
  })

  useEffect(() => {
    if (open) form.reset(sequence ? sequenceToForm(sequence) : emptySequenceForm())
  }, [open, sequence, form])

  const submit = (values: SequenceValues) => {
    if (sequenceNameTaken(data.sequences, values.name, sequence?.id)) {
      form.setError('name', { message: 'A sequence with this name already exists' })
      return
    }
    if (values.status === 'ACTIVE') {
      const problem = activationProblem(
        data,
        values.steps.map((s) => ({ channel: s.channel, templateId: s.templateId || null })),
      )
      if (problem) {
        form.setError('status', { message: problem })
        return
      }
    }
    const id = sequence?.id ?? nextRecordId(crm, 'seq', data.sequences)
    dispatch(
      sequenceSaved({
        crm,
        sequence: formToSequence(values, { id, crm, existing: sequence ?? undefined }, stamp()),
      }),
    )
    notify.success(
      sequence ? 'Sequence saved' : 'Sequence created',
      `${values.name.trim()} was saved in this session only. Nothing is sent.`,
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{sequence ? 'Edit sequence' : 'New sequence'}</DialogTitle>
          <DialogDescription>
            A series of texts, emails and call tasks for a lead. Steps are timed in hours after the lead is
            enrolled.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-4">
          <FieldGroup>
            <TextField control={form.control} name="name" label="Name" />
            <TextareaField control={form.control} name="description" label="Description" rows={2} />
            <SelectField
              control={form.control}
              name="status"
              label="Status"
              options={sequenceStatusOptions}
            />
            <SwitchField control={form.control} name="exitOnReply" label="Stop when the contact replies" />
            <SwitchField
              control={form.control}
              name="respectsCallWindow"
              label="Keep to the allowed calling hours"
              description="Call steps wait for the contact's local calling window"
            />
          </FieldGroup>
          <StepsEditor control={form.control} templates={data.templates} mode="sequence" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{sequence ? 'Save sequence' : 'Create sequence'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
