'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { CheckboxGroupField, SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
  RECORDABLE_SOURCES,
  recordConsentSchema,
  requestSchema,
  type RecordConsentInput,
  type RequestInput,
} from '@/features/super-admin/communication/consent/consent-model'
import { consentChannelOptions } from '@/features/super-admin/communication/shared/labels'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import type { ConsentChannel } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import { consentRecorded, consentRequestSent, dncAdded } from '@/redux/communication/communication-slice'
import { blockReasonFor } from '@/redux/communication/rules'

const YEAR_MS = 365 * 86_400_000
const plusYear = () => new Date(communicationNow() + YEAR_MS).toISOString().slice(0, 10)

/** Record a grant or a withdrawal of consent for one contact and one channel. It is added to the history, never edited in. */
export function RecordConsentDialog({
  crm,
  contactId,
  channel,
  status,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  contactId: string | null
  channel: ConsentChannel
  status: 'GRANTED' | 'REVOKED'
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { dispatch, stamp, contactName } = useCommunication(crm)
  const defaults = (): RecordConsentInput => ({
    channel,
    status,
    source: 'ADMIN',
    note: '',
    validUntil: status === 'GRANTED' ? plusYear() : '',
  })
  const form = useForm<RecordConsentInput>({
    resolver: zodResolver(recordConsentSchema),
    defaultValues: defaults(),
  })
  useEffect(() => {
    if (open) form.reset(defaults())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, channel, status, form])

  const submit = (values: RecordConsentInput) => {
    if (!contactId) return
    dispatch(
      consentRecorded({
        crm,
        input: {
          contactId,
          channel: values.channel,
          status: values.status,
          source: values.source,
          note: values.note,
          validUntil:
            values.status === 'GRANTED' && values.validUntil ? `${values.validUntil}T23:59:59.000Z` : null,
        },
        ...stamp(),
      }),
    )
    notify.success(
      values.status === 'GRANTED' ? 'Consent recorded' : 'Consent withdrawn',
      `${contactName(contactId)}: ${values.channel.toLowerCase()} consent added to the history in this session.`,
    )
    onOpenChange(false)
  }

  const granting = status === 'GRANTED'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{granting ? 'Record consent' : 'Withdraw consent'}</DialogTitle>
          <DialogDescription>
            {contactId ? contactName(contactId) : ''}. This adds a row to the history. It records what you
            enter and does not check that the consent is legally valid.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-4">
          <FieldGroup>
            <SelectField
              control={form.control}
              name="channel"
              label="Channel"
              options={consentChannelOptions}
            />
            <SelectField
              control={form.control}
              name="source"
              label="Where it came from"
              options={RECORDABLE_SOURCES}
            />
            {granting && (
              <TextField
                control={form.control}
                name="validUntil"
                label="Valid until (optional)"
                type="date"
              />
            )}
            <TextareaField
              control={form.control}
              name="note"
              label="Note"
              rows={3}
              description={
                granting
                  ? 'For example: Verbal consent on the call of Oct 12, noted in the file'
                  : 'For example: Asked by phone to stop messages'
              }
            />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={granting ? 'default' : 'destructive'}>
              {granting ? 'Record consent' : 'Withdraw consent'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Prepare an "ask permission" request. Nothing is sent: it appears as requested, and can be answered by hand to simulate the reply. */
export function RequestConsentDialog({
  crm,
  contactId,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  contactId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, dispatch, stamp, contactName } = useCommunication(crm)
  const form = useForm<RequestInput>({
    resolver: zodResolver(requestSchema),
    defaultValues: { channels: ['SMS'], sentVia: 'EMAIL' },
  })
  useEffect(() => {
    if (open) form.reset({ channels: ['SMS'], sentVia: 'EMAIL' })
  }, [open, form])

  const submit = (values: RequestInput) => {
    if (!contactId) return
    // The request itself travels by text or email, so a missing address or a do-not-contact entry still stops it.
    const block = blockReasonFor(data, contactId, values.sentVia, communicationNow())
    if (block && block !== 'NO_VALID_CONSENT') {
      form.setError('sentVia', { message: BLOCK_REASON_LABEL[block] })
      return
    }
    dispatch(
      consentRequestSent({
        crm,
        contactId,
        channels: values.channels,
        sentVia: values.sentVia,
        expiresAt: new Date(communicationNow() + 7 * 86_400_000).toISOString(),
        ...stamp(),
      }),
    )
    notify.success(
      'Request prepared (simulated)',
      `Nothing was sent to ${contactName(contactId)}. It expires in 7 days.`,
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ask permission</DialogTitle>
          <DialogDescription>
            {contactId ? contactName(contactId) : ''}. Choose what to ask for. Each channel is asked for on
            its own.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="flex flex-col gap-4">
          <FieldGroup>
            <CheckboxGroupField
              control={form.control}
              name="channels"
              label="Ask permission for"
              options={consentChannelOptions}
            />
            <SelectField
              control={form.control}
              name="sentVia"
              label="Send the request by"
              options={[
                { value: 'EMAIL', label: 'Email' },
                { value: 'SMS', label: 'Text message' },
              ]}
            />
          </FieldGroup>
          <Alert>
            <AlertDescription>
              Simulated: no request is sent. You can mark it as answered to see the result.
            </AlertDescription>
          </Alert>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Prepare request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Add a contact of this CRM to the internal do-not-contact list, which stops texts and calls to their number. */
export function AddDncDialog({
  crm,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const [contactId, setContactId] = useState('')
  const [error, setError] = useState('')
  const options = data.contacts
    .filter((c) => !data.dncEntries.some((d) => d.contactId === c.id && d.status === 'ACTIVE'))
    .map((c) => ({ value: c.id, label: `${c.fullName} (${c.phone})` }))

  const close = () => {
    setContactId('')
    setError('')
    onOpenChange(false)
  }
  const submit = () => {
    const target = data.contacts.find((c) => c.id === contactId)
    if (!target) {
      setError('Choose a contact.')
      return
    }
    dispatch(dncAdded({ crm, contactId: target.id, listType: 'INTERNAL', ...stamp() }))
    notify.success('Added to the internal list', `${target.fullName} can no longer be texted or called.`)
    close()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add to the internal do-not-contact list</DialogTitle>
          <DialogDescription>
            Texts and calls to this contact stop, whatever consent is on file.
          </DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Contact"
          value={contactId || 'NONE'}
          onValueChange={(v) => {
            setContactId(v === 'NONE' ? '' : v)
            setError('')
          }}
          options={[{ value: 'NONE', label: 'Choose a contact' }, ...options]}
        />
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit}>Add to list</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
