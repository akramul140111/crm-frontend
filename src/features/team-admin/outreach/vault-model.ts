import { SOURCE_LABEL } from '@/features/super-admin/communication/consent/consent-model'
import {
  vaultChannelLabel,
  versionsOfTenant,
  type Disclosure,
} from '@/features/team-admin/outreach/disclosure-model'
import { referralPartners } from '@/mocks/modules/broker-referral-partners'
import type { ConsentSource } from '@/mocks/communication/types'
import {
  consentDisclosureVersions,
  consentRecords,
  consentRequests,
  dncEntries,
  dncReleaseRequests,
  dncScrubJobs,
  type ConsentRecord,
  type DncReleaseRequest,
  type DncScrubJob,
} from '@/mocks/modules/compliance'
import { contacts } from '@/mocks/modules/lead-management'

const nameOf = (contactId: string | null | undefined) =>
  contacts.find((c) => c.id === contactId)?.fullName ?? 'Unknown contact'

/**
 * The organization's Consent Vault for the contacts of one CRM: every consent event with the disclosure it agreed to, where
 * and when it was captured, how long it holds, and the proof (address, hash). Events are never changed: a withdrawal or an
 * expiry is a new row that supersedes the old one.
 */
export function vaultRows(
  tenantId: string,
  contactIds: ReadonlySet<string>,
  versions: readonly Disclosure[] = consentDisclosureVersions,
) {
  const versionOf = new Map(versions.map((v) => [v.id, v.version]))
  return consentRecords
    .filter((r) => r.tenantId === tenantId && contactIds.has(r.contactId))
    .map((r) => ({
      record: r,
      contactName: nameOf(r.contactId),
      version: versionOf.get(r.disclosureVersionId) ?? r.disclosureVersionId,
    }))
    .sort((a, b) => Date.parse(b.record.capturedAt) - Date.parse(a.record.capturedAt))
}
export type VaultRow = ReturnType<typeof vaultRows>[number]

/** The consent disclosures an organization can use: the platform's own and any it published itself. */
export const disclosureRows = (
  tenantId: string,
  versions: readonly Disclosure[] = consentDisclosureVersions,
) => versionsOfTenant(versions, tenantId)

/**
 * Requests to release a contact from a do-not-call list. A request for a federal or state entry is decided by the
 * platform's Super Admin, not by the organization, so the page only shows where each one stands.
 */
export function releaseRows(tenantId: string, contactIds: ReadonlySet<string>) {
  return dncReleaseRequests
    .filter((r) => r.tenantId === tenantId)
    .map((r) => {
      const entry = dncEntries.find((e) => e.id === r.dncEntryId)
      return { request: r, entry, contactName: nameOf(entry?.contactId) }
    })
    .filter((r) => !r.entry?.contactId || contactIds.has(r.entry.contactId))
    .sort((a, b) => Date.parse(b.request.requestedAt) - Date.parse(a.request.requestedAt))
}
export type ReleaseRow = ReturnType<typeof releaseRows>[number]

/** The bulk scrub jobs an organization ran against the federal, state and internal lists. A job covers the whole organization. */
export const scrubRows = (tenantId: string) =>
  dncScrubJobs
    .filter((j) => j.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))

export { vaultChannelLabel }

/** How a consent was collected, in words: a web form, the consent page, a lead provider's feed, an import, and so on. */
export const collectedThrough = (source: string) => SOURCE_LABEL[source as ConsentSource] ?? source

/**
 * Everything the vault keeps about one consent event, which is the proof of it: how it was collected, the request that asked
 * for it, the network address and browser it came from, the disclosure the contact saw, the record that came before it and
 * the one that replaced it, and the hash that seals the row. A field the sample has nothing for is null, never invented.
 */
export function consentProof(
  record: ConsentRecord,
  versions: readonly Disclosure[] = consentDisclosureVersions,
) {
  const contact = contacts.find((c) => c.id === record.contactId)
  const phoneBased = ['SMS', 'CALL', 'RECORDING', 'AI_VOICE'].includes(record.channel)
  return {
    contact,
    /** The address or number the consent is for, as the contact has it today. */
    reachedAt:
      record.channel === 'EMAIL' ? (contact?.email ?? null) : phoneBased ? (contact?.phone ?? null) : null,
    request: consentRequests.find((r) => r.id === record.consentRequestId) ?? null,
    version: versions.find((v) => v.id === record.disclosureVersionId) ?? null,
    previous: consentRecords.find((r) => r.id === record.supersedesConsentId) ?? null,
    next: consentRecords.find((r) => r.supersedesConsentId === record.id) ?? null,
    partner: record.grantedToPartnerId
      ? (referralPartners.find((p) => p.id === record.grantedToPartnerId)?.fullName ??
        record.grantedToPartnerId)
      : null,
  }
}
export type ConsentProof = ReturnType<typeof consentProof>

/** A release request with the do-not-call entry it is about and the scrub that found that entry. */
export function releaseDetails(request: DncReleaseRequest) {
  const entry = dncEntries.find((e) => e.id === request.dncEntryId) ?? null
  return {
    entry,
    contact: contacts.find((c) => c.id === entry?.contactId) ?? null,
    scrub: dncScrubJobs.find((j) => j.id === entry?.scrubJobId) ?? null,
  }
}

/** A bulk scrub with how long it took and the do-not-call entries it added for the organization. */
export function scrubDetails(job: DncScrubJob) {
  const minutes =
    job.completedAt === null
      ? null
      : Math.max(0, Math.round((Date.parse(job.completedAt) - Date.parse(job.startedAt)) / 60000))
  return {
    minutes,
    flaggedPct: job.totalRecords > 0 ? Math.round((job.flaggedCount / job.totalRecords) * 100) : null,
    entries: dncEntries
      .filter((e) => e.scrubJobId === job.id && e.tenantId === job.tenantId)
      .map((e) => ({ entry: e, contactName: nameOf(e.contactId) })),
  }
}
