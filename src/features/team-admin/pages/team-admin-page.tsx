import { ConstructionIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { isScopedToCrm } from '@/features/super-admin/navigation/visibility'
import type { TeamAdminNavMatch } from '@/features/team-admin/navigation/nav-config'
import { LoanFilesPage } from '@/features/team-admin/leads-crm/loan-files/loan-files-page'
import { ListingsTransactionsPage } from '@/features/team-admin/leads-crm/listings/listings-transactions-page'
import { LeadRoutingPage } from '@/features/team-admin/leads-crm/routing/lead-routing-page'
import { LeadSourcesPage } from '@/features/team-admin/leads-crm/sources/lead-sources-page'
import { LeadsPage } from '@/features/team-admin/leads-crm/leads/leads-page'
import { AiDraftApprovalsPage } from '@/features/team-admin/communications/ai-drafts/ai-draft-approvals-page'
import {
  CallsScreen,
  EmailScreen,
  SmsScreen,
  TeamInboxScreen,
} from '@/features/team-admin/communications/channel-pages'
import {
  CampaignsScreen,
  CommunicationSettingsScreen,
  ConsentDncScreen,
  SequencesScreen,
  TemplatesScreen,
} from '@/features/team-admin/outreach/outreach-pages'
import { AnnouncementsMeetingsPage } from '@/features/team-admin/tasks/announcements-meetings-page'
import { TaskReportsPage } from '@/features/team-admin/tasks/task-reports-page'
import { AttendancePage } from '@/features/team-admin/attendance/attendance-page'
import { AttendanceReportsPage } from '@/features/team-admin/attendance/attendance-reports-page'
import { LeaveHolidaysPage } from '@/features/team-admin/attendance/leave-holidays-page'
import { PipelinesPage } from '@/features/team-admin/automation/pipelines-page'
import { LendersPage } from '@/features/team-admin/partners/lenders-page'
import { ReferralFeesPage } from '@/features/team-admin/partners/referral-fees-page'
import { ReferralPartnersPage } from '@/features/team-admin/partners/referral-partners-page'
import { SlaEscalationsPage } from '@/features/team-admin/automation/sla-escalations-page'
import { WorkflowsPage } from '@/features/team-admin/automation/workflows-page'
import { AiAgentPerformancePage } from '@/features/team-admin/reports/ai-agent-performance-page'
import { AuditLogsPage } from '@/features/team-admin/reports/audit-logs-page'
import { ReportsOverviewPage } from '@/features/team-admin/reports/reports-overview-page'
import { RevenueForecastPage } from '@/features/team-admin/reports/revenue-forecast-page'
import { TeamPerformancePage } from '@/features/team-admin/reports/team-performance-page'
import { BillingOverviewPage } from '@/features/team-admin/billing/billing-overview-page'
import { InvoicesPage } from '@/features/team-admin/billing/invoices-page'
import { PaymentMethodsPage } from '@/features/team-admin/billing/payment-methods-page'
import { PlanSeatsModulesPage } from '@/features/team-admin/billing/plan-seats-modules-page'
import { WalletCreditsPage } from '@/features/team-admin/billing/wallet-credits-page'
import { OrganizationPreferencesPage } from '@/features/team-admin/organization/organization-preferences-page'
import { OrganizationProfilePage } from '@/features/team-admin/organization/organization-profile-page'
import { SupportMessagesPage } from '@/features/team-admin/support/support-messages-page'
import { SupportTicketsPage } from '@/features/team-admin/support/support-tickets-page'
import { TasksPage } from '@/features/team-admin/tasks/tasks-page'
import { InvitationsPage } from '@/features/team-admin/people/invitations/invitations-page'
import { RolesPage } from '@/features/team-admin/people/roles/roles-page'
import { TeamsPage } from '@/features/team-admin/people/teams/teams-page'
import { UsersPage } from '@/features/team-admin/people/users/users-page'
import type { CrmModule } from '@/lib/crm-module'

/** The pages that are built, by their navigation path. Every other item in the navigation still shows the stand-in. */
const BUILT_PAGES: Record<string, () => React.JSX.Element> = {
  '/team-admin/leads': LeadsPage,
  '/team-admin/lead-routing': LeadRoutingPage,
  '/team-admin/lead-sources': LeadSourcesPage,
  '/team-admin/loan-files': LoanFilesPage,
  '/team-admin/listings-transactions': ListingsTransactionsPage,
  '/team-admin/team-inbox': TeamInboxScreen,
  '/team-admin/sms': SmsScreen,
  '/team-admin/email': EmailScreen,
  '/team-admin/calls': CallsScreen,
  '/team-admin/ai-draft-approvals': AiDraftApprovalsPage,
  '/team-admin/templates': TemplatesScreen,
  '/team-admin/follow-up-sequences': SequencesScreen,
  '/team-admin/campaigns': CampaignsScreen,
  '/team-admin/consent-dnc': ConsentDncScreen,
  '/team-admin/communication-settings': CommunicationSettingsScreen,
  '/team-admin/tasks': TasksPage,
  '/team-admin/pipelines': PipelinesPage,
  '/team-admin/referral-partners': ReferralPartnersPage,
  '/team-admin/referral-fees': ReferralFeesPage,
  '/team-admin/lenders': LendersPage,
  '/team-admin/attendance': AttendancePage,
  '/team-admin/leave-holidays': LeaveHolidaysPage,
  '/team-admin/attendance-reports': AttendanceReportsPage,
  '/team-admin/workflows': WorkflowsPage,
  '/team-admin/sla-escalations': SlaEscalationsPage,
  '/team-admin/task-reports': TaskReportsPage,
  '/team-admin/announcements-meetings': AnnouncementsMeetingsPage,
  '/team-admin/reports': ReportsOverviewPage,
  '/team-admin/team-performance': TeamPerformancePage,
  '/team-admin/revenue-forecast': RevenueForecastPage,
  '/team-admin/ai-agent-performance': AiAgentPerformancePage,
  '/team-admin/audit-logs': AuditLogsPage,
  '/team-admin/billing': BillingOverviewPage,
  '/team-admin/plan-seats-modules': PlanSeatsModulesPage,
  '/team-admin/wallet-credits': WalletCreditsPage,
  '/team-admin/invoices': InvoicesPage,
  '/team-admin/payment-methods': PaymentMethodsPage,
  '/team-admin/organization-profile': OrganizationProfilePage,
  '/team-admin/organization-preferences': OrganizationPreferencesPage,
  '/team-admin/support-tickets': SupportTicketsPage,
  '/team-admin/support-messages': SupportMessagesPage,
  '/team-admin/users': UsersPage,
  '/team-admin/teams-branches': TeamsPage,
  '/team-admin/roles-permissions': RolesPage,
  '/team-admin/invitations': InvitationsPage,
}

/**
 * Stand-in for a Team Admin page that is in the navigation but not built yet. Each page is built in its own step; until
 * then its link lands here instead of a 404. The Dashboard has no section, so it is shown under "Team Admin".
 */
export function TeamAdminPage({ group, item, crm }: TeamAdminNavMatch & { crm: CrmModule }) {
  const Built = BUILT_PAGES[item.href]
  if (Built) return <Built />

  const scope = isScopedToCrm(item) ? crmOption(crm).label : 'Both CRMs'
  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">
          {scope} · {group?.label ?? 'Team Admin'}
        </p>
        <h1>{item.label}</h1>
        <p className="text-muted-foreground">{item.description}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ConstructionIcon className="size-5" aria-hidden />
            This page is not built yet
          </CardTitle>
          <CardDescription>
            The navigation is ready. The page itself will be built in a later step.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="secondary">Planned</Badge>
          <span className="text-muted-foreground">Source: {item.source}</span>
        </CardContent>
      </Card>
    </div>
  )
}
