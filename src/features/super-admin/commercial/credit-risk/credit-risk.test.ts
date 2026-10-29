import { describe, expect, it } from 'vitest'
import {
  canEscalate,
  canReview,
  reviewers,
  riskTrend,
  summarizeRisk,
} from '@/features/super-admin/commercial/credit-risk/credit-risk'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')

describe('summarizeRisk', () => {
  it('counts records by level, pending reviews, escalations and auto-locks', () => {
    const s = summarizeRisk(mortgage.risks)
    expect(s.total).toBe(mortgage.risks.length)
    expect(s.high + s.medium + s.low).toBe(s.total)
    expect(s.pendingReviews).toBe(
      mortgage.risks.filter((r) => r.reviewStatus === 'OPEN' || r.reviewStatus === 'IN_REVIEW').length,
    )
    expect(s.escalated).toBe(mortgage.risks.filter((r) => r.reviewStatus === 'ESCALATED').length)
    expect(s.autoLocked).toBe(mortgage.risks.filter((r) => r.category === 'AUTO_LOCK').length)
    expect(s.high).toBeGreaterThan(0)
  })

  it('has separate figures for each CRM', () => {
    const m = summarizeRisk(mortgage.risks)
    const r = summarizeRisk(realtor.risks)
    expect(m.total).not.toBe(r.total)
    expect(m.high + m.medium + m.low + r.high + r.medium + r.low).toBe(
      mortgage.risks.length + realtor.risks.length,
    )
  })

  it('is all zero for no records', () => {
    expect(summarizeRisk([])).toEqual({
      total: 0,
      high: 0,
      medium: 0,
      low: 0,
      pendingReviews: 0,
      escalated: 0,
      autoLocked: 0,
    })
  })
})

describe('riskTrend', () => {
  it('counts the records detected in each month by level, oldest first', () => {
    const trend = riskTrend(mortgage.risks)
    expect(trend.map((t) => t.month)).toEqual([...trend.map((t) => t.month)].sort())
    expect(trend.reduce((sum, t) => sum + t.high + t.medium + t.low, 0)).toBe(mortgage.risks.length)
  })

  it('has no months for no records', () => {
    expect(riskTrend([])).toEqual([])
  })
})

describe('what can be done to a record', () => {
  const find = (status: string, assigned: boolean) =>
    mortgage.risks.find((r) => r.reviewStatus === status && (r.reviewerUserId !== null) === assigned)

  it('lets a record be reviewed only when it has a reviewer and is not reviewed yet', () => {
    expect(canReview(find('IN_REVIEW', true)!)).toBe(true)
    expect(canReview(find('OPEN', false)!)).toBe(false)
    expect(canReview(find('REVIEWED', true)!)).toBe(false)
  })

  it('lets a record be escalated until it is escalated or reviewed', () => {
    expect(canEscalate(find('OPEN', false)!)).toBe(true)
    expect(canEscalate(find('IN_REVIEW', true)!)).toBe(true)
    expect(canEscalate(find('ESCALATED', true)!)).toBe(false)
    expect(canEscalate(find('REVIEWED', true)!)).toBe(false)
  })
})

describe('reviewers', () => {
  it('are platform staff, not tenant users', () => {
    expect(reviewers.length).toBeGreaterThan(0)
    expect(reviewers.map((r) => r.id)).toEqual(expect.arrayContaining(['user_001', 'user_003']))
    expect(reviewers.every((r) => r.id.startsWith('user_') && r.name.length > 0)).toBe(true)
  })

  it('include every reviewer a record names', () => {
    const ids = new Set(reviewers.map((r) => r.id))
    for (const record of [...mortgage.risks, ...realtor.risks]) {
      if (record.reviewerUserId) expect(ids.has(record.reviewerUserId)).toBe(true)
    }
  })
})
