/**
 * Credit-risk records of each CRM product. In the features PDF (1.5 "Advance Credit & Risk Management") the
 * risk is a tenant using up its advance credit: alerts at 80, 95 and 100 percent of the limit, and at 100
 * percent an automatic lock of outgoing SMS and calls. This page follows that, and adds two records the
 * billing data supports (an overdue balance, a failed payment) as illustrative assumptions. Scores are
 * simulated: no scoring model, credit bureau or external risk engine is connected. Records carry no personal
 * or customer details, only a tenant and what it used or owes.
 */
import type { CrmModule } from '@/lib/crm-module'
import type { RiskCategory, RiskEvent, RiskLevel, RiskRecord, ReviewStatus } from '@/mocks/commercial/types'

interface Spec {
  seq: number
  tenantId: string
  category: RiskCategory
  usedPercent: number
  score: number
  level: RiskLevel
  indicators: string[]
  subject: string
  autoAction: string
  detectedAt: string
  reviewStatus: ReviewStatus
  reviewerUserId: string | null
  updatedAt: string
  events?: Array<Omit<RiskEvent, 'id'>>
}

function build(crm: CrmModule, specs: Spec[]): RiskRecord[] {
  return specs.map((spec) => {
    const id = `risk_${crm[0]}_${String(spec.seq).padStart(3, '0')}`
    const history: RiskEvent[] = [
      {
        id: `${id}_ev_0`,
        at: spec.detectedAt,
        actorUserId: null,
        type: 'DETECTED',
        note: 'Detected by the monitoring rules (sample data).',
      },
      ...(spec.events ?? []).map((event, index) => ({ ...event, id: `${id}_ev_${index + 1}` })),
    ]
    return {
      id,
      crm,
      tenantId: spec.tenantId,
      category: spec.category,
      usedPercent: spec.usedPercent,
      score: spec.score,
      level: spec.level,
      indicators: spec.indicators,
      subject: spec.subject,
      autoAction: spec.autoAction,
      detectedAt: spec.detectedAt,
      reviewStatus: spec.reviewStatus,
      reviewerUserId: spec.reviewerUserId,
      updatedAt: spec.updatedAt,
      history,
    }
  })
}

const LOCK = 'Outgoing SMS and calls were locked at 100% of the limit.'
const NOTIFY = 'Tenant admins were notified. Nothing was locked.'
const NONE = 'No automatic action.'

export const mortgageRiskRecords: RiskRecord[] = build('mortgage', [
  {
    seq: 1,
    tenantId: 'tenant_007',
    category: 'AUTO_LOCK',
    usedPercent: 100,
    score: 96,
    level: 'HIGH',
    indicators: [
      'SMS advance credit fully used (500 of 500)',
      'Alerts sent at 80%, 95% and 100%',
      'Account suspended for unpaid invoices',
    ],
    subject: 'SMS credit wallet (wallet_019)',
    autoAction: LOCK,
    detectedAt: '2026-10-08T04:00:00Z',
    reviewStatus: 'IN_REVIEW',
    reviewerUserId: 'user_003',
    updatedAt: '2026-10-09T10:30:00Z',
    events: [
      {
        at: '2026-10-09T10:30:00Z',
        actorUserId: 'user_001',
        type: 'ASSIGNED',
        note: 'Assigned to Dana Whitfield.',
      },
    ],
  },
  {
    seq: 2,
    tenantId: 'tenant_007',
    category: 'AUTO_LOCK',
    usedPercent: 100,
    score: 94,
    level: 'HIGH',
    indicators: ['Call-minute advance credit fully used (100 of 100)', 'Alerts sent at 80%, 95% and 100%'],
    subject: 'Call-minute wallet (wallet_020)',
    autoAction: LOCK,
    detectedAt: '2026-10-08T04:00:00Z',
    reviewStatus: 'IN_REVIEW',
    reviewerUserId: 'user_003',
    updatedAt: '2026-10-09T10:31:00Z',
    events: [
      {
        at: '2026-10-09T10:31:00Z',
        actorUserId: 'user_001',
        type: 'ASSIGNED',
        note: 'Assigned to Dana Whitfield.',
      },
    ],
  },
  {
    seq: 3,
    tenantId: 'tenant_007',
    category: 'OVERDUE_BALANCE',
    usedPercent: 0,
    score: 88,
    level: 'HIGH',
    indicators: ['Three invoices overdue in a row', 'Two failed retries on each invoice'],
    subject: 'Invoices of the last three months',
    autoAction: 'The subscription was suspended after the retries failed.',
    detectedAt: '2026-10-12T06:00:00Z',
    reviewStatus: 'ESCALATED',
    reviewerUserId: 'user_002',
    updatedAt: '2026-10-14T15:00:00Z',
    events: [
      {
        at: '2026-10-14T15:00:00Z',
        actorUserId: 'user_002',
        type: 'ESCALATED',
        note: 'Escalated to the accounting team for collection.',
      },
    ],
  },
  {
    seq: 4,
    tenantId: 'tenant_006',
    category: 'CREDIT_LIMIT',
    usedPercent: 95,
    score: 82,
    level: 'HIGH',
    indicators: ['SMS advance credit 95% used (475 of 500)', 'Alert sent at 95%'],
    subject: 'SMS credit wallet (wallet_016)',
    autoAction: NOTIFY,
    detectedAt: '2026-10-16T04:00:00Z',
    reviewStatus: 'OPEN',
    reviewerUserId: null,
    updatedAt: '2026-10-16T04:00:00Z',
  },
  {
    seq: 5,
    tenantId: 'tenant_001',
    category: 'CREDIT_LIMIT',
    usedPercent: 80,
    score: 61,
    level: 'MEDIUM',
    indicators: ['Call-minute advance credit 80% used (160 of 200)', 'Alert sent at 80%'],
    subject: 'Call-minute wallet (wallet_002)',
    autoAction: NOTIFY,
    detectedAt: '2026-10-18T04:00:00Z',
    reviewStatus: 'OPEN',
    reviewerUserId: null,
    updatedAt: '2026-10-18T04:00:00Z',
  },
  {
    seq: 6,
    tenantId: 'tenant_004',
    category: 'OVERDUE_BALANCE',
    usedPercent: 0,
    score: 38,
    level: 'LOW',
    indicators: ['August invoice was paid in part: half is still owed'],
    subject: 'August invoice',
    autoAction: NONE,
    detectedAt: '2026-09-01T06:00:00Z',
    reviewStatus: 'REVIEWED',
    reviewerUserId: 'user_002',
    updatedAt: '2026-09-04T11:00:00Z',
    events: [
      {
        at: '2026-09-04T11:00:00Z',
        actorUserId: 'user_002',
        type: 'NOTE',
        note: 'Tenant confirmed the rest will arrive with the October payment.',
      },
      {
        at: '2026-09-04T11:05:00Z',
        actorUserId: 'user_002',
        type: 'REVIEWED',
        note: 'Reviewed. No action needed.',
      },
    ],
  },
  {
    seq: 7,
    tenantId: 'tenant_001',
    category: 'FAILED_PAYMENT',
    usedPercent: 0,
    score: 24,
    level: 'LOW',
    indicators: ['April charge declined once, then paid on the retry'],
    subject: 'April invoice',
    autoAction: NONE,
    detectedAt: '2026-04-01T06:05:00Z',
    reviewStatus: 'REVIEWED',
    reviewerUserId: 'user_003',
    updatedAt: '2026-04-06T09:00:00Z',
    events: [
      {
        at: '2026-04-06T09:00:00Z',
        actorUserId: 'user_003',
        type: 'REVIEWED',
        note: 'Paid after the retry.',
      },
    ],
  },
  {
    seq: 8,
    tenantId: 'tenant_006',
    category: 'FAILED_PAYMENT',
    usedPercent: 0,
    score: 27,
    level: 'LOW',
    indicators: ['March charge declined once, then paid on the retry'],
    subject: 'March invoice',
    autoAction: NONE,
    detectedAt: '2026-03-01T06:05:00Z',
    reviewStatus: 'REVIEWED',
    reviewerUserId: 'user_003',
    updatedAt: '2026-03-05T09:00:00Z',
    events: [
      {
        at: '2026-03-05T09:00:00Z',
        actorUserId: 'user_003',
        type: 'REVIEWED',
        note: 'Paid after the retry.',
      },
    ],
  },
  {
    seq: 9,
    tenantId: 'tenant_003',
    category: 'CREDIT_LIMIT',
    usedPercent: 62,
    score: 31,
    level: 'LOW',
    indicators: ['AI token advance credit 62% used', 'Below the first alert level'],
    subject: 'AI token wallet',
    autoAction: NONE,
    detectedAt: '2026-10-15T04:00:00Z',
    reviewStatus: 'OPEN',
    reviewerUserId: null,
    updatedAt: '2026-10-15T04:00:00Z',
  },
])

export const realtorRiskRecords: RiskRecord[] = build('realtor', [
  {
    seq: 1,
    tenantId: 'tenant_004',
    category: 'OVERDUE_BALANCE',
    usedPercent: 0,
    score: 66,
    level: 'MEDIUM',
    indicators: ['September invoice is overdue', 'Both retries failed'],
    subject: 'September invoice',
    autoAction: NONE,
    detectedAt: '2026-09-26T06:00:00Z',
    reviewStatus: 'OPEN',
    reviewerUserId: null,
    updatedAt: '2026-09-26T06:00:00Z',
  },
  {
    seq: 2,
    tenantId: 'tenant_002',
    category: 'CREDIT_LIMIT',
    usedPercent: 84,
    score: 58,
    level: 'MEDIUM',
    indicators: ['SMS advance credit 84% used', 'Alert sent at 80%'],
    subject: 'SMS credit wallet',
    autoAction: NOTIFY,
    detectedAt: '2026-10-11T04:00:00Z',
    reviewStatus: 'IN_REVIEW',
    reviewerUserId: 'user_007',
    updatedAt: '2026-10-12T09:00:00Z',
    events: [
      {
        at: '2026-10-12T09:00:00Z',
        actorUserId: 'user_001',
        type: 'ASSIGNED',
        note: 'Assigned to Kenji Morales.',
      },
    ],
  },
  {
    seq: 3,
    tenantId: 'tenant_002',
    category: 'FAILED_PAYMENT',
    usedPercent: 0,
    score: 22,
    level: 'LOW',
    indicators: ['June charge declined once, then paid on the retry'],
    subject: 'June invoice',
    autoAction: NONE,
    detectedAt: '2026-06-01T06:05:00Z',
    reviewStatus: 'REVIEWED',
    reviewerUserId: 'user_003',
    updatedAt: '2026-06-05T09:00:00Z',
    events: [
      {
        at: '2026-06-05T09:00:00Z',
        actorUserId: 'user_003',
        type: 'REVIEWED',
        note: 'Paid after the retry.',
      },
    ],
  },
  {
    seq: 4,
    tenantId: 'tenant_005',
    category: 'CREDIT_LIMIT',
    usedPercent: 97,
    score: 90,
    level: 'HIGH',
    indicators: ['Trial SMS allocation 97% used in 19 days', 'Alerts sent at 80% and 95%'],
    subject: 'SMS credit wallet (trial)',
    autoAction: NOTIFY,
    detectedAt: '2026-10-19T04:00:00Z',
    reviewStatus: 'ESCALATED',
    reviewerUserId: 'user_002',
    updatedAt: '2026-10-19T14:00:00Z',
    events: [
      {
        at: '2026-10-19T14:00:00Z',
        actorUserId: 'user_002',
        type: 'ESCALATED',
        note: 'Escalated to Sales to talk about converting the trial.',
      },
    ],
  },
  {
    seq: 5,
    tenantId: 'tenant_005',
    category: 'CREDIT_LIMIT',
    usedPercent: 66,
    score: 29,
    level: 'LOW',
    indicators: ['AI token allocation 66% used'],
    subject: 'AI token wallet (trial)',
    autoAction: NONE,
    detectedAt: '2026-10-17T04:00:00Z',
    reviewStatus: 'OPEN',
    reviewerUserId: null,
    updatedAt: '2026-10-17T04:00:00Z',
  },
  {
    seq: 6,
    tenantId: 'tenant_004',
    category: 'AUTO_LOCK',
    usedPercent: 100,
    score: 92,
    level: 'HIGH',
    indicators: ['Call-minute advance credit fully used', 'Outbound dialing license suspended'],
    subject: 'Call-minute wallet',
    autoAction: LOCK,
    detectedAt: '2026-09-21T04:00:00Z',
    reviewStatus: 'IN_REVIEW',
    reviewerUserId: 'user_003',
    updatedAt: '2026-09-22T10:00:00Z',
    events: [
      {
        at: '2026-09-22T10:00:00Z',
        actorUserId: 'user_001',
        type: 'ASSIGNED',
        note: 'Assigned to Dana Whitfield.',
      },
    ],
  },
  {
    seq: 7,
    tenantId: 'tenant_002',
    category: 'CREDIT_LIMIT',
    usedPercent: 51,
    score: 18,
    level: 'LOW',
    indicators: ['Call-minute allocation 51% used'],
    subject: 'Call-minute wallet',
    autoAction: NONE,
    detectedAt: '2026-10-10T04:00:00Z',
    reviewStatus: 'REVIEWED',
    reviewerUserId: 'user_003',
    updatedAt: '2026-10-11T09:00:00Z',
    events: [
      {
        at: '2026-10-11T09:00:00Z',
        actorUserId: 'user_003',
        type: 'REVIEWED',
        note: 'Normal usage for the plan.',
      },
    ],
  },
])
