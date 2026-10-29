import {
  BadgeCheckIcon,
  Building2Icon,
  CreditCardIcon,
  FingerprintIcon,
  GitBranchIcon,
  HandshakeIcon,
  LandmarkIcon,
  LockKeyholeIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'

/**
 * Landing page copy. Everything here comes from the features PDF ("Features of Mortgage and Real
 * Estate CRM V2.pdf"): the section noted on each block is where to check it.
 */
export const CONTAINER = 'mx-auto w-full max-w-6xl px-4 md:px-6'

export const NAV_LINKS = [
  { label: 'Platform', href: '#platform' },
  { label: 'Capabilities', href: '#capabilities' },
  { label: 'CRMs', href: '#crms' },
  { label: 'Security', href: '#security' },
] as const

export interface Feature {
  title: string
  description: string
  icon: LucideIcon
}

/** The workspaces, from the three-tier admin architecture (1.2) and the role-specific layer (Layer 5). */
export const AREAS: readonly Feature[] = [
  {
    title: 'Super Admin',
    description:
      'Provision partners and tenants, switch CRM modules on and off, govern AI and compliance, and control billing across the whole platform.',
    icon: ShieldCheckIcon,
  },
  {
    title: 'White Label Partners',
    description:
      'Brand the product, create sub-tenants, set pricing tiers and collect payments with a built-in revenue share.',
    icon: HandshakeIcon,
  },
  {
    title: 'Team Admin',
    description:
      'Manage users and roles, route leads, and run templates and workflows for a team or a branch.',
    icon: UsersIcon,
  },
  {
    title: 'Mortgage & Realtor CRM',
    description:
      'Pipelines, loan processing, listings and transactions for loan officers, processors and agents.',
    icon: Building2Icon,
  },
]

/** Platform foundations (1.1, 1.3, 1.5, 1.6, 1.7). */
export const CAPABILITIES: readonly Feature[] = [
  {
    title: 'Role-based access',
    description:
      'Granular create, read, update and delete permissions, enforced in the API and the interface.',
    icon: BadgeCheckIcon,
  },
  {
    title: 'Tenant isolation',
    description: 'Every record is scoped to its tenant and team, so no user sees data outside their own.',
    icon: LockKeyholeIcon,
  },
  {
    title: 'Pipeline builder',
    description:
      'No-code, versioned pipelines for mortgage and real estate, with tasks that gate each stage.',
    icon: GitBranchIcon,
  },
  {
    title: 'Consent and compliance',
    description: 'A consent vault, call windows and do-not-call controls for every outreach channel.',
    icon: ScaleIcon,
  },
  {
    title: 'AI with guardrails',
    description:
      'Human review before AI-written outreach is sent, per-tenant AI controls and full decision logs.',
    icon: SparklesIcon,
  },
  {
    title: 'Billing and usage',
    description:
      'Stripe and Chargebee billing, invoices, a usage wallet and credit limits that protect spend.',
    icon: CreditCardIcon,
  },
]

export interface CrmShowcase {
  title: string
  description: string
  icon: LucideIcon
  stages: readonly string[]
}

/** The default pipeline stages out of the box (1.7 Pipeline Types & Module Separation). */
export const CRMS: readonly CrmShowcase[] = [
  {
    title: 'Mortgage CRM',
    description: 'From first inquiry to post-close nurture, with processing and underwriting built in.',
    icon: LandmarkIcon,
    stages: [
      'New Lead',
      'Pre-Qualification',
      'Application',
      'Processing',
      'Underwriting',
      'Conditional Approval',
      'Clear to Close',
      'Closed',
      'Post-Close Nurture',
    ],
  },
  {
    title: 'Realtor CRM',
    description: 'Buyers, sellers, showings and offers in one pipeline, through to past-client nurture.',
    icon: Building2Icon,
    stages: [
      'New Lead',
      'Contacted',
      'Appointment Set',
      'Active Buyer/Seller',
      'Under Contract',
      'Closed',
      'Past Client Nurture',
    ],
  },
]

/** Security and governance points (1.1, 1.6). */
export const SECURITY_POINTS: readonly Feature[] = [
  {
    title: 'MFA and IP restrictions',
    description: 'Multi-factor sign-in, session logging and IP-based access rules.',
    icon: FingerprintIcon,
  },
  {
    title: 'Immutable audit trail',
    description: 'Audit and financial logs are append-only: records are never edited or deleted.',
    icon: ScaleIcon,
  },
  {
    title: 'Logged impersonation',
    description: 'Every support login-as session is recorded with the admin, the user and the time.',
    icon: UsersIcon,
  },
]
