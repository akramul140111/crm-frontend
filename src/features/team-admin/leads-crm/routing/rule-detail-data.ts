import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { OPEN_LEAD_STATUSES, describeConditions } from '@/features/team-admin/leads-crm/leads-data'
import type { AssignmentRecord, LeadRecord, RoutingRule } from '@/features/team-admin/leads-crm/types'

/** A lead a rule handed to someone, with what has become of it. */
export interface RoutedLead {
  assignmentId: string
  leadId: string
  leadName: string
  toUserId: string
  assignedAt: string
  status: LeadRecord['status']
  sourceId: string
  firstResponseMinutes: number | null
}

/** The leads a rule routed, newest first. An assignment whose lead is not in the list is left out. */
export function routedLeads(
  ruleId: string,
  assignments: readonly AssignmentRecord[],
  allLeads: readonly LeadRecord[],
): RoutedLead[] {
  const byId = new Map(allLeads.map((l) => [l.id, l]))
  return assignments
    .filter((a) => a.routingRuleId === ruleId)
    .flatMap((a) => {
      const lead = byId.get(a.leadId)
      return lead
        ? [
            {
              assignmentId: a.id,
              leadId: lead.id,
              leadName: lead.contactName,
              toUserId: a.toUserId,
              assignedAt: a.assignedAt,
              status: lead.status,
              sourceId: lead.sourceId,
              firstResponseMinutes: lead.firstResponseMinutes,
            },
          ]
        : []
    })
    .sort((a, b) => Date.parse(b.assignedAt) - Date.parse(a.assignedAt))
}

/** One person a rule hands leads to: how many it gave them, and how many open leads they have now. */
export interface MemberLoad {
  userId: string
  /** Leads this rule gave them. */
  routed: number
  /** Open leads they own now, from every source. */
  open: number
}

export function memberLoads(
  rule: Pick<RoutingRule, 'id' | 'memberUserIds'>,
  routed: readonly RoutedLead[],
  leads: readonly LeadRecord[],
): MemberLoad[] {
  return rule.memberUserIds.map((userId) => ({
    userId,
    routed: routed.filter((r) => r.toUserId === userId).length,
    open: leads.filter((l) => l.primaryAgentUserId === userId && OPEN_LEAD_STATUSES.has(l.status)).length,
  }))
}

/** When the rule is used: each condition as a label and a value. A rule with none applies to every lead. */
export function conditionItems(
  rule: Pick<RoutingRule, 'method' | 'conditions'>,
  teamName: string,
): Array<{ label: string; value: string }> {
  const c = rule.conditions
  const items: Array<{ label: string; value: string }> = [{ label: 'Applies to', value: teamName }]
  if (Array.isArray(c.sourceCategories) && c.sourceCategories.length > 0) {
    items.push({
      label: 'Sources',
      value: (c.sourceCategories as string[]).map((s) => humanize(s)).join(', '),
    })
  }
  if (typeof c.callWithinMinutes === 'number') {
    items.push({ label: 'Call within', value: `${c.callWithinMinutes} minutes` })
  }
  if (typeof c.maxOpenLeadsPerUser === 'number') {
    items.push({ label: 'Overflow above', value: `${c.maxOpenLeadsPerUser} open leads each` })
  }
  if (c.referralPartnerPresent === true) {
    items.push({ label: 'Referral partner', value: 'The lead comes from a referral partner' })
  }
  if (items.length === 1) items.push({ label: 'Leads', value: describeConditions(rule) })
  return items
}

/** The place of a rule in the order it is tried in: its number and how many rules there are. Null when it is not in the list. */
export function placeOf(ruleId: string, ordered: readonly Pick<RoutingRule, 'id'>[]) {
  const index = ordered.findIndex((r) => r.id === ruleId)
  return index < 0 ? null : { position: index + 1, total: ordered.length }
}
