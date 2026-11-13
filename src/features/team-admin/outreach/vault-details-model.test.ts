import { describe, expect, it } from 'vitest'
import {
  collectedThrough,
  consentProof,
  releaseDetails,
  scrubDetails,
} from '@/features/team-admin/outreach/vault-model'
import {
  consentRecords,
  dncReleaseRequests,
  dncScrubJobs,
  type ConsentRecord,
} from '@/mocks/modules/compliance'

const record = (id: string) => consentRecords.find((r) => r.id === id)!

describe('how a consent was collected', () => {
  it('says it in words', () => {
    expect(collectedThrough('WEB_FORM')).toBe('Web form')
    expect(collectedThrough('CONSENT_PAGE')).toBe('Consent page')
    expect(collectedThrough('API_LEAD_PROVIDER')).toBe('Lead provider')
    expect(collectedThrough('SMS_KEYWORD')).toBe('Text keyword')
    expect(collectedThrough('SYSTEM_EXPIRY')).toBe('System expiry')
    expect(collectedThrough('UNKNOWN_SOURCE')).toBe('UNKNOWN_SOURCE')
  })
})

describe('the proof of a consent', () => {
  it('has the contact, the address it is for and the disclosure for an email collected by a web form', () => {
    const proof = consentProof(record('consent_006'))
    expect(proof.contact?.fullName).toBe('Kevin Alvarez')
    expect(proof.reachedAt).toBe(proof.contact?.email)
    expect(proof.version?.version).toBe('v2026.1')
    expect(proof.request).toBeNull()
    expect(proof.previous).toBeNull()
    expect(proof.next).toBeNull()
    expect(proof.partner).toBeNull()
  })

  it('has the number, and the request that asked, for a phone call', () => {
    const proof = consentProof(record('consent_003'))
    expect(proof.reachedAt).toBe(proof.contact?.phone)
    expect(proof.request).toMatchObject({ id: 'consent_request_001', sentVia: 'EMAIL', status: 'COMPLETED' })
  })

  it('uses the number for an AI call and a text, and no address for document sharing', () => {
    expect(consentProof(record('consent_159')).reachedAt).toBe(
      consentProof(record('consent_159')).contact?.phone,
    )
    expect(consentProof(record('consent_042')).reachedAt).toBe(
      consentProof(record('consent_042')).contact?.phone,
    )
    expect(consentProof(record('consent_171')).reachedAt).toBeNull()
  })

  it('links a withdrawal to the record it replaces, and that record to the one that replaced it', () => {
    const later = consentProof(record('consent_162'))
    expect(later.previous?.id).toBe('consent_046')
    expect(later.next).toBeNull()
    const earlier = consentProof(record('consent_046'))
    expect(earlier.next?.id).toBe('consent_162')
    expect(earlier.previous).toBeNull()
  })

  it('names the partner a consent was shared with', () => {
    const proof = consentProof(record('consent_171'))
    expect(proof.partner).toBeTruthy()
    expect(proof.partner).not.toBe('partner_001')
  })

  it('invents nothing for a record without proof fields', () => {
    const bare = {
      ...record('consent_042'),
      consentRequestId: null,
      supersedesConsentId: null,
      disclosureVersionId: 'gone',
      contactId: 'none',
    }
    const proof = consentProof(bare as unknown as ConsentRecord)
    expect(proof).toMatchObject({
      contact: undefined,
      reachedAt: null,
      request: null,
      version: null,
      previous: null,
      next: null,
    })
  })

  it('works for every record in the sample', () => {
    for (const r of consentRecords) {
      const proof = consentProof(r)
      expect(proof.version, r.id).not.toBeNull()
      expect(r.recordHash, r.id).toMatch(/^[0-9a-f]{64}$/)
    }
  })
})

describe('a release request', () => {
  it('has the entry it is about, and the scrub that found it', () => {
    const pending = dncReleaseRequests.find((r) => r.id === 'dnc_release_002')!
    const details = releaseDetails(pending)
    expect(details.entry).toMatchObject({ id: 'dnc_entry_001', listType: 'FEDERAL' })
    expect(details.scrub?.id).toBe('dnc_scrub_002')
    expect(details.contact?.id).toBe('contact_042')
  })

  it('has no scrub for an entry that was not found by one', () => {
    const rejected = dncReleaseRequests.find((r) => r.id === 'dnc_release_001')!
    expect(releaseDetails(rejected)).toMatchObject({ scrub: null })
    expect(releaseDetails({ ...rejected, dncEntryId: 'gone' })).toEqual({
      entry: null,
      contact: null,
      scrub: null,
    })
  })
})

describe('a bulk scrub', () => {
  const job = (id: string) => dncScrubJobs.find((j) => j.id === id)!

  it('says how long it took and what share it flagged', () => {
    expect(scrubDetails(job('dnc_scrub_001'))).toMatchObject({ minutes: 12, flaggedPct: 1, entries: [] })
  })

  it('lists the entries it added for its own organization only', () => {
    const details = scrubDetails(job('dnc_scrub_002'))
    expect(details.entries.map((e) => e.entry.id)).toEqual(['dnc_entry_001', 'dnc_entry_004'])
    expect(details.entries[0].contactName).not.toBe('Unknown contact')
    expect(scrubDetails({ ...job('dnc_scrub_002'), tenantId: 'tenant_001' }).entries).toEqual([])
  })

  it('has no duration for a job that did not finish, and no share when it checked nothing', () => {
    expect(scrubDetails(job('dnc_scrub_004'))).toMatchObject({ minutes: null })
    expect(scrubDetails({ ...job('dnc_scrub_001'), totalRecords: 0, flaggedCount: 0 }).flaggedPct).toBeNull()
  })
})
