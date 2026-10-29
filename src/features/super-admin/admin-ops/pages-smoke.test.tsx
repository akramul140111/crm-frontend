import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AddOnsPage, OptionalModulesPage } from '@/features/super-admin/addons/module-pages'
import { AiCallFlowsPage } from '@/features/super-admin/ai-governance/ai-call-flows-page'
import { AiManagementPage } from '@/features/super-admin/ai-governance/ai-management-page'
import {
  BehavioralDataPage,
  MortgageDataPage,
  RealtorDataPage,
} from '@/features/super-admin/ai-governance/data-governance-page'
import { GovernanceOverviewPage } from '@/features/super-admin/ai-governance/governance-overview-page'
import { AiActivityLogsPage } from '@/features/super-admin/compliance/ai-activity-logs-page'
import { AuditLogsPage } from '@/features/super-admin/compliance/audit-logs-page'
import { AuditTrailPage } from '@/features/super-admin/compliance/audit-trail-page'
import { ComplianceCenterPage } from '@/features/super-admin/compliance/compliance-center-page'
import { ConsentVaultPage } from '@/features/super-admin/compliance/consent-vault-page'
import { DncOverridesPage } from '@/features/super-admin/compliance/dnc-overrides-page'
import { IntegrationsPage } from '@/features/super-admin/infrastructure/integrations-page'
import { PlatformSettingsPage } from '@/features/super-admin/infrastructure/settings-page'
import { SystemHealthPage } from '@/features/super-admin/infrastructure/system-health-page'
import { WebhooksPage } from '@/features/super-admin/infrastructure/webhooks-page'
import { EscalationsPage } from '@/features/super-admin/support/escalations-page'
import { SupportMessagesPage } from '@/features/super-admin/support/support-messages-page'
import { SupportTicketsPage } from '@/features/super-admin/support/support-tickets-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import type { CrmModule } from '@/lib/crm-module'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

type Case = { title: string; Page: ComponentType<{ crm: CrmModule }>; search?: string; noun?: string }

// The settings page has no search box, so it is checked separately.
const PAGES: Case[] = [
  { title: 'All Add-ons', Page: AddOnsPage, search: 'Search add-ons', noun: 'add-ons' },
  { title: 'All Optional Modules', Page: OptionalModulesPage, search: 'Search modules', noun: 'modules' },
  { title: 'AI Governance Overview', Page: GovernanceOverviewPage, search: 'Search alerts', noun: 'alerts' },
  { title: 'Behavioral Data', Page: BehavioralDataPage, search: 'Search data sets', noun: 'data sets' },
  { title: 'Mortgage Data', Page: MortgageDataPage, search: 'Search data sets', noun: 'mortgage data sets' },
  { title: 'Realtor Data', Page: RealtorDataPage, search: 'Search data sets', noun: 'real-estate data sets' },
  { title: 'AI Management', Page: AiManagementPage, search: 'Search models', noun: 'models' },
  { title: 'AI Call Flows', Page: AiCallFlowsPage, search: 'Search flows', noun: 'flows' },
  {
    title: 'Consent Vault',
    Page: ConsentVaultPage,
    search: 'Search consent records',
    noun: 'consent records',
  },
  { title: 'Compliance Center', Page: ComplianceCenterPage, search: 'Search findings', noun: 'findings' },
  { title: 'AI Activity Logs', Page: AiActivityLogsPage, search: 'Search AI activity', noun: 'AI events' },
  { title: 'Audit Trail', Page: AuditTrailPage, search: 'Search the audit trail', noun: 'audit events' },
  {
    title: 'DNC & Outreach Overrides',
    Page: DncOverridesPage,
    search: 'Search restrictions',
    noun: 'restrictions',
  },
  { title: 'Audit Logs', Page: AuditLogsPage, search: 'Search the audit logs', noun: 'logs' },
  { title: 'Support Tickets', Page: SupportTicketsPage, search: 'Search tickets', noun: 'tickets' },
  { title: 'Support Messages', Page: SupportMessagesPage, search: 'Search conversations' },
  { title: 'Escalations', Page: EscalationsPage, search: 'Search escalations', noun: 'escalations' },
  { title: 'System Health', Page: SystemHealthPage, search: 'Search services', noun: 'services' },
  { title: 'Integrations', Page: IntegrationsPage, search: 'Search integrations', noun: 'integrations' },
  { title: 'Webhooks', Page: WebhooksPage, search: 'Search webhooks', noun: 'webhooks' },
]

describe.each(['mortgage', 'realtor'] as const)(
  'the Add-ons, AI, Compliance, Support and Infrastructure pages in the %s CRM',
  (crm) => {
    it.each(PAGES)('$title opens with its title, the CRM and real content', ({ title, Page }) => {
      renderWithStore(<Page crm={crm} />)
      expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
      expect(screen.getAllByText(crm === 'mortgage' ? 'Mortgage CRM' : 'Realtor CRM').length).toBeGreaterThan(
        0,
      )
      expect(screen.queryByText('Coming soon')).not.toBeInTheDocument()
      expect(document.querySelectorAll('[data-slot="stat-card"]').length).toBeGreaterThan(0)
      expect(document.querySelector('table, ul[aria-label], ol[aria-label]')).not.toBeNull()
    })

    it('Settings opens with its documented settings', () => {
      renderWithStore(<PlatformSettingsPage crm={crm} />)
      expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
      expect(screen.getByRole('switch', { name: /MFA mandatory/ })).toBeInTheDocument()
    })
  },
)

describe('search shows an empty state in every list page', () => {
  it.each(PAGES.filter((p) => p.noun))('$title says when nothing matches', async ({ Page, search, noun }) => {
    const user = userEvent.setup()
    renderWithStore(<Page crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: search }), 'zzzz-nothing-matches')
    expect(await screen.findByText(`No ${noun} match`)).toBeInTheDocument()
  })

  it('Support Messages says when no conversation matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<SupportMessagesPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search conversations' }), 'zzzz-nothing-matches')
    expect(await screen.findByText('No conversations match')).toBeInTheDocument()
  })
})
