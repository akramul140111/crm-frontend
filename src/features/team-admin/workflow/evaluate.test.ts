import { describe, expect, it } from 'vitest'
import { buildLeads } from '@/features/team-admin/leads-crm/leads-data'
import { buildListing, buildLoan, buildOffer } from '@/features/team-admin/leads-crm/records/create-records'
import {
  SAMPLE_RECORDS,
  emptyCreated,
  mergeRecords,
} from '@/features/team-admin/leads-crm/records/records-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import {
  attestKey,
  checkMove,
  evaluatePhase,
  leadFacts,
  pipelineSlots,
  pipelineStagesInfo,
  slotIndexOfStage,
} from '@/features/team-admin/workflow/evaluate'
import { MORTGAGE_PHASES, REALTOR_BUYER_PHASES } from '@/features/team-admin/workflow/phases'
import { mortgagePipelines } from '@/mocks/pipeline-builder/mortgage-pipelines'

const leads = buildLeads()
const lead = (id: string) => leads.find((l) => l.id === id) as LeadRecord
const stageId = (pipelineId: string, name: string) =>
  pipelineStagesInfo(pipelineId).find((s) => s.name === name)?.id as string
const NONE = new Set<string>()

describe('which phase a stage is in', () => {
  it('lists every phase of the Mortgage workflow for a Mortgage pipeline, in order', () => {
    const slots = pipelineSlots('pipeline_005')
    expect(slots?.map((s) => s.phase.id)).toEqual(MORTGAGE_PHASES.map((p) => p.id))
    expect(slots?.map((s) => s.stages.map((st) => st.name))).toEqual([
      ['New Lead'],
      ['Pre-Qualification'],
      [],
      ['Application', 'Processing'],
      ['Underwriting', 'Conditional Approval', 'Clear to Close'],
      ['Closed'],
      ['Post-Close Nurture'],
    ])
  })

  it('uses the buyer path for a buyer pipeline and the seller path for a seller one', () => {
    expect(pipelineSlots('pipeline_014')?.map((s) => s.phase.id)).toEqual(
      REALTOR_BUYER_PHASES.map((p) => p.id),
    )
    expect(pipelineSlots('pipeline_015')?.[2].phase.number).toBe('3B')
  })

  it('has no phases for a custom pipeline or one that does not exist', () => {
    expect(pipelineSlots('pipeline_016')).toBeNull()
    expect(pipelineSlots('pipeline_does_not_exist')).toBeNull()
  })

  it('finds the slot of a stage, and -1 for a stage that is not in the pipeline', () => {
    const slots = pipelineSlots('pipeline_005') ?? []
    expect(slotIndexOfStage(slots, stageId('pipeline_005', 'Processing'))).toBe(3)
    expect(slotIndexOfStage(slots, stageId('pipeline_005', 'Clear to Close'))).toBe(4)
    expect(slotIndexOfStage(slots, 'stage_nope')).toBe(-1)
  })

  it('lists a pipeline’s stages in order', () => {
    const orders = pipelineStagesInfo('pipeline_005').map((s) => s.order)
    expect(orders).toEqual([...orders].sort((a, b) => a - b))
    expect(pipelineStagesInfo('pipeline_does_not_exist')).toEqual([])
  })
})

describe('what the records show about a lead', () => {
  it('finds a lead’s loan, its documents and conditions', () => {
    const facts = leadFacts(lead('lead_001'))
    expect(facts.loan?.id).toBe('loan_001')
    expect(facts.conditions.length).toBeGreaterThan(0)
  })

  it('finds a Realtor lead’s transaction and its milestones', () => {
    const facts = leadFacts(lead('lead_024'))
    expect(facts.transaction?.id).toBe('transaction_001')
    expect(facts.milestones.length).toBeGreaterThan(0)
  })

  it('has nothing for a lead with no loan or deal', () => {
    const facts = leadFacts(lead('lead_008'))
    expect(facts.loan).toBeUndefined()
    expect(facts.scenarios).toEqual([])
    expect(facts.documents).toEqual([])
    expect(facts.transaction).toBeUndefined()
    expect(facts.milestones).toEqual([])
  })

  it('does not match records of another organization', () => {
    expect(
      leadFacts({ id: 'lead_001', tenantId: 'tenant_does_not_exist', contactId: 'x' }).loan,
    ).toBeUndefined()
  })
})

describe('the exit criteria of a phase', () => {
  const intake = MORTGAGE_PHASES[0]

  it('reads what it can from the records, and leaves the rest unmet', () => {
    const results = evaluatePhase(intake, lead('lead_008'), leadFacts(lead('lead_008')), NONE)
    expect(results).toHaveLength(intake.criteria.length)
    expect(results.filter((r) => !r.met).map((r) => r.criterion.id)).toEqual(['m1.engaged'])
    expect(results.filter((r) => r.met).every((r) => r.source === 'records')).toBe(true)
    expect(results.every((r) => r.detail.length > 0)).toBe(true)
  })

  it('counts a criterion the team confirmed, and says that is where it came from', () => {
    const confirmed = new Set([attestKey('lead_008', 'm1.engaged')])
    const results = evaluatePhase(intake, lead('lead_008'), leadFacts(lead('lead_008')), confirmed)
    expect(results.every((r) => r.met)).toBe(true)
    expect(results.find((r) => r.criterion.id === 'm1.engaged')?.source).toBe('confirmed')
  })

  it('does not take another lead’s confirmation', () => {
    const confirmed = new Set([attestKey('lead_013', 'm1.engaged')])
    const results = evaluatePhase(intake, lead('lead_008'), leadFacts(lead('lead_008')), confirmed)
    expect(results.find((r) => r.criterion.id === 'm1.engaged')?.met).toBe(false)
  })

  it('does not take a confirmation for a criterion of another phase', () => {
    const confirmed = new Set([attestKey('lead_008', 'm2.intent')])
    const results = evaluatePhase(intake, lead('lead_008'), leadFacts(lead('lead_008')), confirmed)
    expect(results.find((r) => r.criterion.id === 'm1.engaged')?.met).toBe(false)
  })

  it('needs a person for a criterion the records cannot show', () => {
    const manual = MORTGAGE_PHASES.flatMap((p) => p.criteria).find((c) => c.kind === 'manual')
    expect(manual).toBeDefined()
    const phase = MORTGAGE_PHASES.find((p) =>
      p.criteria.some((c) => c.id === manual?.id),
    ) as (typeof MORTGAGE_PHASES)[number]
    const results = evaluatePhase(phase, lead('lead_001'), leadFacts(lead('lead_001')), NONE)
    const result = results.find((r) => r.criterion.id === manual?.id)
    expect(result?.met).toBe(false)
    expect(result?.source).toBe('pending')
    const confirmed = new Set([attestKey('lead_001', manual?.id as string)])
    expect(
      evaluatePhase(phase, lead('lead_001'), leadFacts(lead('lead_001')), confirmed).find(
        (r) => r.criterion.id === manual?.id,
      )?.met,
    ).toBe(true)
  })

  it('has no criteria to meet in the last phase', () => {
    const last = MORTGAGE_PHASES.at(-1) as (typeof MORTGAGE_PHASES)[number]
    expect(evaluatePhase(last, lead('lead_005'), leadFacts(lead('lead_005')), NONE)).toEqual([])
  })
})

describe('whether a lead may move', () => {
  it('lets a lead stay where it is', () => {
    const l = lead('lead_008')
    expect(checkMove({ lead: l, targetStageId: l.stageId, confirmed: NONE })).toMatchObject({
      allowed: true,
      direction: 'SAME',
    })
  })

  it('lets a lead go back to an earlier phase, even with nothing met', () => {
    const back = checkMove({
      lead: lead('lead_001'),
      targetStageId: stageId('pipeline_005', 'New Lead'),
      confirmed: NONE,
    })
    expect(back).toMatchObject({ allowed: true, direction: 'BACK', blockers: [] })
  })

  it('lets a lead move between the stages of one phase', () => {
    const check = checkMove({
      lead: lead('lead_006'),
      targetStageId: stageId('pipeline_005', 'Processing'),
      confirmed: NONE,
    })
    expect(check).toMatchObject({ allowed: true, direction: 'SAME' })
  })

  it('stops a lead moving forward until the criteria of its phase are met', () => {
    const check = checkMove({
      lead: lead('lead_008'),
      targetStageId: stageId('pipeline_005', 'Pre-Qualification'),
      confirmed: NONE,
    })
    expect(check.allowed).toBe(false)
    expect(check.direction).toBe('FORWARD')
    expect(check.blockers).toHaveLength(1)
    expect(check.blockers[0].phase.id).toBe('LEAD_INTAKE')
    expect(check.blockers[0].unmet.map((r) => r.criterion.id)).toEqual(['m1.engaged'])
    expect(check.passed.map((p) => p.phase.id)).toEqual(['LEAD_INTAKE'])
  })

  it('lets it through once the missing criterion is confirmed', () => {
    const check = checkMove({
      lead: lead('lead_008'),
      targetStageId: stageId('pipeline_005', 'Pre-Qualification'),
      confirmed: new Set([attestKey('lead_008', 'm1.engaged')]),
    })
    expect(check).toMatchObject({ allowed: true, direction: 'FORWARD', blockers: [] })
  })

  it('counts every phase a move passes, including one the pipeline has no stage for', () => {
    const check = checkMove({
      lead: lead('lead_008'),
      targetStageId: stageId('pipeline_005', 'Application'),
      confirmed: NONE,
    })
    expect(check.passed.map((p) => p.phase.id)).toEqual([
      'LEAD_INTAKE',
      'PRE_QUALIFICATION_PRE_APPROVAL',
      'LOAN_SELECTION_SCENARIO_ANALYSIS',
    ])
    expect(check.blockers.map((b) => b.phase.id)).toContain('LOAN_SELECTION_SCENARIO_ANALYSIS')
    expect(check.allowed).toBe(false)
  })

  it('applies the same rule in the Realtor CRM', () => {
    const l = lead('lead_029')
    const check = checkMove({ lead: l, targetStageId: stageId('pipeline_014', 'Contacted'), confirmed: NONE })
    expect(check.allowed).toBe(false)
    expect(check.blockers[0].unmet.map((r) => r.criterion.id)).toEqual(['r1.engaged'])
    expect(
      checkMove({
        lead: l,
        targetStageId: stageId('pipeline_014', 'Contacted'),
        confirmed: new Set([attestKey('lead_029', 'r1.engaged')]),
      }).allowed,
    ).toBe(true)
  })

  it('lets a lead in a custom pipeline move anywhere', () => {
    const l = lead('lead_044')
    const last = pipelineStagesInfo('pipeline_016').at(-1)
    expect(checkMove({ lead: l, targetStageId: last?.id as string, confirmed: NONE })).toMatchObject({
      allowed: true,
      direction: 'FREE',
    })
  })

  it('treats a stage outside the pipeline as no move at all', () => {
    expect(checkMove({ lead: lead('lead_008'), targetStageId: 'stage_nope', confirmed: NONE })).toMatchObject(
      {
        allowed: true,
        direction: 'SAME',
      },
    )
  })

  it('uses the facts it is given instead of looking them up again', () => {
    const l = lead('lead_008')
    const facts = leadFacts(l)
    const a = checkMove({
      lead: l,
      targetStageId: stageId('pipeline_005', 'Pre-Qualification'),
      confirmed: NONE,
      facts,
    })
    const b = checkMove({
      lead: l,
      targetStageId: stageId('pipeline_005', 'Pre-Qualification'),
      confirmed: NONE,
    })
    expect(a.allowed).toBe(b.allowed)
  })
})

describe('records made from a lead in this tab count too', () => {
  const D = SAMPLE_RECORDS
  const templates = {
    loan: D.loans[0],
    borrower: D.borrowers[0],
    property: D.properties[0],
    listing: D.listings[0],
    offer: D.offers[0],
    transaction: D.transactions[0],
    buyer: D.buyers[0],
    seller: D.sellers[0],
  }
  const NOW = '2026-10-20T16:00:00Z'

  it('finds a loan file made for a Mortgage lead, which the sample has none of', () => {
    const made = buildLoan({
      lead: lead('lead_008'),
      values: { loanPurpose: 'PURCHASE', loanType: 'FHA', loanAmount: '300000', loanOfficerId: 'user_012' },
      pipeline: mortgagePipelines[0],
      data: D,
      templates,
      year: 2026,
      nowIso: NOW,
    })
    const data = mergeRecords({ ...emptyCreated(), loans: [made.loan], borrowers: [made.borrower] })
    expect(leadFacts(lead('lead_008'), undefined, data).loan?.id).toBe('loan_015')
    // the sample, which is what is read when nothing is given, is not changed
    expect(leadFacts(lead('lead_008')).loan).toBeUndefined()
  })

  it('counts a created loan file toward the criteria of its phase, which the sample alone leaves unmet', () => {
    const made = buildLoan({
      lead: lead('lead_008'),
      values: { loanPurpose: 'PURCHASE', loanType: 'FHA', loanAmount: '300000', loanOfficerId: 'user_012' },
      pipeline: mortgagePipelines[0],
      data: D,
      templates,
      year: 2026,
      nowIso: NOW,
    })
    const data = mergeRecords({ ...emptyCreated(), loans: [made.loan], borrowers: [made.borrower] })
    const phase = MORTGAGE_PHASES.find((p) => p.id === 'PRE_QUALIFICATION_PRE_APPROVAL')!
    const met = (facts: ReturnType<typeof leadFacts>) =>
      evaluatePhase(phase, lead('lead_008'), facts, NONE).find((r) =>
        /Pre-Qualified or Pre-Approved/.test(r.criterion.label),
      )?.met
    expect(met(leadFacts(lead('lead_008')))).toBe(false)
    expect(met(leadFacts(lead('lead_008'), undefined, data))).toBe(true)
  })

  it('finds an offer made by a buyer lead, and the buyer made for it', () => {
    const made = buildOffer({
      lead: lead('lead_029'),
      listing: D.listings.find((l) => l.id === 'listing_002')!,
      values: {
        listingId: 'listing_002',
        offerAmount: '600000',
        financingType: 'CASH',
        earnestMoney: '',
        expiresOn: '',
        status: 'DRAFT',
        buyerAgentUserId: 'user_022',
      },
      data: D,
      templates,
      nowIso: NOW,
    })
    const data = mergeRecords({
      ...emptyCreated(),
      offers: [made.offer],
      buyers: made.buyer ? [made.buyer] : [],
    })
    const facts = leadFacts(lead('lead_029'), undefined, data)
    expect(facts.buyer?.leadId).toBe('lead_029')
    expect(facts.offers.map((o) => o.id)).toEqual([made.offer.id])
    expect(leadFacts(lead('lead_029')).offers).toEqual([])
  })

  it('finds an offer on a seller’s new listing, for the seller lead', () => {
    const made = buildListing({
      lead: lead('lead_030'),
      values: {
        street: '1 Main St',
        city: 'Denver',
        state: 'CO',
        zip: '80202',
        propertyType: 'CONDO',
        listPrice: '400000',
        status: 'ACTIVE',
        listingAgentUserId: 'user_021',
      },
      data: D,
      templates,
      nowIso: NOW,
    })
    const data = mergeRecords({
      ...emptyCreated(),
      listings: [made.listing],
      properties: [made.property],
      sellers: made.seller ? [made.seller] : [],
    })
    expect(leadFacts(lead('lead_030'), undefined, data).seller?.listingId).toBe(made.listing.id)
  })

  it('lets a move that needs a created loan file through, and holds it without one', () => {
    const made = buildLoan({
      lead: lead('lead_008'),
      values: { loanPurpose: 'PURCHASE', loanType: 'FHA', loanAmount: '300000', loanOfficerId: 'user_012' },
      pipeline: mortgagePipelines[0],
      data: D,
      templates,
      year: 2026,
      nowIso: NOW,
    })
    const data = mergeRecords({ ...emptyCreated(), loans: [made.loan], borrowers: [made.borrower] })
    const atPreQual = { ...lead('lead_008'), stageId: stageId('pipeline_005', 'Pre-Qualification') }
    const move = (facts: ReturnType<typeof leadFacts>) =>
      checkMove({
        lead: atPreQual,
        targetStageId: stageId('pipeline_005', 'Application'),
        confirmed: NONE,
        facts,
      }).blockers.flatMap((b) => b.unmet.map((r) => r.criterion.label))
    const without = move(leadFacts(atPreQual))
    const withLoan = move(leadFacts(atPreQual, undefined, data))
    expect(without.some((l) => /Pre-Qualified or Pre-Approved/.test(l))).toBe(true)
    expect(withLoan.some((l) => /Pre-Qualified or Pre-Approved/.test(l))).toBe(false)
  })
})
