import { configureStore } from '@reduxjs/toolkit'
import { baseApi } from '@/redux/api/base-api'
import { adminOpsReducer } from '@/redux/admin-ops/admin-ops-slice'
import { communicationReducer } from '@/redux/communication/communication-slice'
import { commercialReducer } from '@/redux/commercial/commercial-slice'
import { pipelineBuilderReducer } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { tenantManagementReducer } from '@/redux/tenant-management/tenant-management-slice'
import { whiteLabelReducer } from '@/redux/white-label/white-label-slice'
import { callRoutingReducer } from '@/redux/platform-control/call-routing-slice'
import { directoryReducer } from '@/redux/platform-control/directory-slice'
import { impersonationReducer } from '@/redux/impersonation/impersonation-slice'
import { loginAsReducer } from '@/redux/platform-control/login-as-slice'
import { rateLimitsReducer } from '@/redux/platform-control/rate-limits-slice'
import { rulesPermissionsReducer } from '@/redux/platform-control/rules-permissions-slice'
import { actorReducer } from '@/redux/team-admin/actor-slice'
import { permissionGuard } from '@/redux/team-admin/permission-guard'
import { aiDraftsReducer } from '@/redux/team-admin/ai-drafts-slice'
import { attendanceReducer } from '@/redux/team-admin/attendance-slice'
import { automationReducer } from '@/redux/team-admin/automation-slice'
import { partnersReducer } from '@/redux/team-admin/partners-slice'
import { billingReducer } from '@/redux/team-admin/billing-slice'
import { organizationReducer } from '@/redux/team-admin/organization-slice'
import { reportsReducer } from '@/redux/team-admin/reports-slice'
import { supportReducer } from '@/redux/team-admin/support-slice'
import { callRulesReducer } from '@/redux/team-admin/call-rules-slice'
import { complianceReducer } from '@/redux/team-admin/compliance-slice'
import { recordsReducer } from '@/redux/team-admin/records-slice'
import { tasksReducer } from '@/redux/team-admin/tasks-slice'
import { teamCommsReducer } from '@/redux/team-admin/team-comms-slice'
import { leadsReducer } from '@/redux/team-admin/leads-slice'
import { peopleReducer } from '@/redux/team-admin/people-slice'
import { workspaceReducer } from '@/redux/workspace/workspace-slice'

/**
 * A factory, not a singleton: each render tree gets its own store, so state is never
 * shared between users on the server.
 */
export const makeStore = () =>
  configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      workspace: workspaceReducer,
      // Sample data for the Platform & Ecosystem Control pages. Kept in memory for the tab; never sent anywhere.
      directory: directoryReducer,
      rulesPermissions: rulesPermissionsReducer,
      rateLimits: rateLimitsReducer,
      loginAs: loginAsReducer,
      // The mock impersonation session of a Super Admin. In memory only: no real sign-in is switched.
      impersonation: impersonationReducer,
      callRouting: callRoutingReducer,
      // Sample data for the Commercial Management pages, kept per CRM. Never sent to a payment provider.
      commercial: commercialReducer,
      // Sample data for the Pipeline Builder pages (templates and pipelines), kept per CRM. Never sent anywhere.
      pipelineBuilder: pipelineBuilderReducer,
      // Sample data for the Tenants pages (tenants and applications), kept per CRM. Never sent anywhere.
      tenantManagement: tenantManagementReducer,
      // Sample data for the White Label Partners pages, kept per CRM. Never sent to a payment provider.
      whiteLabel: whiteLabelReducer,
      // Sample data for the Communication & Conversations pages, kept per CRM. No text, email or call is ever sent.
      communication: communicationReducer,
      // Local changes on the Add-ons, AI, Compliance, Support and Infrastructure pages. Never sent anywhere.
      adminOps: adminOpsReducer,
      // Sample users, teams, roles and invitations of the Team Admin pages, for every organization. Never sent anywhere.
      teamAdminPeople: peopleReducer,
      // Who is acting in the Team Admin area, so the store can refuse a change the role does not allow.
      teamAdminActor: actorReducer,
      // Sample leads, tags, routing rules and lead sources of the Team Admin Leads & CRM pages. Never sent anywhere.
      teamAdminLeads: leadsReducer,
      // The AI drafts waiting for a Team Admin to approve them, and their decisions. Nothing is sent.
      teamAdminAiDrafts: aiDraftsReducer,
      // The call windows and frequency caps of each organization. Nothing is sent or enforced anywhere else.
      teamAdminCallRules: callRulesReducer,
      // The tasks, schedules and task types of every organization. Nothing leaves the tab.
      teamAdminTasks: tasksReducer,
      // The announcements and meetings of every organization. Nothing is sent.
      teamAdminTeamComms: teamCommsReducer,
      // The automations, escalations, late-by limits, stage tasks and pipeline history of every organization. Nothing runs or is sent.
      teamAdminAutomation: automationReducer,
      // The attendance, corrections, leave and holidays of every organization. Nothing leaves the tab.
      teamAdminAttendance: attendanceReducer,
      // The referral partners, fees, lenders and submissions of every organization. Nothing is sent or paid.
      teamAdminPartners: partnersReducer,
      // The consent disclosure versions an organization added or changed in this tab. Nothing is sent anywhere.
      teamAdminCompliance: complianceReducer,
      // The loan files, listings, offers and transactions made from a lead in this tab. Nothing is sent anywhere.
      teamAdminRecords: recordsReducer,
      // The production goals, saved reports and session audit entries of every organization. Nothing leaves the tab.
      teamAdminReports: reportsReducer,
      teamAdminBilling: billingReducer,
      // The organization profile and AI preferences of every organization. Nothing leaves the tab.
      teamAdminOrganization: organizationReducer,
      // The support tickets of every organization and the conversation on each. Nothing is sent.
      teamAdminSupport: supportReducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(permissionGuard, baseApi.middleware),
    devTools: process.env.NODE_ENV !== 'production',
  })

export type AppStore = ReturnType<typeof makeStore>
export type RootState = ReturnType<AppStore['getState']>
export type AppDispatch = AppStore['dispatch']
