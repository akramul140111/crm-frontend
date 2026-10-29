/**
 * Licenses of each CRM product. A seat license is the right to use one product with a number of seats; the
 * seat counts come from the generated seat allocations (`04-users-roles-permissions/seat-allocations.json`),
 * one per tenant and product. A module license is the right to use one add-on module. The features PDF only
 * says that access is license-based; the terms and dates here are illustrative assumptions. A license has
 * its own status and is not the same as the subscription it belongs to: a subscription can be active while a
 * license has expired, and the other way round.
 */
import { planIdOf } from '@/mocks/commercial/plans'
import type { License, LicenseEvent } from '@/mocks/commercial/types'
import type { CrmModule } from '@/lib/crm-module'
import { seatAllocations } from '@/mocks/modules/users-roles-permissions'

const issued = (id: string, at: string, note = 'License issued.'): LicenseEvent => ({
  id: `${id}_ev_issued`,
  at: `${at}T15:00:00Z`,
  type: 'ISSUED',
  note,
})

const seats = (crm: CrmModule, tenantId: string) => {
  const allocation = seatAllocations.find(
    (s) => s.tenantId === tenantId && s.licenseType === crm.toUpperCase(),
  )
  return { purchased: allocation?.seatsPurchased ?? 0, assigned: allocation?.seatsAssigned ?? 0 }
}

interface Spec {
  seq: number
  name: string
  kind: 'SEAT' | 'MODULE'
  tenantId: string
  plan: string
  subscriptionId: string | null
  scope: string
  issuedOn: string
  expiresOn: string
  status: License['status']
  updatedAt: string
  events?: Array<Omit<LicenseEvent, 'id'>>
}

function build(crm: CrmModule, specs: Spec[]): License[] {
  return specs.map((spec) => {
    const id = `lic_${crm[0]}_${String(spec.seq).padStart(3, '0')}`
    const { purchased, assigned } =
      spec.kind === 'SEAT' ? seats(crm, spec.tenantId) : { purchased: null, assigned: null }
    return {
      id,
      crm,
      name: spec.name,
      kind: spec.kind,
      tenantId: spec.tenantId,
      planId: planIdOf(crm, spec.plan),
      subscriptionId: spec.subscriptionId,
      scope: spec.scope,
      issuedAt: `${spec.issuedOn}T15:00:00Z`,
      expiresAt: `${spec.expiresOn}T23:59:00Z`,
      seatsPurchased: purchased,
      seatsAssigned: assigned,
      status: spec.status,
      updatedAt: spec.updatedAt,
      history: [
        issued(id, spec.issuedOn),
        ...(spec.events ?? []).map((event, index) => ({ ...event, id: `${id}_ev_${index + 1}` })),
      ],
    }
  })
}

export const mortgageLicenses: License[] = build('mortgage', [
  {
    seq: 1,
    name: 'Mortgage CRM seat license',
    kind: 'SEAT',
    tenantId: 'tenant_001',
    plan: 'plan_platinum',
    subscriptionId: 'sub_m_001',
    scope: 'Whole tenant, all Mortgage CRM modules in the plan',
    issuedOn: '2025-10-01',
    expiresOn: '2026-12-31',
    status: 'ACTIVE',
    updatedAt: '2026-09-15T10:00:00Z',
    events: [{ at: '2026-09-15T10:00:00Z', type: 'SEATS_CHANGED', note: 'Seats raised to 16.' }],
  },
  {
    seq: 2,
    name: 'Mortgage CRM seat license',
    kind: 'SEAT',
    tenantId: 'tenant_003',
    plan: 'plan_enterprise',
    subscriptionId: 'sub_m_002',
    scope: 'Whole tenant, including the Direct Lender layer',
    issuedOn: '2025-11-20',
    expiresOn: '2026-11-19',
    status: 'ACTIVE',
    updatedAt: '2025-11-20T15:00:00Z',
  },
  {
    seq: 3,
    name: 'Mortgage CRM seat license',
    kind: 'SEAT',
    tenantId: 'tenant_004',
    plan: 'plan_gold',
    subscriptionId: 'sub_m_003',
    scope: 'Whole tenant, Mortgage CRM modules in the plan',
    issuedOn: '2026-01-15',
    expiresOn: '2027-01-14',
    status: 'ACTIVE',
    updatedAt: '2026-01-15T15:00:00Z',
  },
  {
    seq: 4,
    name: 'Mortgage CRM seat license (Gold)',
    kind: 'SEAT',
    tenantId: 'tenant_006',
    plan: 'plan_gold',
    subscriptionId: 'sub_m_004',
    scope: 'Whole tenant, Gold plan modules',
    issuedOn: '2025-11-01',
    expiresOn: '2026-06-30',
    status: 'EXPIRED',
    updatedAt: '2026-06-30T23:59:00Z',
    events: [{ at: '2026-06-30T23:59:00Z', type: 'EXPIRED', note: 'The Gold subscription was cancelled.' }],
  },
  {
    seq: 5,
    name: 'Mortgage CRM seat license (Bronze)',
    kind: 'SEAT',
    tenantId: 'tenant_006',
    plan: 'plan_bronze',
    subscriptionId: 'sub_m_005',
    scope: 'Whole tenant, Bronze plan modules',
    issuedOn: '2026-07-01',
    expiresOn: '2027-06-30',
    status: 'ACTIVE',
    updatedAt: '2026-07-01T15:00:00Z',
  },
  {
    seq: 6,
    name: 'Mortgage CRM seat license',
    kind: 'SEAT',
    tenantId: 'tenant_007',
    plan: 'plan_bronze',
    subscriptionId: 'sub_m_006',
    scope: 'Whole tenant, Bronze plan modules',
    issuedOn: '2026-03-01',
    expiresOn: '2027-02-28',
    status: 'SUSPENDED',
    updatedAt: '2026-10-06T04:00:00Z',
    events: [
      {
        at: '2026-10-06T04:00:00Z',
        type: 'SUSPENDED',
        note: 'Suspended with the tenant for unpaid invoices.',
      },
    ],
  },
  {
    seq: 7,
    name: 'Screen share module license',
    kind: 'MODULE',
    tenantId: 'tenant_001',
    plan: 'plan_platinum',
    subscriptionId: 'sub_m_001',
    scope: 'Screen share and client-granted control',
    issuedOn: '2026-03-01',
    expiresOn: '2027-02-28',
    status: 'ACTIVE',
    updatedAt: '2026-03-01T15:00:00Z',
  },
  {
    seq: 8,
    name: 'E-signature module license',
    kind: 'MODULE',
    tenantId: 'tenant_003',
    plan: 'plan_enterprise',
    subscriptionId: 'sub_m_002',
    scope: 'E-signature envelopes for loan documents',
    issuedOn: '2025-11-20',
    expiresOn: '2026-11-19',
    status: 'ACTIVE',
    updatedAt: '2025-11-20T15:00:00Z',
  },
  {
    seq: 9,
    name: 'AI voice module license (trial)',
    kind: 'MODULE',
    tenantId: 'tenant_004',
    plan: 'plan_gold',
    subscriptionId: 'sub_m_003',
    scope: 'AI voice calls, 30-day trial',
    issuedOn: '2026-09-01',
    expiresOn: '2026-09-30',
    status: 'EXPIRED',
    updatedAt: '2026-09-30T23:59:00Z',
    events: [{ at: '2026-09-30T23:59:00Z', type: 'EXPIRED', note: 'The trial ended and was not converted.' }],
  },
])

export const realtorLicenses: License[] = build('realtor', [
  {
    seq: 1,
    name: 'Realtor CRM seat license',
    kind: 'SEAT',
    tenantId: 'tenant_002',
    plan: 'plan_summit_gold_plus',
    subscriptionId: 'sub_r_001',
    scope: 'Whole tenant, Summit Gold Plus modules',
    issuedOn: '2025-12-01',
    expiresOn: '2026-11-30',
    status: 'ACTIVE',
    updatedAt: '2026-04-02T09:00:00Z',
    events: [{ at: '2026-04-02T09:00:00Z', type: 'SEATS_CHANGED', note: 'Seats raised to 10.' }],
  },
  {
    seq: 2,
    name: 'Realtor CRM seat license',
    kind: 'SEAT',
    tenantId: 'tenant_004',
    plan: 'plan_bronze',
    subscriptionId: 'sub_r_002',
    scope: 'Whole tenant, Bronze plan modules',
    issuedOn: '2026-01-15',
    expiresOn: '2027-01-14',
    status: 'ACTIVE',
    updatedAt: '2026-01-15T15:00:00Z',
  },
  {
    seq: 3,
    name: 'Realtor CRM seat license (trial)',
    kind: 'SEAT',
    tenantId: 'tenant_005',
    plan: 'plan_harbor_starter',
    subscriptionId: 'sub_r_003',
    scope: 'Whole tenant, 30-day trial',
    issuedOn: '2026-10-01',
    expiresOn: '2026-10-31',
    status: 'ACTIVE',
    updatedAt: '2026-10-01T15:00:00Z',
  },
  {
    seq: 4,
    name: 'Vendor marketplace module license',
    kind: 'MODULE',
    tenantId: 'tenant_002',
    plan: 'plan_summit_gold_plus',
    subscriptionId: 'sub_r_001',
    scope: 'Vendor directory and curated lists',
    issuedOn: '2025-12-01',
    expiresOn: '2026-11-30',
    status: 'ACTIVE',
    updatedAt: '2025-12-01T15:00:00Z',
  },
  {
    seq: 5,
    name: 'Email marketing module license',
    kind: 'MODULE',
    tenantId: 'tenant_002',
    plan: 'plan_summit_gold_plus',
    subscriptionId: 'sub_r_001',
    scope: 'Campaigns and templates',
    issuedOn: '2025-12-01',
    expiresOn: '2026-08-31',
    status: 'EXPIRED',
    updatedAt: '2026-08-31T23:59:00Z',
    events: [{ at: '2026-08-31T23:59:00Z', type: 'EXPIRED', note: 'Not renewed.' }],
  },
  {
    seq: 6,
    name: 'Outbound dialing module license',
    kind: 'MODULE',
    tenantId: 'tenant_004',
    plan: 'plan_bronze',
    subscriptionId: 'sub_r_002',
    scope: 'Outbound dialing from the CRM',
    issuedOn: '2026-05-01',
    expiresOn: '2027-04-30',
    status: 'SUSPENDED',
    updatedAt: '2026-09-20T12:00:00Z',
    events: [
      {
        at: '2026-09-20T12:00:00Z',
        type: 'SUSPENDED',
        note: 'Suspended while the September invoice is overdue.',
      },
    ],
  },
  {
    seq: 7,
    name: 'Customer portals module license',
    kind: 'MODULE',
    tenantId: 'tenant_005',
    plan: 'plan_harbor_starter',
    subscriptionId: 'sub_r_003',
    scope: 'Client portal for buyers and sellers',
    issuedOn: '2026-10-01',
    expiresOn: '2026-10-31',
    status: 'ACTIVE',
    updatedAt: '2026-10-01T15:00:00Z',
  },
])
