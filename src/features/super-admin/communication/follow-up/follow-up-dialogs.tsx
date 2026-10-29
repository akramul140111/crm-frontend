'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { SelectField, TextField } from '@/components/admin/form-fields'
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
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  CHANNEL_OPTIONS,
  addFollowUpSchema,
  playbookSchema,
  type AddFollowUpInput,
  type PlaybookInput,
  type PlaybookValues,
} from '@/features/super-admin/communication/follow-up/follow-up-model'
import { templateChoices } from '@/features/super-admin/communication/shared/steps'
import { staffOfTenant } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import type { FollowUp, Playbook } from '@/mocks/communication/types'
import {
  followUpAdded,
  followUpChanged,
  playbookSaved,
  playbookStatusChanged,
} from '@/redux/communication/communication-slice'

export type FollowUpAction = 'complete' | 'skip' | 'reschedule'

const COPY: Record<FollowUpAction, { title: string; label: string; button: string }> = {
  complete: { title: 'Complete follow-up', label: 'Note (optional)', button: 'Mark completed' },
  skip: { title: 'Skip follow-up', label: 'Why is it skipped?', button: 'Skip follow-up' },
  reschedule: { title: 'Reschedule follow-up', label: 'New due date', button: 'Reschedule' },
}

/** Complete, skip or reschedule one follow-up. Skipping needs a reason; rescheduling needs a valid date. */
export function FollowUpActionDialog({
  crm,
  followUp,
  action,
  onClose,
}: {
  crm: CrmModule
  followUp: FollowUp | null
  action: FollowUpAction | null
  onClose: () => void
}) {
  const { dispatch, stamp, contactName } = useCommunication(crm)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const open = followUp !== null && action !== null

  const submit = () => {
    if (!followUp || !action) return
    if (action === 'skip' && !text.trim()) {
      setError('Say why it is skipped.')
      return
    }
    if (action === 'reschedule' && !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      setError('Enter the new due date.')
      return
    }
    const change =
      action === 'complete'
        ? ({ type: 'complete', note: text } as const)
        : action === 'skip'
          ? ({ type: 'skip', reason: text } as const)
          : ({ type: 'reschedule', dueOn: text } as const)
    dispatch(followUpChanged({ crm, id: followUp.id, change, ...stamp() }))
    notify.success(
      action === 'complete'
        ? 'Follow-up completed'
        : action === 'skip'
          ? 'Follow-up skipped'
          : 'Follow-up rescheduled',
      `${followUp.label} for ${contactName(followUp.contactId)} was changed in this session only. Nothing was sent.`,
    )
    setText('')
    setError('')
    onClose()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setText('')
          setError('')
          onClose()
        }
      }}
    >
      <DialogContent>
        {followUp && action && (
          <>
            <DialogHeader>
              <DialogTitle>{COPY[action].title}</DialogTitle>
              <DialogDescription>
                {followUp.label} for {contactName(followUp.contactId)}, due {followUp.dueOn}.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <label htmlFor="follow-up-action" className="text-sm font-medium">
                {COPY[action].label}
              </label>
              {action === 'reschedule' ? (
                <Input
                  id="follow-up-action"
                  type="date"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value)
                    setError('')
                  }}
                  aria-invalid={error ? true : undefined}
                />
              ) : (
                <Textarea
                  id="follow-up-action"
                  rows={3}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value)
                    setError('')
                  }}
                  aria-invalid={error ? true : undefined}
                />
              )}
              {error && (
                <p role="alert" className="text-destructive text-sm">
                  {error}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={submit}>{COPY[action].button}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Add a follow-up by hand for a contact of this CRM. */
export function AddFollowUpDialog({
  crm,
  playbook,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  playbook: Playbook
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const form = useForm<AddFollowUpInput>({
    resolver: zodResolver(addFollowUpSchema),
    defaultValues: {
      contactId: '',
      label: '',
      channel: 'EMAIL',
      templateId: '',
      dueOn: '',
      assigneeUserId: '',
    },
  })
  useEffect(() => {
    if (open)
      form.reset({
        contactId: '',
        label: '',
        channel: 'EMAIL',
        templateId: '',
        dueOn: '',
        assigneeUserId: '',
      })
  }, [open, form])
  const contactId = useWatch({ control: form.control, name: 'contactId' })
  const channel = useWatch({ control: form.control, name: 'channel' })
  const contact = data.contacts.find((c) => c.id === contactId)
  const staff = contact ? staffOfTenant(contact.tenantId, crm) : []

  const submit = (values: AddFollowUpInput) => {
    const target = data.contacts.find((c) => c.id === values.contactId)
    if (!target) return
    dispatch(
      followUpAdded({
        crm,
        followUp: {
          playbookId: playbook.id,
          contactId: target.id,
          recordLabel: target.record?.label ?? 'No linked record',
          closedOn: values.dueOn,
          stepKey: 'MANUAL',
          label: values.label.trim(),
          channel: values.channel,
          templateId: values.channel === 'CALL' ? null : values.templateId || null,
          dueOn: values.dueOn,
          status: 'SCHEDULED',
          assigneeUserId: values.assigneeUserId,
          note: '',
        },
        ...stamp(),
      }),
    )
    notify.success(
      'Follow-up added',
      `${values.label.trim()} for ${target.fullName} was added in this session only.`,
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add follow-up</DialogTitle>
          <DialogDescription>
            Schedule a one-off follow-up for a contact of this CRM. Nothing is sent.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-4">
          <FieldGroup>
            <SelectField
              control={form.control}
              name="contactId"
              label="Contact"
              placeholder="Choose a contact"
              options={data.contacts.map((c) => ({ value: c.id, label: `${c.fullName} (${c.role})` }))}
            />
            <TextField control={form.control} name="label" label="Follow-up" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField control={form.control} name="channel" label="Channel" options={CHANNEL_OPTIONS} />
              {channel !== 'CALL' && (
                <SelectField
                  control={form.control}
                  name="templateId"
                  label="Template (optional)"
                  placeholder="No template"
                  options={templateChoices(data.templates, channel as 'SMS' | 'EMAIL')}
                />
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={form.control} name="dueOn" label="Due date" type="date" />
              <SelectField
                control={form.control}
                name="assigneeUserId"
                label="Assigned to"
                placeholder={contact ? 'Choose a person' : 'Choose a contact first'}
                options={staff}
              />
            </div>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Add follow-up</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Edit a post-closing schedule: the timing, channel and template of each step, and whether it is running. */
export function PlaybookDialog({
  crm,
  playbook,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  playbook: Playbook | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, dispatch } = useCommunication(crm)
  const toForm = (p: Playbook): PlaybookInput => ({
    status: p.status,
    steps: p.steps.map((s) => ({
      id: s.id,
      key: s.key,
      label: s.label,
      offsetDays: s.offsetDays,
      channel: s.channel,
      templateId: s.templateId ?? '',
    })),
  })
  const form = useForm<PlaybookInput, unknown, PlaybookValues>({
    resolver: zodResolver(playbookSchema),
    defaultValues: { status: 'ACTIVE', steps: [] },
  })
  const array = useFieldArray({ control: form.control, name: 'steps' })
  useEffect(() => {
    if (open && playbook) form.reset(toForm(playbook))
  }, [open, playbook, form])
  const watched = useWatch({ control: form.control, name: 'steps' })

  const submit = (values: PlaybookValues) => {
    if (!playbook) return
    for (const [index, step] of values.steps.entries()) {
      if (step.channel !== 'CALL' && !step.templateId) {
        form.setError(`steps.${index}.templateId`, { message: 'Choose a template' })
        return
      }
    }
    dispatch(
      playbookSaved({
        crm,
        playbook: {
          ...playbook,
          status: values.status,
          steps: values.steps.map((s) => ({
            id: s.id,
            key: s.key,
            label: s.label.trim(),
            offsetDays: s.offsetDays,
            channel: s.channel,
            templateId: s.channel === 'CALL' ? null : s.templateId,
          })),
        },
      }),
    )
    if (values.status !== playbook.status)
      dispatch(playbookStatusChanged({ crm, id: playbook.id, status: values.status }))
    notify.success(
      'Schedule saved',
      'Follow-ups already scheduled keep their dates. Saved in this session only.',
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit schedule</DialogTitle>
          <DialogDescription>
            {playbook?.name}. Days are counted from the closing date. Follow-ups already scheduled keep their
            dates.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-4">
          <SelectField
            control={form.control}
            name="status"
            label="Schedule status"
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'PAUSED', label: 'Paused' },
            ]}
          />
          <ol className="grid gap-3" aria-label="Schedule steps">
            {array.fields.map((field, index) => {
              const channel = watched?.[index]?.channel ?? field.channel
              return (
                <li key={field.id} className="grid gap-3 rounded-lg border p-3">
                  <p className="text-sm font-medium">Step {index + 1}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField control={form.control} name={`steps.${index}.label`} label="Step name" />
                    <TextField
                      control={form.control}
                      name={`steps.${index}.offsetDays`}
                      label="Days after closing"
                      inputMode="numeric"
                    />
                    <SelectField
                      control={form.control}
                      name={`steps.${index}.channel`}
                      label="Channel"
                      options={CHANNEL_OPTIONS}
                    />
                    {channel !== 'CALL' ? (
                      <SelectField
                        control={form.control}
                        name={`steps.${index}.templateId`}
                        label="Template"
                        placeholder="Choose a template"
                        options={templateChoices(
                          data.templates,
                          channel as 'SMS' | 'EMAIL',
                          watched?.[index]?.templateId || undefined,
                        )}
                      />
                    ) : (
                      <p className="text-muted-foreground self-end pb-2 text-sm">
                        A call step creates a task.
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save schedule</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
