import { monthLabel, monthOf } from '@/features/super-admin/commercial/shared/format'
import { users } from '@/mocks/modules/users-roles-permissions'
import type { RiskLevel, RiskRecord } from '@/mocks/commercial/types'

export interface RiskSummary {
  total: number
  high: number
  medium: number
  low: number
  /** Records nobody has finished with: open, or being reviewed. */
  pendingReviews: number
  /** Records that were escalated. */
  escalated: number
  /** Records where the platform locked outgoing SMS and calls on its own. */
  autoLocked: number
}

export function summarizeRisk(records: readonly RiskRecord[]): RiskSummary {
  const level = (l: RiskLevel) => records.filter((r) => r.level === l).length
  return {
    total: records.length,
    high: level('HIGH'),
    medium: level('MEDIUM'),
    low: level('LOW'),
    pendingReviews: records.filter((r) => r.reviewStatus === 'OPEN' || r.reviewStatus === 'IN_REVIEW').length,
    escalated: records.filter((r) => r.reviewStatus === 'ESCALATED').length,
    autoLocked: records.filter((r) => r.category === 'AUTO_LOCK').length,
  }
}

/** Records detected in each month, by level, oldest month first. */
export function riskTrend(records: readonly RiskRecord[]) {
  const months = [...new Set(records.map((r) => monthOf(r.detectedAt)))].sort()
  return months.map((month) => {
    const inMonth = records.filter((r) => monthOf(r.detectedAt) === month)
    return {
      month,
      label: monthLabel(month),
      high: inMonth.filter((r) => r.level === 'HIGH').length,
      medium: inMonth.filter((r) => r.level === 'MEDIUM').length,
      low: inMonth.filter((r) => r.level === 'LOW').length,
    }
  })
}

const REVIEWER_ROLES = new Set(['role_super_admin', 'role_platform_accounting', 'role_platform_support'])

/** The platform staff who can be given a record to review. */
export const reviewers = users
  .filter((u) => !u.tenantId && REVIEWER_ROLES.has(u.roleId))
  .map((u) => ({ id: u.id, name: u.fullName }))

export const UNASSIGNED = 'UNASSIGNED'

/** Whether a record can be marked as reviewed: it has a reviewer and is not already reviewed. */
export const canReview = (record: RiskRecord) =>
  record.reviewStatus !== 'REVIEWED' && record.reviewerUserId !== null
export const canEscalate = (record: RiskRecord) =>
  record.reviewStatus !== 'ESCALATED' && record.reviewStatus !== 'REVIEWED'
