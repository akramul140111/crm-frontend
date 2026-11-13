import { describe, expect, it } from 'vitest'
import {
  addressLine,
  channelStates,
  computeLeadDetail,
  isOpenTask,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { buildLeads } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'

const leads = buildLeads()
const lead = (id: string) => leads.find((l) => l.id === id) as LeadRecord
const detail = (id: string) => computeLeadDetail(lead(id))

describe('addresses and links', () => {
  it('writes an address on one line, and nothing for none', () => {
    expect(
      addressLine({ street: '3920 Silverleaf Court', city: 'Lone Tree', state: 'CO', zip: '80124' }),
    ).toBe('3920 Silverleaf Court, Lone Tree')
    expect(addressLine(null)).toBeNull()
    expect(addressLine(undefined)).toBeNull()
  })

  it('gives each CRM its own address for a lead’s page', () => {
    expect(leadHref('mortgage', 'lead_001')).toBe('/team-admin/mortgage/leads/lead_001')
    expect(leadHref('realtor', 'lead_029')).toBe('/team-admin/realtor/leads/lead_029')
  })

  it('counts a task as open until it is done', () => {
    expect(isOpenTask('PENDING')).toBe(true)
    expect(isOpenTask('IN_PROGRESS')).toBe(true)
    expect(isOpenTask('COMPLETED')).toBe(false)
    expect(isOpenTask('CANCELLED')).toBe(false)
  })
})

describe('who may be reached', () => {
  it('allows what the contact has given permission for, and says why not for the rest', () => {
    const c = channelStates(lead('lead_008'))
    expect(c.EMAIL).toEqual({ allowed: true, reason: null })
    expect(c.CALL).toEqual({ allowed: false, reason: 'No valid permission to call' })
    expect(c.SMS).toEqual({ allowed: false, reason: 'No valid permission to text' })
  })

  it('allows everything for a contact who gave permission for every channel', () => {
    const c = channelStates(lead('lead_001'))
    expect(c.CALL.allowed && c.SMS.allowed && c.EMAIL.allowed).toBe(true)
  })

  it('blocks calls and texts on an invalid number before it asks about permission', () => {
    const c = channelStates(lead('lead_014'))
    expect(c.CALL.reason).toBe('The phone number is invalid')
    expect(c.SMS.reason).toBe('The phone number is invalid')
  })

  it('blocks a lead with no email address', () => {
    expect(channelStates(lead('lead_013')).EMAIL).toEqual({ allowed: false, reason: 'No email address' })
  })

  it('blocks a bounced address and a lead with no phone', () => {
    const base = lead('lead_001')
    expect(channelStates({ ...base, emailBounced: true }).EMAIL.reason).toBe('The email address bounced')
    expect(channelStates({ ...base, phone: null }).CALL.reason).toBe('No phone number')
  })

  it('stops counting permission once it has run out', () => {
    const far = Date.parse('2030-01-01T00:00:00Z')
    expect(channelStates(lead('lead_001'), far).CALL.allowed).toBe(false)
    expect(channelStates(lead('lead_001'), far).CALL.reason).toBe('No valid permission to call')
  })

  it('does not use another organization’s permission for the same contact id', () => {
    const c = channelStates({ ...lead('lead_001'), tenantId: 'tenant_does_not_exist' })
    expect(c.CALL.allowed).toBe(false)
  })
})

describe('a Mortgage lead with a loan', () => {
  const d = detail('lead_002')

  it('has the loan, its borrower, conditions, documents, verification and AUS result', () => {
    expect(d.mortgage?.loan.id).toBe('loan_002')
    expect(d.mortgage?.borrower?.fullName).toBe('Kevin Alvarez')
    expect(d.mortgage?.conditions).toHaveLength(4)
    expect(d.mortgage?.documents).toHaveLength(8)
    expect(d.mortgage?.verifications).toHaveLength(1)
    expect(d.mortgage?.aus).toHaveLength(1)
    expect(d.mortgage?.assessment).not.toBeNull()
    expect(d.realtor).toBeNull()
  })

  it('lists lender matches best first, with the lender’s name', () => {
    const matches = detail('lead_001').mortgage?.matches ?? []
    expect(matches).toHaveLength(6)
    expect(matches[0].lender).not.toBe('Unknown lender')
    expect(matches.map((m) => m.score)).toEqual([...matches.map((m) => m.score)].sort((a, b) => b - a))
  })

  it('puts the selected scenario first', () => {
    const scenarios = detail('lead_001').mortgage?.scenarios ?? []
    expect(scenarios[0].isSelected).toBe(true)
  })

  it('lists the loan’s documents newest first, with what was read from them', () => {
    const docs = detail('lead_001').mortgage?.documents ?? []
    expect(docs).toHaveLength(9)
    const times = docs.map((x) => Date.parse(x.uploadedAt ?? ''))
    expect(times.filter((t) => !Number.isNaN(t))).toEqual(
      [...times.filter((t) => !Number.isNaN(t))].sort((a, b) => b - a),
    )
  })

  it('counts the checklist items the borrower still owes', () => {
    const c = detail('lead_001').mortgage?.checklist
    expect(c?.total).toBe(9)
    expect(c?.completed).toBe(3)
    expect(c?.pending.length).toBeGreaterThan(0)
  })

  it('lists the fraud and compliance checks of a file that has them', () => {
    const m = detail('lead_016').mortgage
    expect(m?.kyc).toHaveLength(1)
    expect(m?.ofac).toHaveLength(1)
    expect(m?.fraud).toHaveLength(1)
  })

  it('lists the retention follow-ups of a closed loan', () => {
    expect(detail('lead_005').mortgage?.retention).toHaveLength(3)
  })
})

describe('a Mortgage lead with no loan yet', () => {
  it('has no loan, and nothing hanging off one', () => {
    const d = detail('lead_008')
    expect(d.mortgage).toBeNull()
    expect(d.realtor).toBeNull()
  })
})

describe('a Realtor lead', () => {
  it('has the buyer’s profile, their offers and their deal', () => {
    const r = detail('lead_024').realtor
    expect(r?.buyer?.id).toBe('buyer_001')
    expect(r?.seller).toBeNull()
    expect(r?.offers.length).toBeGreaterThan(0)
    expect(r?.transaction?.id).toBe('transaction_001')
    expect(r?.milestones.length).toBeGreaterThan(0)
    expect(r?.offers[0].address).not.toBe('Unknown property')
    expect(detail('lead_024').mortgage).toBeNull()
  })

  it('has the seller’s property and listing', () => {
    const r = detail('lead_026').realtor
    expect(r?.seller?.id).toBe('seller_001')
    expect(r?.property?.id).toBe('property_001')
    expect(r?.listing?.id).toBe('listing_001')
  })

  it('has the properties a buyer saved and saw', () => {
    const r = detail('lead_025').realtor
    expect(r?.buyer?.id).toBe('buyer_002')
    expect(r?.saved.length).toBeGreaterThan(0)
    expect(r?.saved.every((s) => s.address !== 'Unknown property')).toBe(true)
  })

  it('has no profile for a lead who is neither buyer nor seller yet', () => {
    expect(detail('lead_044').realtor).toBeNull()
    expect(detail('lead_029').realtor).toBeNull()
  })
})

describe('what is shared by both CRMs', () => {
  it('gathers advice: the next best action, the best channel and drafts', () => {
    const recs = detail('lead_008').recommendations
    expect(recs.map((r) => r.source)).toEqual(expect.arrayContaining(['Next best action', 'Best channel']))
    expect(recs.find((r) => r.source === 'Next best action')?.kind).toBe('CALL')
    expect(detail('lead_009').recommendations.some((r) => r.source === 'AI draft')).toBe(true)
  })

  it('has no advice for a lead the AI has not looked at', () => {
    expect(detail('lead_001').recommendations).toEqual([])
  })

  it('has the chance of converting and the score', () => {
    const d = detail('lead_001')
    expect(d.prediction?.probability30Day).toBeGreaterThan(0)
    expect(d.score?.score).toBeGreaterThan(0)
    expect(detail('lead_005').prediction).toBeNull()
  })

  it('lists calls, emails and texts newest first, with what was said', () => {
    const calls = detail('lead_001').interactions
    expect(calls).toHaveLength(6)
    const times = calls.map((c) => Date.parse(c.occurredAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(calls.some((c) => c.detail)).toBe(true)
  })

  it('finds the tasks of the lead, and of its loan and conditions', () => {
    expect(detail('lead_008').tasks).toHaveLength(2)
    expect(detail('lead_002').tasks.length).toBeGreaterThan(0)
    expect(detail('lead_001').appointments).toHaveLength(1)
  })

  it('names the referral partner who sent the lead', () => {
    expect(detail('lead_003').referral.partner?.id).toBe('partner_001')
    expect(detail('lead_001').referral.partner).toBeNull()
    expect(detail('lead_007').referral.outbound).toHaveLength(1)
  })

  it('has the co-contacts and conversion date of the sample lead', () => {
    const d = detail('lead_001')
    expect(d.coContacts).toEqual(['Sarah Turner'])
    expect(d.convertedAt).not.toBeNull()
    expect(detail('lead_008').convertedAt).toBeNull()
  })
})

describe('live data from the stores', () => {
  const task = (id: string, relatedEntityId: string, status = 'NEW') => ({
    id,
    tenantId: 'tenant_001',
    title: id,
    status,
    dueAt: '2026-10-25T00:00:00Z',
    dueDate: '2026-10-25',
    assignedUserId: null,
    relatedEntityId,
  })

  it('lists the tasks it is given for the lead, not the sample’s', () => {
    const d = computeLeadDetail(lead('lead_008'), undefined, {
      tasks: [task('mine', 'lead_008'), task('other lead', 'lead_001')],
    })
    expect(d.tasks.map((t) => t.id)).toEqual(['mine'])
    expect(computeLeadDetail(lead('lead_008'), undefined, { tasks: [] }).tasks).toEqual([])
  })

  it('shows a task finished on the Tasks page as finished', () => {
    const d = computeLeadDetail(lead('lead_008'), undefined, {
      tasks: [task('done', 'lead_008', 'COMPLETED')],
    })
    expect(d.tasks[0].status).toBe('COMPLETED')
  })

  it('names the partner from the partners it is given, so a changed fee agreement shows', () => {
    const partner = detail('lead_003').referral.partner!
    const changed = computeLeadDetail(lead('lead_003'), undefined, {
      partners: [{ ...partner, referralFeeEnabled: true, referralFeeValue: 7, referralFeeType: 'FLAT' }],
    })
    expect(changed.referral.partner).toMatchObject({ id: 'partner_001', referralFeeValue: 7 })
    expect(computeLeadDetail(lead('lead_003'), undefined, { partners: [] }).referral.partner).toBeNull()
  })

  it('lists the fees and referrals it is given', () => {
    const none = computeLeadDetail(lead('lead_001'), undefined, { fees: [] })
    expect(none.mortgage?.fees).toEqual([])
    const one = computeLeadDetail(lead('lead_007'), undefined, { outbound: [] })
    expect(one.referral.outbound).toEqual([])
  })

  it('reads the sample for anything it is not given', () => {
    const live = computeLeadDetail(lead('lead_007'), undefined, {})
    expect(live.referral.outbound).toHaveLength(1)
    expect(live.tasks.length).toBe(detail('lead_007').tasks.length)
  })
})
