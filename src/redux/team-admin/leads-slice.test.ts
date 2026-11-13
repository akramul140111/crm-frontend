import { describe, expect, it } from 'vitest'
import { stagesOf } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord, RoutingRule } from '@/features/team-admin/leads-crm/types'
import {
  collaboratorAdded,
  confirmedKeys,
  consentRequested,
  criterionConfirmed,
  collaboratorRemoved,
  duplicateResolved,
  flagResolved,
  followUpScheduled,
  leadsAdded,
  leadDispositioned,
  leadNoteAdded,
  leadsAssigned,
  leadsReducer,
  leadsStageMoved,
  leadsTagged,
  makeInitialLeadsState,
  rulePriorityMoved,
  ruleAdded,
  ruleToggled,
  ruleUpdated,
  sourceAdded,
  sourceToggled,
  tagCreated,
  type LeadsState,
  connectionDisconnected,
  connectionSaved,
} from '@/redux/team-admin/leads-slice'

const fresh = (): LeadsState => makeInitialLeadsState()
const run = (state: LeadsState, ...actions: Parameters<typeof leadsReducer>[1][]) =>
  actions.reduce((s, a) => leadsReducer(s, a), state)
const lead = (s: LeadsState, id: string) => s.leads.find((l) => l.id === id) as LeadRecord
const tagsOf = (s: LeadsState, leadId: string) =>
  s.tagAssignments.filter((a) => a.leadId === leadId).map((a) => a.tagId)

describe('assigning', () => {
  it('gives leads a new primary agent, records it and logs it on the lead', () => {
    const s = run(
      fresh(),
      leadsAssigned({
        leadIds: ['lead_001', 'lead_002'],
        toUserId: 'user_013',
        toName: 'Liam Okafor',
        byUserId: 'user_010',
      }),
    )
    expect(lead(s, 'lead_001').primaryAgentUserId).toBe('user_013')
    expect(lead(s, 'lead_002').primaryAgentUserId).toBe('user_013')
    expect(s.assignments.at(-1)).toMatchObject({
      toUserId: 'user_013',
      method: 'MANUAL',
      routingRuleId: null,
    })
    expect(s.events.at(-1)).toMatchObject({
      type: 'ASSIGNMENT',
      summary: 'Assigned to Liam Okafor',
      actorUserId: 'user_010',
    })
  })

  it('makes the new agent the one primary collaborator, and keeps the old one out', () => {
    const s = run(
      fresh(),
      leadsAssigned({ leadIds: ['lead_001'], toUserId: 'user_013', toName: 'Liam', byUserId: 'user_010' }),
    )
    const own = s.collaborators.filter((c) => c.leadId === 'lead_001')
    expect(own.filter((c) => c.role === 'PRIMARY').map((c) => c.userId)).toEqual(['user_013'])
    expect(own.some((c) => c.userId === 'user_012' && c.role === 'PRIMARY')).toBe(false)
  })

  it('turns a collaborator who becomes the owner into the primary, not both', () => {
    const base = run(
      fresh(),
      collaboratorAdded({ leadId: 'lead_001', userId: 'user_014', byUserId: 'user_010', name: 'Grace' }),
    )
    const s = run(
      base,
      leadsAssigned({ leadIds: ['lead_001'], toUserId: 'user_014', toName: 'Grace', byUserId: 'user_010' }),
    )
    expect(s.collaborators.filter((c) => c.leadId === 'lead_001' && c.userId === 'user_014')).toEqual([
      { leadId: 'lead_001', userId: 'user_014', role: 'PRIMARY' },
    ])
  })

  it('does nothing for a lead that already has that owner, or one that does not exist', () => {
    const base = fresh()
    const s = run(
      base,
      leadsAssigned({
        leadIds: ['lead_001', 'nope'],
        toUserId: 'user_012',
        toName: 'Sofia',
        byUserId: 'user_010',
      }),
    )
    expect(s.assignments).toHaveLength(base.assignments.length)
    expect(s.events).toHaveLength(base.events.length)
  })
})

describe('moving stages', () => {
  const [first, , , , , , , won] = stagesOf('pipeline_005')

  it('moves a lead, restarts its time in the stage and logs it', () => {
    const s = run(
      fresh(),
      leadsStageMoved({
        leadIds: ['lead_002'],
        stageId: first.id,
        stageName: first.name,
        category: first.category,
        byUserId: 'user_010',
      }),
    )
    expect(lead(s, 'lead_002')).toMatchObject({ stageId: first.id, daysInStage: 0, isStuck: false })
    expect(s.events.at(-1)).toMatchObject({ type: 'STAGE_CHANGE', summary: 'Moved to New Lead' })
  })

  it('converts a lead that reaches a won stage', () => {
    const s = run(
      fresh(),
      leadsStageMoved({
        leadIds: ['lead_009'],
        stageId: won.id,
        stageName: won.name,
        category: won.category,
        byUserId: 'user_010',
      }),
    )
    expect(lead(s, 'lead_009').status).toBe('CONVERTED')
  })

  it('opens a converted lead again when it is taken back to an open stage', () => {
    const s = run(
      fresh(),
      leadsStageMoved({
        leadIds: ['lead_001'],
        stageId: first.id,
        stageName: first.name,
        category: 'OPEN',
        byUserId: 'user_010',
      }),
    )
    expect(lead(s, 'lead_001').status).toBe('CONTACTED')
  })

  it('does nothing when the lead is already in the stage', () => {
    const base = fresh()
    const stageId = lead(base, 'lead_002').stageId
    const s = run(
      base,
      leadsStageMoved({
        leadIds: ['lead_002'],
        stageId,
        stageName: 'x',
        category: 'OPEN',
        byUserId: 'user_010',
      }),
    )
    expect(s.events).toHaveLength(base.events.length)
  })
})

describe('moving forward through the phases', () => {
  const stage = (name: string) =>
    stagesOf('pipeline_005').find((s) => s.name === name) as ReturnType<typeof stagesOf>[number]
  const move = (leadIds: string[], name: string) => {
    const target = stage(name)
    return leadsStageMoved({
      leadIds,
      stageId: target.id,
      stageName: target.name,
      category: target.category,
      byUserId: 'user_010',
    })
  }
  const confirm = (leadId: string, criterionId: string, confirmed: boolean) =>
    criterionConfirmed({ leadId, criterionId, confirmed, byUserId: 'user_010' })

  it('does not move a lead forward while the criteria of its phase are unmet, and logs nothing', () => {
    const base = fresh()
    const s = run(base, move(['lead_008'], 'Pre-Qualification'))
    expect(lead(s, 'lead_008').stageId).toBe(lead(base, 'lead_008').stageId)
    expect(s.events).toHaveLength(base.events.length)
  })

  it('moves it once a person has confirmed the missing criterion', () => {
    const s = run(fresh(), confirm('lead_008', 'm1.engaged', true), move(['lead_008'], 'Pre-Qualification'))
    expect(lead(s, 'lead_008').stageId).toBe(stage('Pre-Qualification').id)
    expect(s.events.at(-1)).toMatchObject({ leadId: 'lead_008', summary: 'Moved to Pre-Qualification' })
  })

  it('blocks it again if the confirmation is taken back', () => {
    const s = run(
      fresh(),
      confirm('lead_008', 'm1.engaged', true),
      confirm('lead_008', 'm1.engaged', false),
      move(['lead_008'], 'Pre-Qualification'),
    )
    expect(lead(s, 'lead_008').stageId).toBe(stage('New Lead').id)
  })

  it('moves the leads that may move in a batch and leaves the others', () => {
    const s = run(fresh(), move(['lead_001', 'lead_008', 'lead_013'], 'Pre-Qualification'))
    // lead_001 is further along, so it goes back; the other two have not finished intake.
    expect(lead(s, 'lead_001').stageId).toBe(stage('Pre-Qualification').id)
    expect(lead(s, 'lead_008').stageId).toBe(stage('New Lead').id)
    expect(lead(s, 'lead_013').stageId).toBe(stage('New Lead').id)
  })

  it('always lets a lead go back, and move within its phase', () => {
    const back = run(fresh(), move(['lead_003'], 'Pre-Qualification'))
    expect(lead(back, 'lead_003').stageId).toBe(stage('Pre-Qualification').id)
    const within = run(fresh(), move(['lead_006'], 'Processing'))
    expect(lead(within, 'lead_006').stageId).toBe(stage('Processing').id)
  })

  it('moves a lead in a custom pipeline wherever it is sent', () => {
    const last = stagesOf('pipeline_016').at(-1) as ReturnType<typeof stagesOf>[number]
    const s = run(
      fresh(),
      leadsStageMoved({
        leadIds: ['lead_044'],
        stageId: last.id,
        stageName: last.name,
        category: last.category,
        byUserId: 'user_010',
      }),
    )
    expect(lead(s, 'lead_044').stageId).toBe(last.id)
  })
})

describe('confirming exit criteria', () => {
  const confirm = (leadId: string, criterionId: string, confirmed: boolean) =>
    criterionConfirmed({ leadId, criterionId, confirmed, byUserId: 'user_010' })

  it('starts with nothing confirmed', () => {
    expect(fresh().confirmations).toEqual([])
    expect(confirmedKeys([]).size).toBe(0)
  })

  it('records who confirmed what, and when', () => {
    const s = run(fresh(), confirm('lead_008', 'm1.engaged', true))
    expect(s.confirmations).toHaveLength(1)
    expect(s.confirmations[0]).toMatchObject({
      leadId: 'lead_008',
      criterionId: 'm1.engaged',
      byUserId: 'user_010',
    })
    expect(Date.parse(s.confirmations[0].at)).not.toBeNaN()
  })

  it('keeps one confirmation per criterion of a lead, however many times it is ticked', () => {
    const s = run(fresh(), confirm('lead_008', 'm1.engaged', true), confirm('lead_008', 'm1.engaged', true))
    expect(s.confirmations).toHaveLength(1)
  })

  it('keeps leads and criteria apart', () => {
    const s = run(
      fresh(),
      confirm('lead_008', 'm1.engaged', true),
      confirm('lead_013', 'm1.engaged', true),
      confirm('lead_008', 'm1.consent', true),
      confirm('lead_008', 'm1.engaged', false),
    )
    expect(s.confirmations.map((c) => [c.leadId, c.criterionId])).toEqual([
      ['lead_013', 'm1.engaged'],
      ['lead_008', 'm1.consent'],
    ])
  })

  it('takes a confirmation back, and ignores taking back one that was never made', () => {
    const s = run(fresh(), confirm('lead_008', 'm1.engaged', true), confirm('lead_008', 'm1.engaged', false))
    expect(s.confirmations).toEqual([])
    expect(run(fresh(), confirm('lead_008', 'm1.engaged', false)).confirmations).toEqual([])
  })

  it('turns confirmations into the keys the checks look for', () => {
    const s = run(fresh(), confirm('lead_008', 'm1.engaged', true))
    expect([...confirmedKeys(s.confirmations)]).toEqual(['lead_008|m1.engaged'])
  })
})

describe('taking a lead out of the line', () => {
  const out = (leadId: string, disposition: string | null) =>
    leadDispositioned({ leadId, disposition, byUserId: 'user_010' })

  it('ends a lead with a lost reason, and says why', () => {
    const base = fresh()
    const s = run(base, out('lead_008', 'NO_RESPONSE'))
    expect(lead(s, 'lead_008')).toMatchObject({
      dispositionReason: 'NO_RESPONSE',
      status: 'DEAD',
      temperature: 'DEAD',
    })
    expect(s.events.at(-1)).toMatchObject({ leadId: 'lead_008', summary: 'Marked: No response' })
    expect(s.events).toHaveLength(base.events.length + 1)
  })

  it('keeps a nurture lead for follow-up without calling it dead', () => {
    const before = lead(fresh(), 'lead_008').temperature
    const s = run(fresh(), out('lead_008', 'NURTURE'))
    expect(lead(s, 'lead_008')).toMatchObject({
      dispositionReason: 'NURTURE',
      status: 'NURTURE',
      temperature: before,
    })
  })

  it('uses the reasons of the lead own CRM', () => {
    expect(lead(run(fresh(), out('lead_029', 'UNRESPONSIVE')), 'lead_029').dispositionReason).toBe(
      'UNRESPONSIVE',
    )
    // A Mortgage reason does not exist in the Realtor CRM, and the other way round.
    const base = fresh()
    expect(lead(run(base, out('lead_029', 'NO_RESPONSE')), 'lead_029').dispositionReason).toBeNull()
    expect(lead(run(base, out('lead_008', 'UNRESPONSIVE')), 'lead_008').dispositionReason).toBeNull()
  })

  it('reopens a lead, which is no longer dead', () => {
    const s = run(fresh(), out('lead_008', 'NOT_INTERESTED'), out('lead_008', null))
    expect(lead(s, 'lead_008')).toMatchObject({
      dispositionReason: null,
      status: 'CONTACTED',
      temperature: 'COLD',
    })
    expect(s.events.at(-1)).toMatchObject({ summary: 'Lead reopened' })
  })

  it('ignores an unknown lead or reason', () => {
    const base = fresh()
    expect(run(base, out('lead_nope', 'NO_RESPONSE')).events).toHaveLength(base.events.length)
    const s = run(base, out('lead_008', 'NOT_A_REASON'))
    expect(lead(s, 'lead_008').dispositionReason).toBeNull()
    expect(s.events).toHaveLength(base.events.length)
  })
})

describe('the lead’s timeline and follow-up', () => {
  it('writes a note, or a call, email, text or meeting, on the timeline', () => {
    const base = fresh()
    const s = run(
      base,
      leadNoteAdded({ leadId: 'lead_008', kind: 'CALL', text: 'Left a voicemail', byUserId: 'user_010' }),
    )
    expect(s.events).toHaveLength(base.events.length + 1)
    expect(s.events.at(-1)).toMatchObject({
      leadId: 'lead_008',
      type: 'CALL',
      summary: 'Left a voicemail',
      actorUserId: 'user_010',
    })
  })

  it('trims the text, and ignores an empty note or an unknown lead', () => {
    const base = fresh()
    const s = run(
      base,
      leadNoteAdded({ leadId: 'lead_008', kind: 'NOTE', text: '  hi  ', byUserId: 'user_010' }),
    )
    expect(s.events.at(-1)?.summary).toBe('hi')
    expect(
      run(base, leadNoteAdded({ leadId: 'lead_008', kind: 'NOTE', text: '   ', byUserId: 'user_010' }))
        .events,
    ).toHaveLength(base.events.length)
    expect(
      run(base, leadNoteAdded({ leadId: 'lead_nope', kind: 'NOTE', text: 'x', byUserId: 'user_010' })).events,
    ).toHaveLength(base.events.length)
  })

  it('sets when the lead is followed up next, and logs it', () => {
    const s = run(
      fresh(),
      followUpScheduled({ leadId: 'lead_008', at: '2026-10-25T14:30:00Z', byUserId: 'user_010' }),
    )
    expect(lead(s, 'lead_008').nextFollowUpAt).toBe('2026-10-25T14:30:00Z')
    expect(s.events.at(-1)?.summary).toBe('Follow-up set for 2026-10-25 14:30 UTC')
  })

  it('ignores a follow-up with no real date, or for an unknown lead', () => {
    const base = fresh()
    const before = lead(base, 'lead_008').nextFollowUpAt
    const bad = run(base, followUpScheduled({ leadId: 'lead_008', at: 'tomorrow-ish', byUserId: 'user_010' }))
    expect(lead(bad, 'lead_008').nextFollowUpAt).toBe(before)
    expect(bad.events).toHaveLength(base.events.length)
    expect(
      run(base, followUpScheduled({ leadId: 'lead_nope', at: '2026-10-25T14:30:00Z', byUserId: 'user_010' }))
        .events,
    ).toHaveLength(base.events.length)
  })

  it('records that the contact was asked for permission', () => {
    const base = fresh()
    const s = run(base, consentRequested({ leadId: 'lead_008', byUserId: 'user_010' }))
    expect(s.events.at(-1)).toMatchObject({
      leadId: 'lead_008',
      summary: 'Asked the contact for permission to call, text and email',
    })
    expect(run(base, consentRequested({ leadId: 'lead_nope', byUserId: 'user_010' })).events).toHaveLength(
      base.events.length,
    )
  })

  it('keeps the call, email and text events linked to the record they are about', () => {
    const calls = fresh().events.filter((e) => e.leadId === 'lead_001' && e.type === 'CALL')
    expect(calls.length).toBeGreaterThan(0)
    expect(calls.every((e) => e.sourceId?.startsWith('communication_'))).toBe(true)
  })
})

describe('tags', () => {
  it('adds a tag to several leads once each, even if asked twice', () => {
    const s = run(
      fresh(),
      leadsTagged({ leadIds: ['lead_001', 'lead_002'], tagId: 'tag_014', apply: true }),
      leadsTagged({ leadIds: ['lead_001'], tagId: 'tag_014', apply: true }),
    )
    expect(tagsOf(s, 'lead_001').filter((t) => t === 'tag_014')).toHaveLength(1)
    expect(tagsOf(s, 'lead_002')).toContain('tag_014')
  })

  it('takes a tag off only the chosen leads', () => {
    const base = run(
      fresh(),
      leadsTagged({ leadIds: ['lead_001', 'lead_002'], tagId: 'tag_014', apply: true }),
    )
    const s = run(base, leadsTagged({ leadIds: ['lead_001'], tagId: 'tag_014', apply: false }))
    expect(tagsOf(s, 'lead_001')).not.toContain('tag_014')
    expect(tagsOf(s, 'lead_002')).toContain('tag_014')
  })

  it('makes a new tag of the organization’s own', () => {
    const s = run(
      fresh(),
      tagCreated({
        id: 'tag_099',
        tenantId: 'tenant_001',
        name: 'Relocation',
        category: 'CUSTOM',
        color: '#2563EB',
      }),
    )
    expect(s.tags.at(-1)).toMatchObject({ id: 'tag_099', tenantId: 'tenant_001' })
  })
})

describe('adding leads', () => {
  const newLead = (patch: Partial<LeadRecord> = {}): LeadRecord => ({
    ...lead(fresh(), 'lead_001'),
    id: 'lead_900',
    contactName: 'Nina Park',
    primaryAgentUserId: null,
    ...patch,
  })

  it('adds leads at the top, logs that they entered the pipeline, and leaves an unowned lead without a collaborator', () => {
    const base = fresh()
    const s = run(base, leadsAdded({ leads: [newLead()], byUserId: 'user_010' }))
    expect(s.leads[0].id).toBe('lead_900')
    expect(s.events.at(-1)).toMatchObject({ leadId: 'lead_900', summary: 'Entered pipeline' })
    expect(s.collaborators).toHaveLength(base.collaborators.length)
  })

  it('makes the owner of a new lead its primary collaborator', () => {
    const s = run(
      fresh(),
      leadsAdded({ leads: [newLead({ primaryAgentUserId: 'user_013' })], byUserId: 'user_010' }),
    )
    expect(s.collaborators.at(-1)).toEqual({ leadId: 'lead_900', userId: 'user_013', role: 'PRIMARY' })
  })
})

describe('collaborators', () => {
  it('adds a collaborator once, and removes only a collaborator, never the primary agent', () => {
    let s = run(
      fresh(),
      collaboratorAdded({ leadId: 'lead_001', userId: 'user_014', byUserId: 'user_010', name: 'Grace' }),
      collaboratorAdded({ leadId: 'lead_001', userId: 'user_014', byUserId: 'user_010', name: 'Grace' }),
    )
    expect(s.collaborators.filter((c) => c.leadId === 'lead_001' && c.userId === 'user_014')).toHaveLength(1)
    s = run(s, collaboratorRemoved({ leadId: 'lead_001', userId: 'user_014' }))
    expect(s.collaborators.some((c) => c.leadId === 'lead_001' && c.userId === 'user_014')).toBe(false)
    s = run(s, collaboratorRemoved({ leadId: 'lead_001', userId: 'user_012' }))
    expect(
      s.collaborators.some((c) => c.leadId === 'lead_001' && c.userId === 'user_012' && c.role === 'PRIMARY'),
    ).toBe(true)
  })
})

describe('duplicates', () => {
  const pending = (s: LeadsState) =>
    s.duplicates.find((d) => d.status === 'PENDING_REVIEW') as LeadsState['duplicates'][number]

  it('merges one lead into the other, which keeps its tags and gains the other’s', () => {
    const base = fresh()
    const match = pending(base)
    const mergedId = match.leadId
    const keepId = match.matchedLeadId
    const withTag = run(base, leadsTagged({ leadIds: [mergedId], tagId: 'tag_018', apply: true }))
    const s = run(
      withTag,
      duplicateResolved({ id: match.id, resolution: 'MERGE', survivingLeadId: keepId, byUserId: 'user_040' }),
    )
    expect(lead(s, mergedId)).toMatchObject({ status: 'MERGED', mergedIntoLeadId: keepId })
    expect(s.duplicates.find((d) => d.id === match.id)).toMatchObject({
      status: 'MERGED',
      survivingLeadId: keepId,
    })
    expect(tagsOf(s, keepId)).toContain('tag_018')
    expect(s.events.at(-1)?.summary).toMatch(/Merged duplicate lead/)
  })

  it('can keep either lead of the pair', () => {
    const match = pending(fresh())
    const s = run(
      fresh(),
      duplicateResolved({
        id: match.id,
        resolution: 'MERGE',
        survivingLeadId: match.leadId,
        byUserId: 'user_040',
      }),
    )
    expect(lead(s, match.matchedLeadId).status).toBe('MERGED')
    expect(lead(s, match.leadId).status).not.toBe('MERGED')
  })

  it('refuses a survivor that is not part of the pair', () => {
    const base = fresh()
    const match = pending(base)
    const s = run(
      base,
      duplicateResolved({
        id: match.id,
        resolution: 'MERGE',
        survivingLeadId: 'lead_001',
        byUserId: 'user_040',
      }),
    )
    expect(s.duplicates.find((d) => d.id === match.id)?.status).toBe('PENDING_REVIEW')
  })

  it('says they are different people without merging', () => {
    const match = pending(fresh())
    const s = run(fresh(), duplicateResolved({ id: match.id, resolution: 'DISMISS', byUserId: 'user_040' }))
    expect(s.duplicates.find((d) => d.id === match.id)?.status).toBe('DISMISSED')
    expect(lead(s, match.leadId).status).not.toBe('MERGED')
  })

  it('does not resolve a match twice', () => {
    const match = pending(fresh())
    const once = run(
      fresh(),
      duplicateResolved({ id: match.id, resolution: 'DISMISS', byUserId: 'user_040' }),
    )
    expect(run(once, duplicateResolved({ id: match.id, resolution: 'MERGE', byUserId: 'user_040' }))).toEqual(
      once,
    )
  })
})

describe('data quality', () => {
  it('marks a problem resolved', () => {
    const open = fresh().flags.find((f) => f.status === 'OPEN')?.id as string
    const s = run(fresh(), flagResolved(open))
    expect(s.flags.find((f) => f.id === open)?.status).toBe('RESOLVED')
  })

  it('ignores an unknown problem', () => {
    const base = fresh()
    expect(run(base, flagResolved('nope'))).toEqual(base)
  })
})

describe('routing rules', () => {
  const t1 = (s: LeadsState) =>
    s.rules.filter((r) => r.tenantId === 'tenant_001').sort((a, b) => a.priority - b.priority)
  const rule: RoutingRule = {
    id: 'routing_rule_900',
    tenantId: 'tenant_001',
    name: 'New rule',
    method: 'ROUND_ROBIN',
    teamId: null,
    memberUserIds: ['user_012'],
    priority: 5,
    conditions: {},
    isActive: true,
    createdByUserId: 'user_010',
    createdAt: '2026-10-20T00:00:00Z',
  }

  it('adds a rule', () => {
    expect(run(fresh(), ruleAdded(rule)).rules.at(-1)?.id).toBe('routing_rule_900')
  })

  it('changes a rule’s name, members and conditions', () => {
    const s = run(
      fresh(),
      ruleUpdated({
        id: 'routing_rule_001',
        changes: { name: 'Renamed', memberUserIds: ['user_013'], conditions: { x: 1 } },
      }),
    )
    expect(s.rules.find((r) => r.id === 'routing_rule_001')).toMatchObject({
      name: 'Renamed',
      memberUserIds: ['user_013'],
      conditions: { x: 1 },
    })
  })

  it('turns a rule off and on', () => {
    const off = run(fresh(), ruleToggled('routing_rule_001'))
    expect(off.rules.find((r) => r.id === 'routing_rule_001')?.isActive).toBe(false)
    expect(
      run(off, ruleToggled('routing_rule_001')).rules.find((r) => r.id === 'routing_rule_001')?.isActive,
    ).toBe(true)
  })

  it('numbers each organization’s rules 1, 2, 3 in the order the sample tries them', () => {
    expect(t1(fresh()).map((r) => [r.id, r.priority])).toEqual([
      ['routing_rule_002', 1],
      ['routing_rule_004', 2],
      ['routing_rule_001', 3],
      ['routing_rule_003', 4],
    ])
  })

  it('swaps priority with the neighbour to try a rule earlier or later', () => {
    const up = run(fresh(), rulePriorityMoved({ id: 'routing_rule_001', direction: 'up' }))
    expect(t1(up).map((r) => r.id)).toEqual([
      'routing_rule_002',
      'routing_rule_001',
      'routing_rule_004',
      'routing_rule_003',
    ])
    const down = run(up, rulePriorityMoved({ id: 'routing_rule_001', direction: 'down' }))
    expect(t1(down).map((r) => r.id)).toEqual([
      'routing_rule_002',
      'routing_rule_004',
      'routing_rule_001',
      'routing_rule_003',
    ])
  })

  it('does not move the first rule up, the last down, or touch another organization’s rules', () => {
    const base = fresh()
    expect(run(base, rulePriorityMoved({ id: 'routing_rule_002', direction: 'up' }))).toEqual(base)
    expect(run(base, rulePriorityMoved({ id: 'routing_rule_003', direction: 'down' }))).toEqual(base)
    const moved = run(base, rulePriorityMoved({ id: 'routing_rule_001', direction: 'up' }))
    expect(moved.rules.filter((r) => r.tenantId !== 'tenant_001')).toEqual(
      base.rules.filter((r) => r.tenantId !== 'tenant_001'),
    )
  })
})

describe('sources', () => {
  it('switches a source off and on for one organization only', () => {
    const off = run(fresh(), sourceToggled({ tenantId: 'tenant_001', sourceId: 'source_zillow' }))
    expect(off.switchedOff).toEqual([{ tenantId: 'tenant_001', sourceId: 'source_zillow' }])
    const on = run(off, sourceToggled({ tenantId: 'tenant_001', sourceId: 'source_zillow' }))
    expect(on.switchedOff).toEqual([])
    const two = run(off, sourceToggled({ tenantId: 'tenant_002', sourceId: 'source_zillow' }))
    expect(two.switchedOff).toHaveLength(2)
  })

  it('adds a source of the organization’s own', () => {
    const s = run(
      fresh(),
      sourceAdded({
        id: 'source_900',
        tenantId: 'tenant_001',
        name: 'Open day',
        category: 'EVENT',
        verticals: ['MORTGAGE'],
        integrationId: null,
        isSystem: false,
      }),
    )
    expect(s.sources.at(-1)).toMatchObject({ id: 'source_900', tenantId: 'tenant_001', isSystem: false })
  })
})

describe('connections', () => {
  const T1 = 'tenant_001'
  const at = '2026-10-20T17:00:00Z'
  const conn = (state: ReturnType<typeof leadsReducer>, integrationId: string) =>
    state.connections.find((c) => c.tenantId === T1 && c.integrationId === integrationId)

  it('connects a service for the first time, keeping only the last four characters of the key', () => {
    const next = leadsReducer(
      makeInitialLeadsState(),
      connectionSaved({
        tenantId: T1,
        integrationId: 'integration_tiktok_ads',
        accountName: ' Main account ',
        key: 'sk_live_abcd1234',
        byUserId: 'user_010',
        at,
      }),
    )
    const c = conn(next, 'integration_tiktok_ads')
    expect(c).toMatchObject({
      status: 'CONNECTED',
      name: 'TikTok Ads',
      keyHint: '1234',
      connectedByUserId: 'user_010',
      connectedAt: at,
      lastError: null,
      lastSyncAt: null,
      credentialRef: 'vault://session/tenant_001/tiktok_ads',
    })
    expect(c?.settings).toEqual({ accountName: 'Main account' })
    expect(JSON.stringify(next.connections)).not.toContain('abcd1234')
  })

  it('connects a service that needs no key without one', () => {
    const next = leadsReducer(
      makeInitialLeadsState(),
      connectionSaved({
        tenantId: T1,
        integrationId: 'integration_tiktok_ads',
        accountName: 'Acct',
        key: null,
        byUserId: 'user_010',
        at,
      }),
    )
    expect(conn(next, 'integration_tiktok_ads')?.keyHint).toBeNull()
  })

  it('connects a connection that had an error again, clearing the error and keeping the same record', () => {
    const before = makeInitialLeadsState()
    const old = conn(before, 'integration_facebook_ads')
    expect(old?.status).toBe('ERROR')
    const next = leadsReducer(
      before,
      connectionSaved({
        tenantId: T1,
        integrationId: 'integration_facebook_ads',
        accountName: 'Ads',
        key: 'abcdefgh',
        byUserId: 'user_011',
        at,
      }),
    )
    expect(
      next.connections.filter((c) => c.integrationId === 'integration_facebook_ads' && c.tenantId === T1),
    ).toHaveLength(1)
    expect(conn(next, 'integration_facebook_ads')).toMatchObject({
      id: old?.id,
      status: 'CONNECTED',
      lastError: null,
      connectedByUserId: 'user_011',
      keyHint: 'efgh',
    })
  })

  it('refuses a service the platform does not have, and an empty account', () => {
    const before = makeInitialLeadsState()
    expect(
      leadsReducer(
        before,
        connectionSaved({
          tenantId: T1,
          integrationId: 'integration_nope',
          accountName: 'A',
          key: null,
          byUserId: 'u',
          at,
        }),
      ),
    ).toEqual(before)
    expect(
      leadsReducer(
        before,
        connectionSaved({
          tenantId: T1,
          integrationId: 'integration_tiktok_ads',
          accountName: '   ',
          key: null,
          byUserId: 'u',
          at,
        }),
      ),
    ).toEqual(before)
  })

  it('keeps a short key out of the hint', () => {
    const next = leadsReducer(
      makeInitialLeadsState(),
      connectionSaved({
        tenantId: T1,
        integrationId: 'integration_tiktok_ads',
        accountName: 'A',
        key: 'abc',
        byUserId: 'u',
        at,
      }),
    )
    expect(conn(next, 'integration_tiktok_ads')?.keyHint).toBeNull()
  })

  it('disconnects a service, keeping the record so it can be connected again', () => {
    const next = leadsReducer(
      makeInitialLeadsState(),
      connectionDisconnected({ tenantId: T1, integrationId: 'integration_zillow' }),
    )
    expect(conn(next, 'integration_zillow')).toMatchObject({
      status: 'DISCONNECTED',
      lastError: null,
      keyHint: null,
    })
  })

  it('does nothing to disconnect a service that is not connected or belongs to another organization', () => {
    const before = makeInitialLeadsState()
    expect(
      leadsReducer(before, connectionDisconnected({ tenantId: T1, integrationId: 'integration_tiktok_ads' })),
    ).toEqual(before)
    expect(
      leadsReducer(
        before,
        connectionDisconnected({ tenantId: 'tenant_004', integrationId: 'integration_zillow' }),
      ),
    ).toEqual(before)
  })
})
