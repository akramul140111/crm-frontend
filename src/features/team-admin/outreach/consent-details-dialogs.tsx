'use client'

import { StatusBadge } from '@/components/admin/status-badge'
import { DetailList } from '@/components/admin/detail-list'
import { DetailsDialog } from '@/components/admin/details-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { SOURCE_LABEL } from '@/features/super-admin/communication/consent/consent-model'
import { ContactPanel } from '@/features/super-admin/communication/shared/contact-panel'
import { formatDate, formatDateTime } from '@/features/super-admin/communication/shared/format'
import { CONSENT_CHANNEL_LABEL, ConsentStateBadge } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import type { ConsentChannel, ConsentRequest } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import { consentState } from '@/redux/communication/rules'

const REQUEST_TONE = { SENT: 'info', COMPLETED: 'success', EXPIRED: 'neutral' } as const
const REQUEST_LABEL = { SENT: 'Requested', COMPLETED: 'Answered', EXPIRED: 'Expired' } as const

const CHANGE_WORDS = { GRANTED: 'granted', REVOKED: 'withdrawn', EXPIRED: 'expired' } as const

/** What was recorded for a contact on some channels, newest first. Says so when nothing ever was. */
function ConsentHistory({
  crm,
  contactId,
  channels,
}: {
  crm: CrmModule
  contactId: string
  channels: readonly ConsentChannel[]
}) {
  const { data } = useCommunication(crm)
  const events = data.consentEvents
    .filter((e) => e.contactId === contactId && channels.includes(e.channel))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return (
    <DetailsSection title="Consent history">
      <ol className="flex flex-col gap-2" aria-label="Consent history of this contact">
        {events.length === 0 && (
          <li className="text-muted-foreground text-sm">
            Nothing has been recorded for this contact on{' '}
            {channels.length === 1 ? 'this channel' : 'these channels'}. No record is not consent.
          </li>
        )}
        {events.map((e) => (
          <li key={e.id} className="rounded-lg border p-3 text-sm">
            <p className="font-medium">
              {CONSENT_CHANNEL_LABEL[e.channel]} {CHANGE_WORDS[e.status]}
            </p>
            <p className="text-muted-foreground">{e.note}</p>
            <p className="text-muted-foreground text-xs">
              {formatDateTime(e.at)} · {SOURCE_LABEL[e.source]}
              {e.byUserId ? ` · ${staffName(e.byUserId)}` : ''}
              {e.validUntil ? ` · valid until ${formatDate(e.validUntil)}` : ''}
            </p>
          </li>
        ))}
      </ol>
    </DetailsSection>
  )
}

/** The frame both dialogs share (and the vault's): the shared details window. */
export { DetailsDialog as DetailsFrame }

/** One contact's consent for a channel: who they are, where they stand on every channel, and what was recorded. */
export function ConsentContactDialog({
  crm,
  contactId,
  channel,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  contactId: string | null
  /** The channel the list was about; its history is the one shown. */
  channel: ConsentChannel
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { contactOf } = useCommunication(crm)
  const contact = contactId ? contactOf(contactId) : undefined
  if (!contact) return null
  return (
    <DetailsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact.fullName}
      description={`${contact.role} · consent for ${CONSENT_CHANNEL_LABEL[channel].toLowerCase()} and every other channel`}
    >
      <ContactPanel crm={crm} contactId={contact.id} />
      <ConsentHistory crm={crm} contactId={contact.id} channels={[channel]} />
    </DetailsDialog>
  )
}

/** One permission request: what was asked, of whom, how it stands now for each channel, and what was recorded. */
export function ConsentRequestDialog({
  crm,
  request,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  request: ConsentRequest | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, contactOf } = useCommunication(crm)
  if (!request) return null
  const contact = contactOf(request.contactId)
  const now = communicationNow()
  return (
    <DetailsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <>
          <span>Permission request{contact ? ` to ${contact.fullName}` : ''}</span>
          <StatusBadge tone={REQUEST_TONE[request.status]}>{REQUEST_LABEL[request.status]}</StatusBadge>
        </>
      }
      description={`Asked for ${request.channelsRequested
        .map((c) => CONSENT_CHANNEL_LABEL[c].toLowerCase())
        .join(', ')}`}
    >
      <DetailList
        items={[
          { label: 'Request ID', value: <span className="font-mono text-xs">{request.id}</span> },
          { label: 'Contact', value: contact?.fullName ?? 'Unknown contact' },
          { label: 'Sent by', value: request.sentVia === 'SMS' ? 'Text message' : 'Email' },
          { label: 'Prepared', value: formatDateTime(request.sentAt) },
          { label: 'Expires', value: formatDate(request.expiresAt) },
          {
            label: 'Answered',
            value: request.completedAt ? formatDateTime(request.completedAt) : 'Not answered',
          },
        ]}
      />
      <DetailsSection title="Where each channel stands now">
        <ul className="flex flex-col gap-2">
          {request.channelsRequested.map((channel) => (
            <li key={channel} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">
                {CONSENT_CHANNEL_LABEL[channel]}
                <Badge variant="secondary">Asked</Badge>
              </span>
              <ConsentStateBadge state={consentState(data, request.contactId, channel, now)} />
            </li>
          ))}
        </ul>
      </DetailsSection>
      {contact && <ContactPanel crm={crm} contactId={contact.id} />}
      {contact && <ConsentHistory crm={crm} contactId={contact.id} channels={request.channelsRequested} />}
      <Alert>
        <AlertDescription>
          Requests are prepared here and nothing is sent to the contact. Answering one is simulated.
        </AlertDescription>
      </Alert>
    </DetailsDialog>
  )
}
