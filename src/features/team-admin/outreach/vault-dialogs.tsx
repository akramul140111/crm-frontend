'use client'

import { CopyIcon, PencilIcon } from 'lucide-react'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { DetailsFrame } from '@/features/team-admin/outreach/consent-details-dialogs'
import {
  ownsVersion,
  usageOf,
  vaultChannelLabel,
  type Disclosure,
} from '@/features/team-admin/outreach/disclosure-model'
import {
  collectedThrough,
  consentProof,
  releaseDetails,
  scrubDetails,
  type ReleaseRow,
  type VaultRow,
} from '@/features/team-admin/outreach/vault-model'
import { Status } from '@/features/team-admin/outreach/vault-status'
import type { DncScrubJob } from '@/mocks/modules/compliance'

interface DialogBase {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const when = (iso: string | null) => (iso ? formatDateTime(iso) : null)
const day = (iso: string | null) => (iso ? formatDate(iso) : null)

/**
 * One consent event with the proof the vault keeps: how it was collected (a web form, the consent page, a call, an email, a
 * lead provider's feed), the request that asked for it, the network address and browser it came from, the disclosure the
 * contact saw, the record before and after it, and the hash that seals the row. A field with nothing recorded says so.
 */
export function ConsentRecordDialog({
  row,
  versions,
  ...frame
}: DialogBase & { row: VaultRow | null; versions: readonly Disclosure[] }) {
  if (!row) return null
  const { record } = row
  const proof = consentProof(record, versions)
  const channel = vaultChannelLabel(record.channel)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(record.recordHash)
      notify.success('Hash copied', 'The record hash is on your clipboard.')
    } catch {
      notify.error('Could not copy', 'Select the hash and copy it by hand.')
    }
  }
  return (
    <DetailsFrame
      {...frame}
      title={
        <>
          <span>{channel} consent</span>
          <Status value={record.status} />
        </>
      }
      description={`${row.contactName} · captured ${formatDateTime(record.capturedAt)}`}
    >
      <DetailList
        items={[
          { label: 'Contact', value: row.contactName },
          { label: 'Lead', value: <span className="font-mono text-xs">{record.leadId}</span> },
          { label: 'Consent for', value: channel },
          { label: 'Status', value: humanize(record.status) },
          { label: 'Captured', value: formatDateTime(record.capturedAt) },
          { label: 'Valid until', value: day(record.validUntil) ?? 'No end date' },
          { label: 'Renewal due', value: day(record.renewalRequiredAt) ?? 'Not set' },
          {
            label: 'Recorded by',
            value: record.recordedByUserId ? staffName(record.recordedByUserId) : 'The contact or system',
          },
        ]}
      />

      <DetailsSection title="Proof of consent">
        <DetailList
          items={[
            { label: 'Collected through', value: collectedThrough(record.source) },
            { label: 'Source reference', value: record.sourceReference ?? 'None' },
            {
              label: 'Address or number it is for',
              value: proof.reachedAt ? <span className="break-all">{proof.reachedAt}</span> : 'Not recorded',
            },
            { label: 'Network address (IP)', value: record.ipAddress ?? 'Not recorded' },
            {
              label: 'Browser or device',
              value: record.userAgent ? (
                <span className="break-words">{record.userAgent}</span>
              ) : (
                'Not recorded'
              ),
            },
            { label: 'Shared with partner', value: proof.partner ?? 'No' },
          ]}
        />
        {proof.request ? (
          <div className="rounded-lg border p-3 text-sm" aria-label="The request that asked for this consent">
            <p className="font-medium">Asked by a permission request</p>
            <p className="text-muted-foreground">
              Sent by {proof.request.sentVia === 'SMS' ? 'text message' : 'email'} on{' '}
              {formatDateTime(proof.request.sentAt)}
              {proof.request.completedAt
                ? `, answered ${formatDateTime(proof.request.completedAt)}`
                : ', not answered'}
              . It asked for {proof.request.channelsRequested.map(vaultChannelLabel).join(', ').toLowerCase()}
              .
            </p>
            <p className="text-muted-foreground font-mono text-xs">{proof.request.id}</p>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            This consent was not given through a permission request.
          </p>
        )}
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-xs">Record hash</p>
          <p className="font-mono text-xs break-all" data-slot="record-hash">
            {record.recordHash}
          </p>
          <Button variant="outline" size="sm" className="w-fit" onClick={copy}>
            <CopyIcon data-icon="inline-start" aria-hidden />
            Copy hash
          </Button>
        </div>
      </DetailsSection>

      <DetailsSection title="Disclosure the contact saw">
        {proof.version ? (
          <>
            <p className="text-sm font-medium">
              {proof.version.version}{' '}
              <span className="text-muted-foreground font-normal">
                · {proof.version.tenantId === null ? 'Platform' : 'Your organization'}
              </span>
            </p>
            <p className="text-muted-foreground text-sm">{proof.version.summary}</p>
          </>
        ) : (
          <p className="text-muted-foreground text-sm">This disclosure version is not on the list.</p>
        )}
      </DetailsSection>

      <DetailsSection title="Earlier and later records">
        <ul className="flex flex-col gap-2 text-sm">
          <li>
            {proof.previous ? (
              <>
                Replaces an earlier record: <Status value={proof.previous.status} />{' '}
                <span className="text-muted-foreground">
                  captured {formatDateTime(proof.previous.capturedAt)}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Does not replace an earlier record.</span>
            )}
          </li>
          <li>
            {proof.next ? (
              <>
                Replaced by a later record: <Status value={proof.next.status} />{' '}
                <span className="text-muted-foreground">
                  captured {formatDateTime(proof.next.capturedAt)}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Nothing has replaced it.</span>
            )}
          </li>
        </ul>
      </DetailsSection>
      <Alert>
        <AlertDescription>
          The vault is never edited. A withdrawal or an expiry is a new row that replaces this one.
        </AlertDescription>
      </Alert>
    </DetailsFrame>
  )
}

/** One disclosure version in full, with where it was used and, for the organization’s own, a way to edit it. */
export function DisclosureDialog({
  version,
  tenantId,
  canEdit,
  onEdit,
  ...frame
}: DialogBase & {
  version: Disclosure | null
  tenantId: string
  /** Whether the person may change versions at all. */
  canEdit: boolean
  onEdit: (version: Disclosure) => void
}) {
  if (!version) return null
  const mine = usageOf(version.id, tenantId)
  const everyone = usageOf(version.id)
  const owned = ownsVersion(version, tenantId)
  return (
    <DetailsFrame
      {...frame}
      title={
        <>
          <span>Disclosure {version.version}</span>
          <Status value={version.status} />
        </>
      }
      description={
        owned ? 'A version of your organization' : 'A platform version, shared by every organization'
      }
    >
      <DetailList
        items={[
          { label: 'Version', value: version.version },
          { label: 'Status', value: humanize(version.status) },
          { label: 'Owner', value: version.tenantId === null ? 'Platform' : 'Your organization' },
          { label: 'Published by', value: staffName(version.publishedByUserId) },
          { label: 'Channels', value: version.channels.map(vaultChannelLabel).join(', ') },
          { label: 'Consent holds for', value: `${version.validityMonths} months` },
          { label: 'Effective from', value: formatDate(version.effectiveFrom) },
          { label: 'Effective to', value: day(version.effectiveTo) ?? 'No end date' },
          { label: 'Version ID', value: <span className="font-mono text-xs">{version.id}</span> },
        ]}
      />
      <DetailsSection title="What the contact agrees to">
        <p className="text-sm whitespace-pre-line">{version.summary}</p>
      </DetailsSection>
      <DetailsSection title="Where it is used">
        <p className="text-sm">
          <span className="font-semibold tabular-nums">{mine.total}</span> consent{' '}
          {mine.total === 1 ? 'record' : 'records'} of your organization agreed to this version:{' '}
          {mine.granted} granted, {mine.revoked} withdrawn, {mine.expired} expired.
        </p>
        {version.tenantId === null && (
          <p className="text-muted-foreground text-xs">
            {everyone.total} in all, across every organization that uses the platform version.
          </p>
        )}
        {everyone.total > 0 && owned && (
          <p className="text-muted-foreground text-xs">
            Because consent records point at it, its name, text, channels and validity cannot change. Add a
            new version to change the text.
          </p>
        )}
      </DetailsSection>
      {!owned && (
        <Alert>
          <AlertDescription>
            This version belongs to the platform, so it cannot be changed here. Add a version of your own to
            use different text.
          </AlertDescription>
        </Alert>
      )}
      {owned && canEdit && (
        <div>
          <Button variant="outline" onClick={() => onEdit(version)}>
            <PencilIcon data-icon="inline-start" aria-hidden />
            Edit version
          </Button>
        </div>
      )}
    </DetailsFrame>
  )
}

/** One request to release a contact from a do-not-call list: every field, the entry it is about and the scrub that found it. */
export function ReleaseRequestDialog({ row, ...frame }: DialogBase & { row: ReleaseRow | null }) {
  if (!row) return null
  const { request } = row
  const { entry, scrub } = releaseDetails(request)
  const external = entry ? entry.listType !== 'INTERNAL' : false
  return (
    <DetailsFrame
      {...frame}
      title={
        <>
          <span>Release request for {row.contactName}</span>
          <Status value={request.status} />
        </>
      }
      description={
        entry ? `${humanize(entry.listType)} do-not-call list · ${entry.phone}` : 'The entry was removed'
      }
    >
      <DetailList
        items={[
          { label: 'Request ID', value: <span className="font-mono text-xs">{request.id}</span> },
          { label: 'Contact', value: row.contactName },
          { label: 'Reason for the request', value: request.reason },
          { label: 'Asked by', value: staffName(request.requestedByUserId) },
          { label: 'Asked', value: formatDateTime(request.requestedAt) },
          { label: 'Status', value: humanize(request.status) },
          {
            label: 'Decided by',
            value: request.reviewedByUserId ? staffName(request.reviewedByUserId) : 'Not decided yet',
          },
          { label: 'Decided', value: when(request.reviewedAt) ?? 'Not yet' },
          { label: 'Decision', value: request.decisionNote ?? 'Waiting for a decision' },
        ]}
      />
      <DetailsSection title="The do-not-call entry">
        {entry ? (
          <DetailList
            items={[
              { label: 'Entry ID', value: <span className="font-mono text-xs">{entry.id}</span> },
              { label: 'List', value: humanize(entry.listType) },
              { label: 'Number', value: entry.phone },
              { label: 'Entry status', value: <Status value={entry.status} /> },
              { label: 'How it was added', value: humanize(entry.source) },
              { label: 'Added', value: formatDateTime(entry.addedAt) },
              { label: 'Released', value: when(entry.releasedAt) ?? 'Not released' },
              {
                label: 'Found by scrub',
                value: scrub ? `${scrub.id} · ${formatDate(scrub.startedAt)}` : 'Not from a scrub',
              },
            ]}
          />
        ) : (
          <p className="text-muted-foreground text-sm">
            The entry this request was about is no longer on the list.
          </p>
        )}
      </DetailsSection>
      {external && (
        <Alert>
          <AlertDescription>
            A federal or state listing is kept by its owner. The platform decides a release request for it;
            nobody in your organization can release it.
          </AlertDescription>
        </Alert>
      )}
    </DetailsFrame>
  )
}

/** One bulk scrub in full: what it checked, how much it found, how long it took, and the do-not-call entries it added. */
export function ScrubJobDialog({ job, ...frame }: DialogBase & { job: DncScrubJob | null }) {
  if (!job) return null
  const { minutes, flaggedPct, entries } = scrubDetails(job)
  return (
    <DetailsFrame
      {...frame}
      title={
        <>
          <span>Bulk scrub</span>
          <Status value={job.status} />
        </>
      }
      description={`Started ${formatDateTime(job.startedAt)}`}
    >
      <DetailList
        items={[
          { label: 'Job ID', value: <span className="font-mono text-xs">{job.id}</span> },
          { label: 'Run by', value: staffName(job.requestedByUserId) },
          { label: 'Lists checked', value: job.listsChecked.map(humanize).join(', ') },
          { label: 'Records checked', value: job.totalRecords },
          {
            label: 'Flagged',
            value:
              flaggedPct === null ? job.flaggedCount : `${job.flaggedCount} (${flaggedPct}% of the records)`,
          },
          { label: 'Status', value: humanize(job.status) },
          { label: 'Started', value: formatDateTime(job.startedAt) },
          { label: 'Finished', value: when(job.completedAt) ?? 'Not finished' },
          {
            label: 'Took',
            value: minutes === null ? 'Not finished' : `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`,
          },
        ]}
      />
      {job.errorMessage && (
        <Alert variant="destructive">
          <AlertDescription>{job.errorMessage}</AlertDescription>
        </Alert>
      )}
      <DetailsSection title="Do-not-call entries this scrub added">
        {entries.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No entry on your do-not-call lists came from this scrub. The sample keeps no other list of the
            records it flagged.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Entries added by this scrub">
            {entries.map(({ entry, contactName }) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{contactName}</span>
                  <span className="text-muted-foreground text-xs">
                    {humanize(entry.listType)} list · {entry.phone} · added {formatDate(entry.addedAt)}
                  </span>
                </span>
                <Status value={entry.status} />
              </li>
            ))}
          </ul>
        )}
      </DetailsSection>
    </DetailsFrame>
  )
}
