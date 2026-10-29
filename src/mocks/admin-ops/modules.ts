import activationsJson from '@/mocks/03-tenant-management/tenant-module-activations.json'
import subscriptionAddonsJson from '@/mocks/23-billing-finance/subscription-addons.json'
import { modules } from '@/mocks/modules/platform-administration'

export type ModuleKind = 'ADD_ON' | 'OPTIONAL' | 'CORE'
export type ModuleStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'INACTIVE'
export type ModuleCategory =
  | 'AI'
  | 'COMMUNICATION'
  | 'COMPLIANCE'
  | 'MARKETING'
  | 'DOCUMENTS'
  | 'LENDING'
  | 'PORTALS'
  | 'OPERATIONS'
  | 'CRM'
  | 'MARKETPLACE'

/** One module of the global module catalogue: an add-on, an optional module or a core module. */
export interface ModuleRow {
  id: string
  key: string
  name: string
  description: string
  kind: ModuleKind
  category: ModuleCategory
  status: ModuleStatus
  products: ('MORTGAGE' | 'REALTOR')[]
  /** How it is charged, worked out from the sample subscriptions: a monthly add-on fee, a usage cap, or included in the plan. */
  pricing: 'MONTHLY_FEE' | 'USAGE_CAP' | 'PLAN_INCLUDED'
  priceMonthly: number | null
  usageCapActions: number | null
  tenantsTotal: number
  tenantsViaPlan: number
  tenantsViaAddon: number
  tenantsTrial: number
  pdfReference: string
  updatedAt: string
  updatedByUserId: string
}

const DESCRIPTION: Record<string, [string, ModuleRow['category']]> = {
  module_ai_drafting: [
    'AI-drafted texts, emails and voicemail scripts that staff review before anything is sent, with next-step recommendations.',
    'AI',
  ],
  module_ai_nurture_bot: [
    'A bot that books appointments, qualifies leads and takes notes in follow-up conversations.',
    'AI',
  ],
  module_ai_voice: [
    'AI voice calls to leads, scheduled with approval and checked against call windows and consent.',
    'AI',
  ],
  module_customer_portals: [
    'Borrower, client and partner portals for status, documents and messages.',
    'PORTALS',
  ],
  module_direct_lender_layer: ['Enterprise extension for banks and direct lenders.', 'LENDING'],
  module_dnc_scrubber: ['Bulk scrubbing of lead lists against do-not-call lists.', 'COMPLIANCE'],
  module_email_marketing: [
    'Drip campaigns and newsletters with open, click and bounce reporting.',
    'MARKETING',
  ],
  module_esignature: ['E-signature requests and signers on loan and transaction documents.', 'DOCUMENTS'],
  module_hr_tracking: ['Tasks, attendance and HR tracking for the team.', 'OPERATIONS'],
  module_live_transfer: ['Hands a live call to an available agent.', 'COMMUNICATION'],
  module_marketing_tools: [
    'Marketing and social-media tools: campaigns, assets and keyword capture.',
    'MARKETING',
  ],
  module_mortgage_crm: ['The Mortgage CRM product: loans, processing and underwriting.', 'CRM'],
  module_outbound_dialing: ['Click-to-call and outbound dialing from the CRM.', 'COMMUNICATION'],
  module_realtor_crm: ['The Realtor CRM product: listings, buyers and sellers.', 'CRM'],
  module_screen_share: [
    'Lets staff view or control a customer screen during a session, with consent.',
    'COMMUNICATION',
  ],
  module_team_communication: ['Team chat, announcements and meetings.', 'COMMUNICATION'],
  module_vendor_marketplace: ['Vendor and service marketplace for referrals.', 'MARKETPLACE'],
}

const kindOf = (category: string): ModuleKind =>
  category === 'ADD_ON' ? 'ADD_ON' : category === 'OPTIONAL' ? 'OPTIONAL' : 'CORE'

function build(): ModuleRow[] {
  return modules.map((m) => {
    const acts = activationsJson.filter((a) => a.moduleId === m.id)
    const priced = subscriptionAddonsJson.filter(
      (a) => a.moduleId === m.id && a.priceMonthly > 0 && a.status === 'ACTIVE',
    )
    const price = priced.length
      ? Math.round(priced.reduce((s, a) => s + a.priceMonthly, 0) / priced.length)
      : null
    const cap = m.defaultUsageCap?.value ?? null
    const [description, category] = DESCRIPTION[m.id] ?? [m.name, 'OPERATIONS' as const]
    return {
      id: m.id,
      key: m.key,
      name: m.name,
      description,
      kind: kindOf(m.category),
      category,
      status: m.globalStatus as ModuleStatus,
      products: m.verticals
        .filter((v): v is 'MORTGAGE' | 'REALTOR' => v === 'MORTGAGE' || v === 'REALTOR')
        .sort(),
      pricing: price !== null ? 'MONTHLY_FEE' : cap !== null ? 'USAGE_CAP' : 'PLAN_INCLUDED',
      priceMonthly: price,
      usageCapActions: cap,
      tenantsTotal: acts.length,
      tenantsViaPlan: acts.filter((a) => a.source === 'PLAN').length,
      tenantsViaAddon: acts.filter((a) => a.source === 'ADD_ON').length,
      tenantsTrial: acts.filter((a) => a.status === 'TRIAL').length,
      pdfReference: m.pdfReference,
      updatedAt: m.updatedAt,
      updatedByUserId: m.updatedByUserId,
    }
  })
}

/** The global module catalogue as rows: the sample modules joined with the tenants that have them. */
export const moduleRows: readonly ModuleRow[] = build()
export const addOnRows: readonly ModuleRow[] = moduleRows.filter((m) => m.kind === 'ADD_ON')
export const optionalModuleRows: readonly ModuleRow[] = moduleRows.filter((m) => m.kind !== 'ADD_ON')
