import { MOCK_NOW, formatDuration } from '@/features/super-admin/platform-control/shared/format'
import { crmOfUser, userName } from '@/features/super-admin/platform-control/shared/lookups'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { auditLogs } from '@/mocks/modules/compliance'
import { impersonationSessions } from '@/mocks/modules/users-roles-permissions'
import { extraLoginAsSessions } from '@/mocks/platform-control/login-as-sessions'
import type { LoginAsSession, LoginAsStatus } from '@/mocks/platform-control/types'

/** The name of the user a session was opened for. */
export const targetName = (session: LoginAsSession) => session.targetName ?? userName(session.targetUserId)

/** A Login As session that has run longer than this, in minutes, needs a second look. */
export const LONG_SESSION_MINUTES = 60
/** A session with this many actions or more needs a second look. */
export const MANY_ACTIONS = 15

/**
 * Login As sessions for each CRM: the generated impersonation sessions, each placed in the CRM of the
 * user it was opened for, plus the mock extras. Newest first. The two CRMs never share a record.
 */
export function buildLoginAsSessions(): Record<CrmModule, LoginAsSession[]> {
  const generated: LoginAsSession[] = impersonationSessions.map((session) => ({
    id: session.id,
    crm: crmOfUser(session.targetUserId),
    adminUserId: session.adminUserId,
    targetUserId: session.targetUserId,
    targetTenantId: session.targetTenantId,
    supportTicketId: session.supportTicketId ?? null,
    reason: session.reason,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    status: session.status === 'ACTIVE' ? 'ACTIVE' : 'ENDED',
    ipAddress: session.ipAddress,
    actionsPerformed: session.actionsPerformed,
    endedByUserId: null,
  }))
  const all = [...generated, ...extraLoginAsSessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  return Object.fromEntries(
    CRM_MODULES.map((crm) => [crm, all.filter((session) => session.crm === crm)]),
  ) as Record<CrmModule, LoginAsSession[]>
}

/** How long a session ran. An active session is measured up to the sample moment. */
export function sessionDurationSeconds(session: LoginAsSession, now = MOCK_NOW): number {
  const end = session.endedAt ? Date.parse(session.endedAt) : now
  return Math.max(0, Math.round((end - Date.parse(session.startedAt)) / 1000))
}

export const formatSessionDuration = (session: LoginAsSession) =>
  formatDuration(sessionDurationSeconds(session))

/** Why a session needs attention. Empty when it does not. */
export function attentionReasons(session: LoginAsSession, now = MOCK_NOW): string[] {
  const reasons: string[] = []
  if (!session.supportTicketId) reasons.push('No support ticket is linked')
  if (session.status === 'ACTIVE' && sessionDurationSeconds(session, now) > LONG_SESSION_MINUTES * 60) {
    reasons.push(`Active for more than ${LONG_SESSION_MINUTES} minutes`)
  }
  if (session.actionsPerformed >= MANY_ACTIONS)
    reasons.push(`${session.actionsPerformed} actions were performed`)
  if (session.status === 'TERMINATED') reasons.push('Ended early by an administrator')
  return reasons
}

export const needsAttention = (session: LoginAsSession, now = MOCK_NOW) =>
  attentionReasons(session, now).length > 0

export interface SessionSummary {
  active: number
  completed: number
  expired: number
  attention: number
}

/** Ended and terminated sessions both count as completed: the admin or the target user's session finished. */
export function summarizeSessions(sessions: readonly LoginAsSession[], now = MOCK_NOW): SessionSummary {
  return {
    active: sessions.filter((s) => s.status === 'ACTIVE').length,
    completed: sessions.filter((s) => s.status === 'ENDED' || s.status === 'TERMINATED').length,
    expired: sessions.filter((s) => s.status === 'EXPIRED').length,
    attention: sessions.filter((s) => needsAttention(s, now)).length,
  }
}

export interface TimelineEntry {
  id: string
  at: string
  title: string
  detail?: string
}

/**
 * What is known about a session, oldest first: its start, any audit records written during it, and how
 * it finished. Sessions with no audit records still show the start and the end.
 */
export function sessionTimeline(session: LoginAsSession): TimelineEntry[] {
  const entries: TimelineEntry[] = [
    { id: `${session.id}-start`, at: session.startedAt, title: 'Login As started', detail: session.reason },
  ]
  for (const log of auditLogs) {
    if (log.impersonationSessionId !== session.id) continue
    if (log.action === 'IMPERSONATION_STARTED' || log.action === 'IMPERSONATION_ENDED') continue
    entries.push({
      id: log.id,
      at: log.occurredAt,
      title: log.action
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/^./, (c) => c.toUpperCase()),
      detail: `${log.entityType} ${log.entityId}`,
    })
  }
  if (session.endedAt) {
    const label: Record<Exclude<LoginAsStatus, 'ACTIVE'>, string> = {
      ENDED: 'Login As ended',
      EXPIRED: 'Login As expired',
      TERMINATED: 'Login As ended by an administrator',
    }
    entries.push({
      id: `${session.id}-end`,
      at: session.endedAt,
      title: label[session.status as Exclude<LoginAsStatus, 'ACTIVE'>] ?? 'Login As ended',
    })
  }
  return entries.sort((a, b) => a.at.localeCompare(b.at))
}
