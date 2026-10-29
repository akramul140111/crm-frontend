'use client'

import { StatusBadge } from '@/components/admin/status-badge'
import { DetailList } from '@/components/admin/detail-list'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { CONSENT_CHANNEL_LABEL, ConsentStateBadge } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { CONSENT_CHANNELS } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import { activeDnc, activeSuppression, consentState } from '@/redux/communication/rules'

/** A contact's details, consent for each channel and do-not-contact flags. It shows the contact of one CRM only. */
export function ContactPanel({ crm, contactId }: { crm: CrmModule; contactId: string }) {
  const { data, contactOf } = useCommunication(crm)
  const contact = contactOf(contactId)
  if (!contact) return <p className="text-muted-foreground text-sm">This contact is not in this CRM.</p>
  const now = communicationNow()
  const dnc = activeDnc(data.dncEntries, contact.id)
  const suppression = activeSuppression(data.suppressions, contact.id)
  return (
    <>
      <DetailList
        items={[
          { label: 'Phone', value: contact.phone },
          { label: 'Email', value: <span className="break-all">{contact.email}</span> },
          { label: 'Role', value: contact.role },
          { label: 'Tenant', value: tenantName(contact.tenantId) },
          { label: 'Owner', value: staffName(contact.ownerUserId) },
          { label: 'Time zone', value: contact.timezone },
          { label: 'Linked record', value: contact.record ? contact.record.label : 'None' },
          {
            label: 'Record ID',
            value: contact.record ? <span className="font-mono text-xs">{contact.record.id}</span> : 'None',
          },
        ]}
      />
      <DetailsSection title="Consent by channel">
        <p className="text-muted-foreground text-sm">
          Each channel is separate. Consent for one is never read as consent for another, and no record means
          no consent.
        </p>
        <ul className="flex flex-col gap-2">
          {CONSENT_CHANNELS.map((channel) => (
            <li key={channel} className="flex items-center justify-between gap-3 text-sm">
              <span>{CONSENT_CHANNEL_LABEL[channel]}</span>
              <ConsentStateBadge state={consentState(data, contact.id, channel, now)} />
            </li>
          ))}
        </ul>
        {(dnc || suppression) && (
          <div className="flex flex-wrap gap-2">
            {dnc && (
              <StatusBadge tone="danger">On the {dnc.listType.toLowerCase()} do-not-contact list</StatusBadge>
            )}
            {suppression && <StatusBadge tone="danger">Email suppressed</StatusBadge>}
          </div>
        )}
      </DetailsSection>
    </>
  )
}
