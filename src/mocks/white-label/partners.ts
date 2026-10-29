/**
 * The white-label partners of each CRM, kept apart. The generated partners (`02-white-label-reseller/resellers.json`)
 * are read once for each CRM they work in, as two separate records with the same id; the others are sample
 * additions that show every status. The platform share is the generated one (20 or 25 percent) for the
 * generated partners and an assumption for the rest (the PDF gives no number). Everything is made up.
 */
import type { CrmModule } from '@/lib/crm-module'
import { resellerPaymentGateways, resellers } from '@/mocks/modules/white-label-reseller'
import { users } from '@/mocks/modules/users-roles-permissions'
import type { GatewayStatus, Partner } from '@/mocks/white-label/types'

/** The id of the plan package of a generated partner in a CRM (the same ids the Commercial Plans page uses). */
const GENERATED_PACKAGE: Record<string, string | null> = {
  reseller_001: 'plan_summit_gold_plus',
  reseller_002: 'plan_harbor_starter',
  reseller_003: null,
}
const GENERATED_GATEWAY: Record<string, GatewayStatus> = {
  reseller_001: 'CONNECTED',
  reseller_002: 'CONNECTED',
  reseller_003: 'RESTRICTED',
}

function generated(crm: CrmModule, id: string): Partner {
  const source = resellers.find((r) => r.id === id)
  if (!source) throw new Error(`Unknown generated partner ${id}`)
  const admin = users.find((u) => u.resellerId === id && u.roleId === 'role_white_label_admin')
  const pkg = GENERATED_PACKAGE[id]
  return {
    id,
    crm,
    name: source.name,
    legalName: source.legalName,
    contactName: admin?.fullName ?? 'Not set',
    contactEmail: admin?.email ?? source.billingEmail,
    contactPhone: admin?.phone ?? '',
    billingEmail: source.billingEmail,
    supportEmail: source.supportEmail,
    status: source.status as Partner['status'],
    platformSharePercent: source.platformRevenueSharePercent,
    maxSubTenants: source.maxSubTenants,
    planId: pkg ? `${crm}_${pkg}` : null,
    gatewayStatus: GENERATED_GATEWAY[id] ?? 'CONNECTED',
    applicationId: null,
    provisionedByUserId: source.provisionedByUserId,
    createdAt: source.createdAt,
    suspendedAt: source.suspendedAt,
    suspensionReason: source.suspensionReason,
    updatedAt: source.suspendedAt ?? source.createdAt,
  }
}

const added = (
  fields: Partial<Partner> & Pick<Partner, 'id' | 'crm' | 'name' | 'contactName' | 'contactEmail' | 'status'>,
): Partner => {
  const slug = fields.name.toLowerCase().replace(/[^a-z0-9]+/g, '')
  return {
    legalName: `${fields.name} LLC (Mock)`,
    contactPhone: '',
    billingEmail: `billing@${slug}.example.com`,
    supportEmail: `support@${slug}.example.com`,
    platformSharePercent: 20,
    maxSubTenants: 10,
    planId: null,
    gatewayStatus: 'CONNECTED',
    applicationId: null,
    provisionedByUserId: 'user_001',
    createdAt: '2026-01-01T14:00:00Z',
    suspendedAt: null,
    suspensionReason: null,
    updatedAt: '2026-01-01T14:00:00Z',
    ...fields,
  }
}

const DAY = 86_400_000

/**
 * When a partner went live. The documentation gives no activation date, so it is the day its payment gateway was first
 * connected when the generated data has one, and otherwise a week after the partner was created. A pending partner is
 * not activated yet. A made-up date: the real one is set when a partner is activated.
 */
function withActivation(partners: Partner[]): Partner[] {
  return partners.map((partner) => {
    if (partner.status === 'PENDING') return { ...partner, activatedAt: null }
    const connected = resellerPaymentGateways
      .filter((g) => g.resellerId === partner.id && g.status === 'CONNECTED')
      .map((g) => g.connectedAt)
      .sort()[0]
    return {
      ...partner,
      activatedAt: connected ?? new Date(Date.parse(partner.createdAt) + 7 * DAY).toISOString(),
    }
  })
}

export const mortgagePartners: Partner[] = withActivation([
  generated('mortgage', 'reseller_001'),
  generated('mortgage', 'reseller_002'),
  added({
    id: 'partner_m_1',
    crm: 'mortgage',
    name: 'Cornerstone Broker Network',
    contactName: 'Leah Hartman',
    contactEmail: 'leah.hartman@cornerstonebroker.example.com',
    contactPhone: '+1-612-555-0192',
    status: 'ACTIVE',
    platformSharePercent: 20,
    maxSubTenants: 15,
    planId: 'mortgage_plan_cornerstone_standard',
    applicationId: 'wapp_m_001',
    createdAt: '2026-03-12T14:00:00Z',
    updatedAt: '2026-03-12T14:00:00Z',
  }),
  added({
    id: 'partner_m_2',
    crm: 'mortgage',
    name: 'Atlas Lender Services',
    contactName: 'Victor Okafor',
    contactEmail: 'victor.okafor@atlaslender.example.com',
    contactPhone: '+1-469-555-0133',
    status: 'ACTIVE',
    platformSharePercent: 25,
    maxSubTenants: 8,
    planId: 'mortgage_plan_atlas_starter',
    applicationId: 'wapp_m_002',
    createdAt: '2026-05-20T14:00:00Z',
    updatedAt: '2026-05-20T14:00:00Z',
  }),
  added({
    id: 'partner_m_3',
    crm: 'mortgage',
    name: 'Pacific Loan Technologies',
    contactName: 'Mira Tanaka',
    contactEmail: 'mira.tanaka@pacificloantech.example.com',
    contactPhone: '+1-206-555-0176',
    status: 'PENDING',
    platformSharePercent: 20,
    maxSubTenants: 10,
    planId: 'mortgage_plan_pacific_default',
    gatewayStatus: 'DISCONNECTED',
    applicationId: 'wapp_m_003',
    createdAt: '2026-10-09T14:00:00Z',
    updatedAt: '2026-10-09T14:00:00Z',
  }),
  added({
    id: 'partner_m_4',
    crm: 'mortgage',
    name: 'Ridgeline Mortgage Platforms',
    contactName: 'Curtis Beale',
    contactEmail: 'curtis.beale@ridgelinemortgage.example.com',
    contactPhone: '+1-801-555-0118',
    status: 'SUSPENDED',
    platformSharePercent: 20,
    maxSubTenants: 10,
    planId: 'mortgage_plan_ridgeline_standard',
    gatewayStatus: 'RESTRICTED',
    createdAt: '2026-02-03T14:00:00Z',
    suspendedAt: '2026-09-18T12:00:00Z',
    suspensionReason: 'Unpaid platform application fees for 60+ days (mock scenario)',
    updatedAt: '2026-09-18T12:00:00Z',
  }),
])

export const realtorPartners: Partner[] = withActivation([
  generated('realtor', 'reseller_001'),
  generated('realtor', 'reseller_002'),
  generated('realtor', 'reseller_003'),
  added({
    id: 'partner_r_1',
    crm: 'realtor',
    name: 'Homestead CRM Partners',
    contactName: 'Renee Dalton',
    contactEmail: 'renee.dalton@homesteadcrm.example.com',
    contactPhone: '+1-615-555-0144',
    status: 'ACTIVE',
    platformSharePercent: 20,
    maxSubTenants: 12,
    planId: 'realtor_plan_homestead_standard',
    applicationId: 'wapp_r_001',
    createdAt: '2026-04-06T14:00:00Z',
    updatedAt: '2026-04-06T14:00:00Z',
  }),
  added({
    id: 'partner_r_2',
    crm: 'realtor',
    name: 'Landmark Property Tech',
    contactName: 'Oscar Benitez',
    contactEmail: 'oscar.benitez@landmarkproptech.example.com',
    contactPhone: '+1-305-555-0127',
    status: 'ACTIVE',
    platformSharePercent: 25,
    maxSubTenants: 20,
    planId: 'realtor_plan_landmark_platinum_plus',
    applicationId: 'wapp_r_002',
    createdAt: '2026-06-15T14:00:00Z',
    updatedAt: '2026-06-15T14:00:00Z',
  }),
  added({
    id: 'partner_r_3',
    crm: 'realtor',
    name: 'Beacon Realty Software',
    contactName: 'Tamsin Reilly',
    contactEmail: 'tamsin.reilly@beaconrealtysoft.example.com',
    contactPhone: '+1-503-555-0162',
    status: 'PENDING',
    platformSharePercent: 20,
    maxSubTenants: 10,
    planId: 'realtor_plan_beacon_default',
    gatewayStatus: 'DISCONNECTED',
    applicationId: 'wapp_r_003',
    createdAt: '2026-10-12T14:00:00Z',
    updatedAt: '2026-10-12T14:00:00Z',
  }),
])
