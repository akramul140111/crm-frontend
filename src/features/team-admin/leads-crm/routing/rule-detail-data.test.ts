import { describe, expect, it } from 'vitest'
import {
  conditionItems,
  memberLoads,
  placeOf,
  routedLeads,
} from '@/features/team-admin/leads-crm/routing/rule-detail-data'
import type { AssignmentRecord, LeadRecord } from '@/features/team-admin/leads-crm/types'

const lead = (id: string, patch: Partial<LeadRecord> = {}) =>
  ({
    id,
    contactName: 'Lead ' + id,
    status: 'NEW',
    sourceId: 'source_1',
    firstResponseMinutes: null,
    primaryAgentUserId: null,
    ...patch,
  }) as LeadRecord

const assignment = (id: string, leadId: string, ruleId: string | null, to: string, at: string) =>
  ({
    id,
    leadId,
    tenantId: 't1',
    fromUserId: null,
    toUserId: to,
    method: 'ROUND_ROBIN',
    routingRuleId: ruleId,
    assignedAt: at,
  }) as AssignmentRecord

describe('the leads a rule routed', () => {
  const leads = [lead('a'), lead('b', { status: 'CONVERTED', firstResponseMinutes: 4 }), lead('c')]
  const assignments = [
    assignment('1', 'a', 'r1', 'u1', '2026-10-01T10:00:00Z'),
    assignment('2', 'b', 'r1', 'u2', '2026-10-03T10:00:00Z'),
    assignment('3', 'c', 'r2', 'u1', '2026-10-05T10:00:00Z'),
    assignment('4', 'gone', 'r1', 'u1', '2026-10-06T10:00:00Z'),
    assignment('5', 'a', null, 'u1', '2026-10-07T10:00:00Z'),
  ]

  it('lists only that rule’s leads, newest first, with what became of them', () => {
    const out = routedLeads('r1', assignments, leads)
    expect(out.map((r) => r.leadId)).toEqual(['b', 'a'])
    expect(out[0]).toMatchObject({
      status: 'CONVERTED',
      firstResponseMinutes: 4,
      toUserId: 'u2',
      leadName: 'Lead b',
    })
  })

  it('leaves out an assignment whose lead is not in the list, and those no rule made', () => {
    expect(routedLeads('r1', assignments, leads).map((r) => r.assignmentId)).not.toContain('4')
    expect(routedLeads('r1', assignments, leads).map((r) => r.assignmentId)).not.toContain('5')
  })

  it('is empty for a rule that routed nothing or does not exist', () => {
    expect(routedLeads('r9', assignments, leads)).toEqual([])
    expect(routedLeads('r1', [], leads)).toEqual([])
    expect(routedLeads('r1', assignments, [])).toEqual([])
  })
})

describe('who a rule hands leads to', () => {
  const leads = [
    lead('a', { primaryAgentUserId: 'u1' }),
    lead('b', { primaryAgentUserId: 'u1', status: 'CONVERTED' }),
    lead('c', { primaryAgentUserId: 'u2', status: 'CONTACTED' }),
    lead('d', { primaryAgentUserId: null }),
  ]
  const routed = routedLeads(
    'r1',
    [
      assignment('1', 'a', 'r1', 'u1', '2026-10-01T10:00:00Z'),
      assignment('2', 'c', 'r1', 'u1', '2026-10-02T10:00:00Z'),
    ],
    leads,
  )

  it('counts what the rule gave each person and the open leads they own now', () => {
    expect(memberLoads({ id: 'r1', memberUserIds: ['u1', 'u2'] }, routed, leads)).toEqual([
      { userId: 'u1', routed: 2, open: 1 },
      { userId: 'u2', routed: 0, open: 1 },
    ])
  })

  it('has no one for a rule with no people', () => {
    expect(memberLoads({ id: 'r1', memberUserIds: [] }, routed, leads)).toEqual([])
  })

  it('counts a person with no leads as zero', () => {
    expect(memberLoads({ id: 'r1', memberUserIds: ['nobody'] }, routed, leads)).toEqual([
      { userId: 'nobody', routed: 0, open: 0 },
    ])
  })
})

describe('when a rule is used', () => {
  it('lists each condition as a label and a value, starting with who it applies to', () => {
    expect(
      conditionItems(
        {
          method: 'SPEED_TO_LEAD',
          conditions: { sourceCategories: ['API_INTAKE', 'PAID_ADS'], callWithinMinutes: 5 },
        },
        'Lending Team East',
      ),
    ).toEqual([
      { label: 'Applies to', value: 'Lending Team East' },
      { label: 'Sources', value: 'API intake, Paid ads' },
      { label: 'Call within', value: '5 minutes' },
    ])
  })

  it('names the overflow limit and the referral partner condition', () => {
    expect(
      conditionItems({ method: 'OVERFLOW', conditions: { maxOpenLeadsPerUser: 40 } }, 'Whole organization'),
    ).toContainEqual({
      label: 'Overflow above',
      value: '40 open leads each',
    })
    expect(
      conditionItems({ method: 'PARTNER_FIXED', conditions: { referralPartnerPresent: true } }, 'X'),
    ).toContainEqual({
      label: 'Referral partner',
      value: 'The lead comes from a referral partner',
    })
  })

  it('says every lead for a rule with no condition, and ignores empty source lists', () => {
    expect(conditionItems({ method: 'ROUND_ROBIN', conditions: {} }, 'T')).toEqual([
      { label: 'Applies to', value: 'T' },
      { label: 'Leads', value: 'Every lead' },
    ])
    expect(conditionItems({ method: 'ROUND_ROBIN', conditions: { sourceCategories: [] } }, 'T')).toHaveLength(
      2,
    )
  })
})

describe('the place of a rule in the order', () => {
  const ordered = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  it('is its number and the count of rules', () => {
    expect(placeOf('a', ordered)).toEqual({ position: 1, total: 3 })
    expect(placeOf('c', ordered)).toEqual({ position: 3, total: 3 })
  })
  it('is null for a rule that is not in the list', () => {
    expect(placeOf('z', ordered)).toBeNull()
    expect(placeOf('a', [])).toBeNull()
  })
})
