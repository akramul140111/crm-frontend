import { MOCK_NOW, humanize } from '@/features/super-admin/platform-control/shared/format'
import { formatMinutes, formatMoney } from '@/features/team-admin/dashboard/dashboard-data'
import type { CrmModule } from '@/lib/crm-module'
import { appointments } from '@/mocks/modules/communication'
import { auditLogs } from '@/mocks/modules/compliance'
import { attendanceRecords } from '@/mocks/modules/hr-team-communication'
import {
  contacts,
  leadActivities,
  leadAssignments,
  leadCollaborators,
  leadSources,
  leads,
} from '@/mocks/modules/lead-management'
import { mortgageLoans } from '@/mocks/modules/mortgage-crm'
import { transactions } from '@/mocks/modules/offers-transactions'
import { pipelineStages } from '@/mocks/modules/pipeline-workflow'
import { tasks } from '@/mocks/modules/task-management'
import { teamMemberships, userSessions } from '@/mocks/modules/users-roles-permissions'

/**
 * What the user profile page shows about one person, worked out from the sample data for one organization and one CRM.
 * Everything is scoped by `tenantId`, so a Team Admin never reads another organization's records. "Now" is the moment the
 * sample data was taken, so the page reads the same on the server and in the browser.
 */

const DAY = 24 * 3600 * 1000

const OPEN_LEAD_STATUSES = new Set(['NEW', 'CONTACTED', 'QUALIFIED', 'APPOINTMENT_SET', 'NURTURE'])
const DONE_TASK_STATUSES = new Set(['COMPLETED', 'CANCELLED'])
const UPCOMING_APPOINTMENT_STATUSES = new Set(['SCHEDULED', 'CONFIRMED'])
const WORKED_DAY_STATUSES = new Set(['PRESENT', 'LATE', 'REMOTE', 'HALF_DAY', 'BACK_FROM_BREAK', 'ON_BREAK'])

const VERTICAL: Record<CrmModule, string> = { mortgage: 'MORTGAGE', realtor: 'REALTOR' }

/** How a figure moved against the 30 days before. `good` says whether that move is the better direction. */
export interface Trend {
  /** Percent change, or null when there was nothing before to compare with. */
  pct: number | null
  direction: 'up' | 'down' | 'flat'
  good: boolean | null
}

/**
 * Compares a figure with the same figure for the 30 days before. A rise is good unless `lowerIsBetter` (a response time).
 * With nothing before, there is no percentage: the figure is "new" if it is above zero.
 */
export function trendOf(current: number, previous: number, lowerIsBetter = false): Trend {
  if (previous === 0) {
    return { pct: null, direction: current > 0 ? 'up' : 'flat', good: current > 0 ? !lowerIsBetter : null }
  }
  const pct = Math.round(((current - previous) / previous) * 1000) / 10
  if (pct === 0) return { pct: 0, direction: 'flat', good: null }
  const direction = pct > 0 ? 'up' : 'down'
  return { pct, direction, good: lowerIsBetter ? direction === 'down' : direction === 'up' }
}

export interface ProfileKpi {
  id: string
  label: string
  value: string
  hint: string
  trend: Trend | null
}

/**
 * Whose leads a list shows. A person who owns leads sees those. Someone who owns none (an administrator, a processor, an
 * assistant) sees the leads they support, else their team's, else the organization's, so the list is never empty while the
 * CRM has leads; `relation` on each row says why it is there.
 */
export type LeadsScope = 'OWNED' | 'INVOLVED' | 'TEAM' | 'ORGANIZATION'

/** Why an assignment is listed for this person. */
export type AssignmentsScope = 'ASSIGNED' | 'HANDLED' | 'LEADS' | 'ORGANIZATION'

export const LEAD_RELATION = {
  OWNER: 'Owner',
  COLLABORATOR: 'Collaborator',
  TASK: 'Has a task on it',
  TEAM: 'Their team’s lead',
  ORGANIZATION: 'Organization lead',
} as const

export const ASSIGNMENT_RELATION = {
  ASSIGNED: 'Assigned to them',
  HANDED_OVER: 'Handed over by them',
  ROUTED_BY: 'Routed by them',
  ON_LEAD: 'On a lead they support',
  ORGANIZATION: 'Routed in the organization',
} as const

export interface AssignmentRow {
  id: string
  /** Who the lead went to. */
  toUserId: string
  relation: string
  contact: string
  leadType: string
  value: number | null
  source: string
  assignedAt: string
  method: string
}

export interface PipelineLeadRow {
  id: string
  /** The agent who owns the lead. */
  ownerUserId: string | null
  relation: string
  contact: string
  stage: string
  status: string
  temperature: string
  value: number | null
  source: string
  daysInStage: number
  lastContactedAt: string | null
  nextFollowUpAt: string | null
  isStuck: boolean
}

export interface Workload {
  openTasks: number
  overdueTasks: number
  upcomingAppointments: number
  workedDays: number
  recordedDays: number
}

export type ActivityKind = 'SIGN_IN' | 'AUDIT' | 'LEAD'

export interface ActivityEntry {
  id: string
  kind: ActivityKind
  title: string
  detail: string
  at: string
}

export interface UserProfile {
  kpis: ProfileKpi[]
  /** The newest lead assignments, up to eight. */
  assignments: AssignmentRow[]
  assignmentsScope: AssignmentsScope
  /** The leads of the person in this CRM, except merged duplicates: the ones they own, else the ones they are part of. */
  leads: PipelineLeadRow[]
  leadsScope: LeadsScope
  workload: Workload
  /** Sign-ins, audit entries and lead activity of the user, newest first. */
  activity: ActivityEntry[]
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const average = (values: readonly number[]) => (values.length === 0 ? null : sum(values) / values.length)
const inWindow = (iso: string, from: number, to: number) => {
  const time = Date.parse(iso)
  return time >= from && time < to
}

const DEVICE_LABEL: Record<string, string> = {
  WEB: 'the web app',
  MOBILE_IOS: 'the iPhone app',
  MOBILE_ANDROID: 'the Android app',
}

const MFA_LABEL: Record<string, string> = {
  TOTP: 'Authenticator app',
  SMS_OTP: 'Text message code',
  EMAIL_OTP: 'Email code',
  WEBAUTHN: 'Security key',
}

const AUTH_LABEL: Record<string, string> = {
  PASSWORD: 'Password',
  SSO_OIDC: 'Single sign-on (OIDC)',
  SSO_SAML: 'Single sign-on (SAML)',
}

/** What changes while the app runs and is shown on a person's page: their tasks and their attendance. Left out, the sample is read. */
export interface ProfileLive {
  tasks?: ReadonlyArray<{
    tenantId: string
    assignedUserId: string | null
    status: string
    dueAt: string | null
  }>
  attendanceRecords?: ReadonlyArray<{ tenantId: string; userId: string; date: string; status: string }>
  /** The name of a stage as it is now; left out, the sample's is read. */
  stageName?: (stageId: string | null) => string
}

export function computeUserProfile(
  userId: string,
  tenantId: string,
  crm: CrmModule,
  now = MOCK_NOW,
  live: ProfileLive = {},
): UserProfile {
  const vertical = VERTICAL[crm]
  const year = new Date(now).getUTCFullYear()
  const last30 = now - 30 * DAY
  const previous30 = now - 60 * DAY

  const contactName = (id: string) => contacts.find((c) => c.id === id)?.fullName ?? 'Unknown contact'
  const sourceName = (id: string | null) => leadSources.find((s) => s.id === id)?.name ?? 'Unknown source'
  const stageName =
    live.stageName ?? ((id: string | null) => pipelineStages.find((s) => s.id === id)?.name ?? 'No stage')

  const mine = leads.filter(
    (l) =>
      l.tenantId === tenantId &&
      l.vertical === vertical &&
      l.primaryAgentUserId === userId &&
      l.status !== 'MERGED',
  )
  const open = mine.filter((l) => OPEN_LEAD_STATUSES.has(l.status))

  // Only assignments of this CRM's leads count, so a user who works in the other CRM shows nothing here.
  const crmLeadIds = new Set(
    leads.filter((l) => l.tenantId === tenantId && l.vertical === vertical).map((l) => l.id),
  )
  const assigned = leadAssignments.filter(
    (a) => a.tenantId === tenantId && a.toUserId === userId && crmLeadIds.has(a.leadId),
  )
  const assignedRecently = assigned.filter((a) => inWindow(a.assignedAt, last30, now + 1)).length
  const assignedBefore = assigned.filter((a) => inWindow(a.assignedAt, previous30, last30)).length

  // A closed deal is a funded loan for a loan officer, or a closed sale for an agent.
  const closed =
    crm === 'mortgage'
      ? mortgageLoans
          .filter(
            (l) =>
              l.tenantId === tenantId &&
              l.loanOfficerId === userId &&
              l.status === 'CLOSED' &&
              new Date(l.closedAt ?? l.updatedAt).getUTCFullYear() === year,
          )
          .map((l) => l.loanAmount)
      : transactions
          .filter(
            (t) =>
              t.tenantId === tenantId &&
              t.agentUserId === userId &&
              t.status === 'CLOSED' &&
              new Date(t.actualClosingDate ?? t.scheduledClosingDate).getUTCFullYear() === year,
          )
          .map((t) => t.salePrice)

  const responseOf = (items: typeof mine) =>
    average(items.flatMap((l) => (l.firstResponseMinutes == null ? [] : [l.firstResponseMinutes])))
  const responseNow = responseOf(mine.filter((l) => inWindow(l.createdAt, last30, now + 1)))
  const responseBefore = responseOf(mine.filter((l) => inWindow(l.createdAt, previous30, last30)))
  const responseAll = responseOf(mine)
  const answered = mine.filter((l) => l.firstResponseMinutes != null).length

  const kpis: ProfileKpi[] = [
    {
      id: 'active-leads',
      label: 'Active assigned leads',
      value: String(open.length),
      hint: `${assignedRecently} assigned in the last 30 days`,
      trend: trendOf(assignedRecently, assignedBefore),
    },
    {
      id: 'closed',
      label: `Closed deals in ${year}`,
      value: String(closed.length),
      hint:
        closed.length === 0
          ? 'No closed deals yet'
          : `${formatMoney(sum(closed))} ${crm === 'mortgage' ? 'funded' : 'in sales'}`,
      trend: null,
    },
    {
      id: 'pipeline',
      label: 'Pipeline value',
      value: formatMoney(sum(open.map((l) => l.estimatedValue ?? 0))),
      hint: `${formatMoney(sum(open.map((l) => l.estimatedRevenue ?? 0)))} expected revenue`,
      trend: null,
    },
    {
      id: 'response',
      label: 'Avg first response time',
      value: responseAll == null ? 'No data' : formatMinutes(responseAll),
      hint:
        answered === 0 ? 'No answered leads yet' : `Across ${answered} ${answered === 1 ? 'lead' : 'leads'}`,
      trend:
        responseNow != null && responseBefore != null ? trendOf(responseNow, responseBefore, true) : null,
    },
  ]

  const leadById = new Map(leads.filter((l) => crmLeadIds.has(l.id)).map((l) => [l.id, l]))

  // A person who owns no lead still works with leads: the ones they collaborate on or have tasks on, else their team's, else
  // the organization's. The lists below then say why each lead is there, instead of showing nothing.
  const crmLeads = leads.filter(
    (l) => l.tenantId === tenantId && l.vertical === vertical && l.status !== 'MERGED',
  )
  const collaborates = new Set(
    leadCollaborators.filter((c) => c.tenantId === tenantId && c.userId === userId).map((c) => c.leadId),
  )
  const hasTask = new Set(
    tasks
      .filter(
        (t) =>
          t.tenantId === tenantId &&
          t.assignedUserId === userId &&
          t.relatedEntityType === 'LEAD' &&
          t.relatedEntityId,
      )
      .map((t) => t.relatedEntityId as string),
  )
  const myTeams = new Set(
    teamMemberships.filter((m) => m.tenantId === tenantId && m.userId === userId).map((m) => m.teamId),
  )
  const involved = crmLeads.filter((l) => collaborates.has(l.id) || hasTask.has(l.id))
  const ofTeam = crmLeads.filter((l) => l.teamId !== null && myTeams.has(l.teamId))
  let leadsScope: LeadsScope = 'OWNED'
  let shown = mine
  if (mine.length === 0) {
    if (involved.length > 0) {
      leadsScope = 'INVOLVED'
      shown = involved
    } else if (ofTeam.length > 0) {
      leadsScope = 'TEAM'
      shown = ofTeam
    } else {
      leadsScope = 'ORGANIZATION'
      shown = crmLeads
    }
  }
  const relationOf = (l: (typeof mine)[number]): string =>
    leadsScope === 'OWNED'
      ? LEAD_RELATION.OWNER
      : leadsScope === 'INVOLVED'
        ? collaborates.has(l.id)
          ? LEAD_RELATION.COLLABORATOR
          : LEAD_RELATION.TASK
        : leadsScope === 'TEAM'
          ? LEAD_RELATION.TEAM
          : LEAD_RELATION.ORGANIZATION
  const shownIds = new Set(shown.map((l) => l.id))

  // Assignments: those to the person; else the ones they handed over or routed; else those on the leads listed; else the
  // organization's newest.
  const crmAssignments = leadAssignments.filter((a) => a.tenantId === tenantId && crmLeadIds.has(a.leadId))
  const handled = crmAssignments.filter((a) => a.fromUserId === userId || a.assignedByUserId === userId)
  const onLeads = crmAssignments.filter((a) => shownIds.has(a.leadId))
  let assignmentsScope: AssignmentsScope = 'ASSIGNED'
  let listed = assigned
  if (assigned.length === 0) {
    if (handled.length > 0) {
      assignmentsScope = 'HANDLED'
      listed = handled
    } else if (onLeads.length > 0) {
      assignmentsScope = 'LEADS'
      listed = onLeads
    } else {
      assignmentsScope = 'ORGANIZATION'
      listed = crmAssignments
    }
  }
  const assignmentRelation = (a: (typeof listed)[number]): string =>
    assignmentsScope === 'ASSIGNED'
      ? ASSIGNMENT_RELATION.ASSIGNED
      : assignmentsScope === 'HANDLED'
        ? a.fromUserId === userId
          ? ASSIGNMENT_RELATION.HANDED_OVER
          : ASSIGNMENT_RELATION.ROUTED_BY
        : assignmentsScope === 'LEADS'
          ? ASSIGNMENT_RELATION.ON_LEAD
          : ASSIGNMENT_RELATION.ORGANIZATION

  const assignments: AssignmentRow[] = listed
    .flatMap((a) => {
      const lead = leadById.get(a.leadId)
      if (!lead) return []
      return [
        {
          id: a.id,
          toUserId: a.toUserId,
          relation: assignmentRelation(a),
          contact: contactName(lead.contactId),
          leadType: humanize(lead.leadType),
          value: lead.estimatedValue ?? null,
          source: sourceName(lead.sourceId),
          assignedAt: a.assignedAt,
          method: humanize(a.method),
        },
      ]
    })
    .sort((a, b) => Date.parse(b.assignedAt) - Date.parse(a.assignedAt))
    .slice(0, 8)

  const pipeline: PipelineLeadRow[] = shown
    .map((l) => ({
      id: l.id,
      ownerUserId: l.primaryAgentUserId ?? null,
      relation: relationOf(l),
      contact: contactName(l.contactId),
      stage: stageName(l.stageId),
      status: l.status,
      temperature: l.temperature,
      value: l.estimatedValue ?? null,
      source: sourceName(l.sourceId),
      daysInStage: l.daysInStage,
      lastContactedAt: l.lastContactedAt,
      nextFollowUpAt: l.nextFollowUpAt,
      isStuck: l.isStuck,
    }))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))

  const myTasks = (live.tasks ?? tasks).filter((t) => t.tenantId === tenantId && t.assignedUserId === userId)
  const openTasks = myTasks.filter((t) => !DONE_TASK_STATUSES.has(t.status))
  const records = (live.attendanceRecords ?? attendanceRecords).filter(
    (r) => r.tenantId === tenantId && r.userId === userId && Date.parse(r.date) >= last30,
  )
  const workload: Workload = {
    openTasks: openTasks.length,
    overdueTasks: openTasks.filter((t) => t.dueAt && Date.parse(t.dueAt) < now).length,
    upcomingAppointments: appointments.filter(
      (a) =>
        a.tenantId === tenantId &&
        a.userId === userId &&
        UPCOMING_APPOINTMENT_STATUSES.has(a.status) &&
        Date.parse(a.scheduledStart) >= now,
    ).length,
    workedDays: records.filter((r) => WORKED_DAY_STATUSES.has(r.status)).length,
    recordedDays: records.length,
  }

  const activity: ActivityEntry[] = [
    ...userSessions
      .filter((s) => s.userId === userId && s.tenantId === tenantId)
      .map((s) => ({
        id: s.id,
        kind: 'SIGN_IN' as const,
        title: `Signed in on ${DEVICE_LABEL[s.device] ?? humanize(s.device)}`,
        detail: [
          AUTH_LABEL[s.authMethod] ?? humanize(s.authMethod),
          s.mfaMethod && s.mfaMethod !== 'NONE'
            ? `MFA: ${MFA_LABEL[s.mfaMethod] ?? humanize(s.mfaMethod)}`
            : 'No MFA',
          s.ipAddress,
          s.status === 'ACTIVE' ? 'Still signed in' : `Ended: ${humanize(s.endReason ?? s.status)}`,
        ].join(' · '),
        at: s.startedAt,
      })),
    ...auditLogs
      .filter((a) => a.tenantId === tenantId && a.actorUserId === userId)
      .map((a) => ({
        id: a.id,
        kind: 'AUDIT' as const,
        title: humanize(a.action),
        detail: `${humanize(a.entityType)} ${a.entityId}`,
        at: a.occurredAt,
      })),
    ...leadActivities
      .filter((a) => a.tenantId === tenantId && a.actorUserId === userId)
      .map((a) => ({
        id: a.id,
        kind: 'LEAD' as const,
        title: humanize(a.activityType),
        detail: a.summary,
        at: a.occurredAt,
      })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

  return { kpis, assignments, assignmentsScope, leads: pipeline, leadsScope, workload, activity }
}
