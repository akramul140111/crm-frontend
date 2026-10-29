'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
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
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import type { MessageChannel } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import { conversationStarted, nextConversationId } from '@/redux/communication/communication-slice'
import { blockReasonFor } from '@/redux/communication/rules'

const schema = z
  .object({
    contactId: z.string().min(1, 'Choose a contact'),
    channel: z.enum(['SMS', 'EMAIL']),
    subject: z.string(),
    body: z.string().trim().min(1, 'Write a message'),
  })
  .superRefine((value, ctx) => {
    if (value.channel === 'EMAIL' && !value.subject.trim())
      ctx.addIssue({ code: 'custom', path: ['subject'], message: 'Add a subject' })
  })

type Values = z.input<typeof schema>

/**
 * Start a new text or email thread with a contact of this CRM. The message is checked against the contact's
 * consent first; one that is not allowed is recorded as blocked. Nothing is sent: there is no provider.
 */
export function ComposeDialog({
  crm,
  channels,
  open,
  onOpenChange,
  onStarted,
}: {
  crm: CrmModule
  channels: readonly MessageChannel[]
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the id of the new conversation, so the page can open it. */
  onStarted: (conversationId: string) => void
}) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { contactId: '', channel: channels[0], subject: '', body: '' },
  })
  const contactId = useWatch({ control: form.control, name: 'contactId' })
  const channel = useWatch({ control: form.control, name: 'channel' })
  const block = contactId ? blockReasonFor(data, contactId, channel, communicationNow()) : null

  const submit = (values: Values) => {
    const contact = data.contacts.find((c) => c.id === values.contactId)
    if (!contact) return
    const id = nextConversationId(crm, values.channel, data.conversations)
    dispatch(
      conversationStarted({
        crm,
        id,
        contactId: contact.id,
        channel: values.channel,
        subject: values.channel === 'EMAIL' ? values.subject : null,
        body: values.body,
        assigneeUserId: contact.ownerUserId,
        ...stamp(),
      }),
    )
    if (block)
      notify.error('Blocked, not sent', `${BLOCK_REASON_LABEL[block]}. The attempt was recorded as blocked.`)
    else
      notify.success(
        'Message recorded (simulated)',
        `Nothing was sent to ${contact.fullName}: no provider is connected.`,
      )
    form.reset({ contactId: '', channel: channels[0], subject: '', body: '' })
    onOpenChange(false)
    onStarted(id)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>
            Start a conversation with a contact of this CRM. It is checked against their consent and never
            sent.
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
            {channels.length > 1 && (
              <SelectField
                control={form.control}
                name="channel"
                label="Channel"
                options={channels.map((c) => ({ value: c, label: c === 'SMS' ? 'SMS' : 'Email' }))}
              />
            )}
            {channel === 'EMAIL' && <TextField control={form.control} name="subject" label="Subject" />}
            <TextareaField control={form.control} name="body" label="Message" rows={4} />
          </FieldGroup>
          {block && (
            <Alert>
              <AlertTitle>This message will be blocked</AlertTitle>
              <AlertDescription>
                {BLOCK_REASON_LABEL[block]}. It will be recorded as blocked, not sent.
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Send message</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
