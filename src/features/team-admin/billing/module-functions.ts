/** One thing a module lets the organization do. */
export interface ModuleFunction {
  name: string
  detail: string
}

/** A Team Admin page where the module's work shows, by its navigation path (the page opens under the CRM chosen). */
export interface ModulePageLink {
  label: string
  href: string
}

export interface ModuleGuide {
  functions: readonly ModuleFunction[]
  pages: readonly ModulePageLink[]
}

/**
 * What each module gives, for the module's own page. The functions are the parts of the module's description in the
 * global module catalogue (`src/mocks/admin-ops/modules.ts`, "the sample"), set out one by one, and the pages are the Team
 * Admin pages that already do that work. The documents give no longer feature list, so nothing else is claimed: a module
 * the sample describes in one line has one function here.
 */
export const MODULE_GUIDES: Record<string, ModuleGuide> = {
  module_ai_drafting: {
    functions: [
      {
        name: 'AI-drafted texts',
        detail: 'A draft of a text message for a lead, which staff review before it is sent.',
      },
      {
        name: 'AI-drafted emails',
        detail: 'A draft of an email for a lead, which staff review before it is sent.',
      },
      {
        name: 'AI-drafted voicemail scripts',
        detail: 'A script for a voicemail, which staff review before it is used.',
      },
      { name: 'Next-step recommendations', detail: 'A suggestion of what to do next with a lead.' },
    ],
    pages: [
      { label: 'AI Draft Approvals', href: '/team-admin/ai-draft-approvals' },
      { label: 'Organization Preferences', href: '/team-admin/organization-preferences' },
    ],
  },
  module_ai_nurture_bot: {
    functions: [
      { name: 'Booking appointments', detail: 'The bot books appointments in follow-up conversations.' },
      { name: 'Qualifying leads', detail: 'The bot asks the questions that tell whether a lead is ready.' },
      { name: 'Taking notes', detail: 'The bot writes notes of the follow-up conversation.' },
    ],
    pages: [
      { label: 'AI Draft Approvals', href: '/team-admin/ai-draft-approvals' },
      { label: 'Organization Preferences', href: '/team-admin/organization-preferences' },
    ],
  },
  module_ai_voice: {
    functions: [
      { name: 'AI voice calls to leads', detail: 'An AI voice calls a lead.' },
      { name: 'Scheduled with approval', detail: 'A call is scheduled and approved before it is made.' },
      {
        name: 'Call windows and consent',
        detail: 'Each call is checked against the allowed call hours and the lead’s consent.',
      },
    ],
    pages: [
      { label: 'AI Agent Performance', href: '/team-admin/ai-agent-performance' },
      { label: 'Organization Preferences', href: '/team-admin/organization-preferences' },
    ],
  },
  module_customer_portals: {
    functions: [
      {
        name: 'Borrower portal',
        detail: 'Borrowers see the status of their file, their documents and messages.',
      },
      { name: 'Client portal', detail: 'Clients see their status, documents and messages.' },
      { name: 'Partner portal', detail: 'Partners see status, documents and messages.' },
    ],
    pages: [],
  },
  module_direct_lender_layer: {
    functions: [
      {
        name: 'Bank and direct lender extension',
        detail:
          'An enterprise extension for banks and direct lenders. The documents give no list of its parts.',
      },
    ],
    pages: [{ label: 'Lenders', href: '/team-admin/lenders' }],
  },
  module_dnc_scrubber: {
    functions: [
      {
        name: 'Bulk scrubbing',
        detail: 'A whole lead list is checked against the do-not-call lists in one go.',
      },
    ],
    pages: [{ label: 'Consent & DNC', href: '/team-admin/consent-dnc' }],
  },
  module_email_marketing: {
    functions: [
      { name: 'Drip campaigns', detail: 'A series of emails sent over time.' },
      { name: 'Newsletters', detail: 'An email sent to a list of people.' },
      { name: 'Reporting', detail: 'Opens, clicks and bounces are reported for each campaign.' },
    ],
    pages: [{ label: 'Campaigns', href: '/team-admin/campaigns' }],
  },
  module_esignature: {
    functions: [
      { name: 'E-signature requests', detail: 'A document is sent to be signed online.' },
      { name: 'Signers', detail: 'The people who sign loan and transaction documents are tracked.' },
    ],
    pages: [],
  },
  module_hr_tracking: {
    functions: [
      { name: 'Tasks', detail: 'Tasks for the team, with owners, due dates and statuses.' },
      { name: 'Attendance', detail: 'Who clocked in and out, with breaks and hours worked.' },
      { name: 'HR tracking', detail: 'Leave and holidays of the team.' },
    ],
    pages: [
      { label: 'Tasks', href: '/team-admin/tasks' },
      { label: 'Attendance', href: '/team-admin/attendance' },
      { label: 'Leave & Holidays', href: '/team-admin/leave-holidays' },
    ],
  },
  module_live_transfer: {
    functions: [{ name: 'Live call transfer', detail: 'A live call is handed to an available agent.' }],
    pages: [{ label: 'Calls', href: '/team-admin/calls' }],
  },
  module_marketing_tools: {
    functions: [
      { name: 'Marketing campaigns', detail: 'Campaigns for marketing and social media.' },
      { name: 'Assets', detail: 'The images and files the campaigns use.' },
      { name: 'Keyword capture', detail: 'Leads are captured from keywords.' },
    ],
    pages: [{ label: 'Campaigns', href: '/team-admin/campaigns' }],
  },
  module_mortgage_crm: {
    functions: [
      { name: 'Loans', detail: 'Loan files for the Mortgage CRM.' },
      { name: 'Processing', detail: 'The work of processing a loan.' },
      { name: 'Underwriting', detail: 'The underwriting of a loan.' },
    ],
    pages: [{ label: 'Loan Files', href: '/team-admin/loan-files' }],
  },
  module_outbound_dialing: {
    functions: [
      { name: 'Click-to-call', detail: 'Call a lead with one click from the CRM.' },
      { name: 'Outbound dialing', detail: 'Make outbound calls from the CRM.' },
    ],
    pages: [{ label: 'Calls', href: '/team-admin/calls' }],
  },
  module_realtor_crm: {
    functions: [
      { name: 'Listings', detail: 'The listings of the Realtor CRM.' },
      { name: 'Buyers and sellers', detail: 'The buyers and sellers the team works with.' },
    ],
    pages: [{ label: 'Listings & Transactions', href: '/team-admin/listings-transactions' }],
  },
  module_screen_share: {
    functions: [
      { name: 'View a customer screen', detail: 'Staff see the customer’s screen during a session.' },
      { name: 'Control a customer screen', detail: 'Staff take control of the customer’s screen.' },
      { name: 'With consent', detail: 'Both need the customer’s consent.' },
    ],
    pages: [],
  },
  module_team_communication: {
    functions: [
      { name: 'Team chat', detail: 'Messages between the people of the team.' },
      { name: 'Announcements', detail: 'Notices to the whole team.' },
      { name: 'Meetings', detail: 'Meetings of the team.' },
    ],
    pages: [{ label: 'Announcements & Meetings', href: '/team-admin/announcements-meetings' }],
  },
  module_vendor_marketplace: {
    functions: [
      { name: 'Vendors and services', detail: 'A marketplace of vendors and services.' },
      { name: 'Referrals', detail: 'Vendors and services are used for referrals.' },
    ],
    pages: [],
  },
}

/** The guide of a module, or an empty one for a module the sample does not describe. */
export const guideOf = (moduleId: string): ModuleGuide =>
  MODULE_GUIDES[moduleId] ?? { functions: [], pages: [] }
