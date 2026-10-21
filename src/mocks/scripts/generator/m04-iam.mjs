// Module 04: users, roles, permissions, role-permissions, teams, memberships, seats, sessions, impersonation
import { table, all, at, addDays, addMinutes, phone, mail, ip } from '../lib/ctx.mjs';

// [key, module, actions]
const RESOURCES = [
  ['platform_settings', 'PLATFORM', ['READ', 'UPDATE']],
  ['webhook', 'PLATFORM', ['CREATE', 'READ', 'UPDATE', 'DELETE']],
  ['reseller', 'WHITE_LABEL', ['CREATE', 'READ', 'UPDATE', 'SUSPEND']],
  ['branding', 'WHITE_LABEL', ['READ', 'UPDATE']],
  ['tenant', 'TENANT', ['CREATE', 'READ', 'UPDATE', 'SUSPEND']],
  ['module_activation', 'TENANT', ['READ', 'UPDATE']],
  ['subscription_plan', 'BILLING', ['CREATE', 'READ', 'UPDATE']],
  ['billing', 'BILLING', ['READ', 'UPDATE']],
  ['invoice', 'BILLING', ['CREATE', 'READ', 'UPDATE']],
  ['payment', 'BILLING', ['CREATE', 'READ', 'REFUND']],
  ['financial_ledger', 'FINANCIAL_GOVERNANCE', ['READ']],
  ['usage_wallet', 'FINANCIAL_GOVERNANCE', ['READ', 'UPDATE']],
  ['user', 'IAM', ['CREATE', 'READ', 'UPDATE', 'DELETE']],
  ['role', 'IAM', ['CREATE', 'READ', 'UPDATE', 'DELETE']],
  ['team', 'IAM', ['CREATE', 'READ', 'UPDATE', 'DELETE']],
  ['seat', 'IAM', ['UPDATE']],
  ['impersonation', 'IAM', ['EXECUTE']],
  ['audit_log', 'COMPLIANCE', ['READ', 'EXPORT']],
  ['compliance_global', 'COMPLIANCE', ['UPDATE']],
  ['consent_override', 'COMPLIANCE', ['APPROVE']],
  ['consent_record', 'COMPLIANCE', ['CREATE', 'READ']],
  ['dnc_list', 'COMPLIANCE', ['CREATE', 'READ', 'UPDATE']],
  ['ai_model', 'AI', ['CREATE', 'READ', 'DEPLOY']],
  ['ai_governance', 'AI', ['UPDATE']],
  ['ai_draft', 'AI', ['READ', 'APPROVE']],
  ['ai_voice_schedule', 'AI', ['READ', 'APPROVE']],
  ['call_routing', 'COMMUNICATION', ['READ', 'UPDATE']],
  ['call_window_rule', 'COMMUNICATION', ['READ', 'UPDATE']],
  ['communication_template', 'COMMUNICATION', ['CREATE', 'READ', 'UPDATE', 'DELETE']],
  ['communication', 'COMMUNICATION', ['CREATE', 'READ']],
  ['call_recording', 'COMMUNICATION', ['READ']],
  ['pipeline_template', 'PIPELINE', ['CREATE', 'PUSH', 'LOCK']],
  ['pipeline', 'PIPELINE', ['CREATE', 'READ', 'UPDATE', 'DELETE']],
  ['workflow_automation', 'PIPELINE', ['CREATE', 'READ', 'UPDATE', 'DELETE']],
  ['lead', 'LEADS', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'ASSIGN', 'IMPORT', 'EXPORT']],
  ['lead_routing_rule', 'LEADS', ['CREATE', 'READ', 'UPDATE']],
  ['referral_partner', 'PARTNERS', ['CREATE', 'READ', 'UPDATE', 'DEACTIVATE']],
  ['referral_fee', 'PARTNERS', ['CREATE', 'READ', 'UPDATE']],
  ['mortgage_loan', 'MORTGAGE', ['CREATE', 'READ', 'UPDATE']],
  ['credit_report', 'MORTGAGE', ['READ']],
  ['loan_document', 'MORTGAGE', ['CREATE', 'READ', 'UPDATE']],
  ['loan_condition', 'MORTGAGE', ['CREATE', 'READ', 'UPDATE']],
  ['underwriting', 'UNDERWRITING', ['READ', 'APPROVE']],
  ['aus_finding', 'UNDERWRITING', ['CREATE', 'READ']],
  ['verification_report', 'UNDERWRITING', ['CREATE', 'READ']],
  ['fraud_compliance_check', 'UNDERWRITING', ['CREATE', 'READ']],
  ['lender', 'LENDERS', ['CREATE', 'READ', 'UPDATE']],
  ['lender_match', 'LENDERS', ['READ', 'ASSIGN']],
  ['property', 'REALTOR', ['CREATE', 'READ', 'UPDATE']],
  ['listing', 'REALTOR', ['CREATE', 'READ', 'UPDATE']],
  ['showing', 'REALTOR', ['CREATE', 'READ', 'UPDATE']],
  ['offer', 'REALTOR', ['CREATE', 'READ', 'UPDATE']],
  ['transaction', 'REALTOR', ['CREATE', 'READ', 'UPDATE']],
  ['task', 'TASKS', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'ASSIGN']],
  ['attendance', 'HR', ['CREATE', 'READ', 'UPDATE', 'APPROVE', 'EXPORT']],
  ['report', 'REPORTING', ['READ', 'EXPORT']],
  ['dashboard', 'REPORTING', ['READ', 'CONFIGURE']],
  ['marketing_campaign', 'MARKETING', ['CREATE', 'READ', 'UPDATE']],
  ['support_ticket', 'SUPPORT', ['CREATE', 'READ', 'UPDATE']],
  ['portal_loan', 'PORTAL', ['READ']],
  ['portal_document', 'PORTAL', ['CREATE', 'READ']],
  ['portal_esignature', 'PORTAL', ['SIGN']],
  ['portal_property', 'PORTAL', ['READ', 'SAVE']],
  ['portal_showing', 'PORTAL', ['CREATE', 'UPDATE']],
  ['portal_offer', 'PORTAL', ['READ', 'RESPOND']],
  ['portal_listing', 'PORTAL', ['READ']],
  ['portal_message', 'PORTAL', ['CREATE', 'READ']],
  ['portal_screen_share', 'PORTAL', ['CREATE']],
  ['partner_lead', 'PORTAL', ['CREATE', 'READ']],
];
const permId = (res, act) => `perm_${res}_${act.toLowerCase()}`;

// grant helper: [resource, actions ('*' | array), scope, basis, note]
const G = (resource, actions, scope, basis = 'ASSUMPTION', note = null) => ({ resource, actions, scope, basis, note, effect: 'ALLOW' });
const D = (resource, actions, basis = 'PDF', note = null) => ({ resource, actions, scope: null, basis, note, effect: 'DENY' });
const nonPortal = RESOURCES.filter((r) => r[1] !== 'PORTAL');

const ROLES = [
  {
    id: 'role_super_admin', name: 'Super Admin', pdfName: 'Tier A - Super Admin / Platform Owner', tier: 'A', scope: 'PLATFORM', isPreset: true, basis: 'PDF',
    limitation: 'Full unrestricted access to all platform systems; every impersonation and financial action is audit-logged.',
    grants: nonPortal.map(([r]) => G(r, '*', 'PLATFORM', 'PDF', 'Tier A restrictions: None')),
  },
  {
    id: 'role_platform_support', name: 'Platform Support / Sales', pdfName: 'support/sales team (1.5 Manual & Assisted Payment Flows)', tier: 'A', scope: 'PLATFORM', isPreset: true, basis: 'ASSUMPTION',
    limitation: 'Supports tenants and resellers; can trigger payment-request emails; no AI governance or global compliance changes.',
    grants: [G('support_ticket', '*', 'PLATFORM'), G('tenant', ['READ'], 'PLATFORM'), G('invoice', ['READ', 'CREATE'], 'PLATFORM', 'PDF', 'Payment Request via Email during manual account setup'), G('user', ['READ'], 'PLATFORM')],
    denies: [D('ai_model', '*', 'ASSUMPTION'), D('compliance_global', '*', 'ASSUMPTION'), D('impersonation', '*', 'ASSUMPTION', 'PDF grants Login-As to Super Admins only')],
  },
  {
    id: 'role_platform_accounting', name: 'Platform Accounting', pdfName: 'accounting team (1.5 Manual Payment via Accounting)', tier: 'A', scope: 'PLATFORM', isPreset: true, basis: 'ASSUMPTION',
    limitation: 'Records manual/phone payments and reconciles; read-only on ledgers.',
    grants: [G('payment', '*', 'PLATFORM', 'PDF', 'Take payment over phone and record the transaction'), G('invoice', ['READ', 'UPDATE'], 'PLATFORM'), G('financial_ledger', ['READ'], 'PLATFORM'), G('usage_wallet', ['READ', 'UPDATE'], 'PLATFORM', 'PDF', 'Account balance management for communication credits')],
    denies: [D('user', '*', 'ASSUMPTION'), D('lead', '*', 'ASSUMPTION')],
  },
  {
    id: 'role_white_label_admin', name: 'White Label Admin', pdfName: 'Tier B - White Label Admin (Reseller)', tier: 'B', scope: 'RESELLER', isPreset: true, basis: 'PDF',
    limitation: 'Only sub-tenants owned by their reseller; no individual lead data unless explicitly granted by the tenant.',
    grants: [
      G('reseller', ['READ', 'UPDATE'], 'OWN_RESELLER'), G('branding', '*', 'OWN_RESELLER', 'PDF'),
      G('tenant', ['CREATE', 'READ', 'UPDATE'], 'RESELLER_TENANTS', 'PDF', 'Create and manage sub-tenant accounts'),
      G('module_activation', '*', 'RESELLER_TENANTS', 'PDF', 'Set hard limits on user count and feature access'),
      G('subscription_plan', '*', 'OWN_RESELLER', 'PDF', 'Custom plan packages'), G('billing', '*', 'RESELLER_TENANTS', 'PDF'),
      G('invoice', '*', 'RESELLER_TENANTS', 'PDF', 'Custom invoicing'), G('payment', ['CREATE', 'READ'], 'RESELLER_TENANTS', 'PDF', 'Collect payments directly from sub-tenants'),
      G('financial_ledger', ['READ'], 'RESELLER_TENANTS', 'PDF', 'Aggregated billing, revenue, commission tracking'),
      G('usage_wallet', ['READ'], 'RESELLER_TENANTS', 'PDF', 'Usage analytics across owned sub-tenants'),
      G('audit_log', ['READ'], 'RESELLER_TENANTS', 'PDF', 'No system-wide audit logs outside owned sub-tenants'),
      G('pipeline_template', ['PUSH', 'LOCK'], 'RESELLER_TENANTS', 'PDF', '1.7 permission table'), G('pipeline', '*', 'RESELLER_TENANTS', 'PDF', '1.7 permission table'),
      G('report', ['READ'], 'RESELLER_TENANTS', 'PDF'), G('support_ticket', '*', 'RESELLER_TENANTS', 'PDF', '1.8 Support & Escalation Access'),
      G('user', ['READ'], 'RESELLER_TENANTS'),
    ],
    denies: [D('ai_model', '*'), D('ai_governance', '*'), D('compliance_global', '*'), D('lead', ['READ'], 'PDF', 'Unless explicitly granted by the tenant'), D('platform_settings', '*'), D('pipeline_template', ['CREATE'], 'PDF', 'Only Super Admin creates system-wide default templates'), D('impersonation', '*', 'ASSUMPTION')],
  },
  {
    id: 'role_team_admin', name: 'Team Admin / Group Manager', pdfName: 'Tier C - Team Admin / Group Manager (acts as the tenant/account admin)', tier: 'C', scope: 'TENANT', isPreset: true, basis: 'PDF',
    limitation: 'Scoped to own tenant account (and its teams/sub-teams); no cross-tenant visibility.',
    grants: [
      G('user', '*', 'TENANT', 'PDF'), G('role', '*', 'TENANT', 'PDF', 'Custom roles + granular CRUD matrix'), G('team', '*', 'TENANT', 'PDF', 'Deep organizational hierarchy'),
      G('seat', ['UPDATE'], 'TENANT', 'PDF', 'Dynamic seat re-allocation'), G('audit_log', ['READ'], 'TENANT', 'PDF', 'View team members and their activity logs'),
      G('billing', '*', 'TENANT', 'PDF'), G('invoice', ['READ'], 'TENANT', 'PDF'), G('payment', ['CREATE', 'READ'], 'TENANT'),
      G('usage_wallet', ['READ'], 'TENANT', 'PDF'), G('module_activation', ['READ'], 'TENANT'),
      G('pipeline', '*', 'TENANT', 'PDF', '1.7 permission table (delete own account only)'), G('workflow_automation', '*', 'TENANT', 'PDF'),
      G('communication_template', '*', 'TENANT', 'PDF'), G('lead', '*', 'TENANT', 'PDF', 'Bulk export for compliance or records'), G('lead_routing_rule', '*', 'TENANT', 'PDF', 'Round-robin and performance-based routing'),
      G('call_window_rule', '*', 'TENANT', 'PDF', 'Team-level call window rules and SMS frequency caps'), G('communication', ['READ'], 'TENANT', 'PDF'), G('call_recording', ['READ'], 'TENANT', 'PDF'),
      G('report', '*', 'TENANT', 'PDF'), G('dashboard', '*', 'TENANT', 'PDF', 'Admin defines what data is visible per role'),
      G('referral_partner', '*', 'TENANT', 'PDF', '1.4 Partner Account Management'), G('referral_fee', '*', 'TENANT', 'PDF'),
      G('mortgage_loan', ['READ'], 'TENANT'), G('lender', '*', 'TENANT'), G('task', '*', 'TENANT', 'PDF'), G('attendance', '*', 'TENANT', 'PDF', '8.2.5 HR Admin and Manager Controls'),
      G('dnc_list', '*', 'TENANT'), G('consent_record', ['READ'], 'TENANT'), G('marketing_campaign', '*', 'TENANT'), G('support_ticket', ['CREATE', 'READ'], 'TENANT'),
      G('ai_draft', '*', 'TENANT'), G('property', ['READ'], 'TENANT'), G('listing', ['READ'], 'TENANT'), G('offer', ['READ'], 'TENANT'), G('transaction', ['READ'], 'TENANT'),
    ],
    denies: [D('ai_model', '*'), D('ai_governance', '*'), D('compliance_global', '*'), D('tenant', ['CREATE', 'SUSPEND'], 'PDF', 'No cross-tenant visibility under any circumstance'), D('impersonation', '*', 'ASSUMPTION')],
  },
  {
    id: 'role_branch_manager', name: 'Branch Manager', pdfName: 'Preset Role Template: Branch Manager', tier: 'C', scope: 'TENANT', isPreset: true, basis: 'PDF_AND_ASSUMPTION',
    limitation: 'Team/branch scope (own team and sub-teams). Permission detail is an assumption - PDF only names the preset.',
    grants: [G('lead', ['READ', 'UPDATE', 'ASSIGN'], 'TEAM'), G('mortgage_loan', ['READ'], 'TEAM'), G('credit_report', ['READ'], 'TEAM'), G('task', '*', 'TEAM'), G('report', ['READ'], 'TEAM'), G('dashboard', ['READ'], 'TEAM'),
      G('attendance', ['READ', 'APPROVE', 'EXPORT'], 'TEAM', 'PDF', 'Manager controls'), G('communication', ['READ'], 'TEAM'), G('audit_log', ['READ'], 'TEAM'), G('ai_draft', '*', 'TEAM'), G('lender', ['READ'], 'TENANT'), G('lender_match', ['READ'], 'TEAM')],
    denies: [D('role', '*', 'ASSUMPTION'), D('billing', '*', 'ASSUMPTION')],
  },
  {
    id: 'role_loan_officer', name: 'Loan Officer', pdfName: 'Preset Role Template: Mortgage LO', tier: 'USER', scope: 'TENANT', isPreset: true, basis: 'PDF_AND_ASSUMPTION', verticals: ['MORTGAGE'],
    limitation: 'Assigned/collaborator records only (lead primary agent or loan officer of record).',
    grants: [G('lead', ['CREATE', 'READ', 'UPDATE'], 'ASSIGNED', 'PDF'), G('mortgage_loan', '*', 'ASSIGNED', 'PDF'), G('credit_report', ['READ'], 'ASSIGNED'), G('loan_document', '*', 'ASSIGNED'),
      G('loan_condition', ['READ'], 'ASSIGNED'), G('aus_finding', ['READ'], 'ASSIGNED'), G('lender', ['READ'], 'TENANT'), G('lender_match', '*', 'ASSIGNED', 'PDF', 'Assign lenders to loans'),
      G('referral_partner', ['READ'], 'ASSIGNED', 'PDF'), G('referral_fee', ['CREATE', 'READ'], 'ASSIGNED', 'PDF', 'Triggered manually by LO or Admin on deal close'),
      G('communication', '*', 'ASSIGNED', 'PDF'), G('communication_template', ['READ'], 'TENANT'), G('task', ['CREATE', 'READ', 'UPDATE'], 'OWN'), G('ai_draft', '*', 'ASSIGNED', 'PDF', 'HITL review'),
      G('ai_voice_schedule', '*', 'ASSIGNED', 'PDF', 'Pre-approval or on-time approval of AI calls'), G('attendance', ['CREATE', 'READ'], 'OWN', 'PDF'), G('report', ['READ'], 'OWN'), G('dashboard', ['READ'], 'OWN'),
      G('usage_wallet', ['READ'], 'TENANT', 'PDF', 'Visual consumption dashboard for admins and users'), G('consent_record', '*', 'ASSIGNED'), G('support_ticket', ['CREATE', 'READ'], 'OWN'), G('marketing_campaign', ['READ'], 'TENANT')],
    denies: [D('underwriting', ['APPROVE'], 'ASSUMPTION'), D('user', '*', 'ASSUMPTION')],
  },
  {
    id: 'role_assistant', name: 'Assistant', pdfName: 'Preset Role Template: Assistant', tier: 'USER', scope: 'TENANT', isPreset: true, basis: 'PDF_AND_ASSUMPTION',
    limitation: 'Records where the assistant is a lead collaborator.',
    grants: [G('lead', ['READ', 'UPDATE'], 'ASSIGNED'), G('task', ['CREATE', 'READ', 'UPDATE'], 'OWN'), G('communication', '*', 'ASSIGNED'), G('communication_template', ['READ'], 'TENANT'), G('showing', '*', 'ASSIGNED'), G('attendance', ['CREATE', 'READ'], 'OWN'), G('dashboard', ['READ'], 'OWN')],
    denies: [D('credit_report', '*', 'ASSUMPTION'), D('lead', ['DELETE', 'EXPORT'], 'ASSUMPTION')],
  },
  {
    id: 'role_assistant_lo', name: 'Assistant LO', pdfName: 'Custom role example: "Assistant LO cannot view full loan files"', tier: 'USER', scope: 'TENANT', isPreset: false, isCustom: true,
    tenantId: 'tenant_001', clonedFromRoleId: 'role_assistant', basis: 'PDF', verticals: ['MORTGAGE'],
    limitation: 'Allow: view lead. Restrict: view credit report / full loan file (PDF custom role builder example).',
    grants: [G('lead', ['READ', 'UPDATE'], 'ASSIGNED', 'PDF', 'Allow: view lead'), G('task', ['CREATE', 'READ', 'UPDATE'], 'OWN'), G('communication', '*', 'ASSIGNED'), G('loan_document', ['READ'], 'ASSIGNED', 'ASSUMPTION', 'Checklist-level visibility only'), G('attendance', ['CREATE', 'READ'], 'OWN')],
    denies: [D('credit_report', ['READ'], 'PDF', 'Restrict: view credit report'), D('mortgage_loan', ['READ'], 'PDF', 'Assistant LO cannot view full loan files')],
  },
  {
    id: 'role_loan_processor', name: 'Loan Processor', pdfName: 'Preset Role Template: Processor', tier: 'USER', scope: 'TENANT', isPreset: true, basis: 'PDF_AND_ASSUMPTION', verticals: ['MORTGAGE'],
    limitation: 'Loans where user is processor of record.',
    grants: [G('mortgage_loan', ['READ', 'UPDATE'], 'ASSIGNED', 'PDF'), G('loan_document', '*', 'ASSIGNED', 'PDF'), G('loan_condition', '*', 'ASSIGNED', 'PDF', 'Processors may add conditions'),
      G('aus_finding', '*', 'ASSIGNED', 'PDF', 'Manual upload/input of AUS findings'), G('verification_report', '*', 'ASSIGNED', 'PDF'), G('fraud_compliance_check', '*', 'ASSIGNED'), G('credit_report', ['READ'], 'ASSIGNED'),
      G('lender', ['READ'], 'TENANT'), G('lender_match', '*', 'ASSIGNED', 'PDF', 'Processor can modify the AI-suggested lender list'), G('lead', ['READ'], 'ASSIGNED'),
      G('communication', '*', 'ASSIGNED'), G('task', '*', 'OWN'), G('ai_draft', '*', 'ASSIGNED'), G('attendance', ['CREATE', 'READ'], 'OWN'), G('dashboard', ['READ'], 'OWN', 'PDF', '5.2 dashboard to Processor')],
    denies: [D('underwriting', ['APPROVE'], 'ASSUMPTION')],
  },
  {
    id: 'role_underwriter', name: 'Underwriter', pdfName: 'Underwriter (4.6 AI for Direct Lender; 5.1 Enterprise Extension)', tier: 'USER', scope: 'TENANT', isPreset: false, basis: 'PDF_AND_ASSUMPTION', verticals: ['MORTGAGE'],
    limitation: 'Direct lender tenants only; loans assigned for underwriting.',
    grants: [G('underwriting', '*', 'ASSIGNED', 'PDF'), G('mortgage_loan', ['READ', 'UPDATE'], 'ASSIGNED'), G('credit_report', ['READ'], 'ASSIGNED'), G('loan_document', ['READ', 'UPDATE'], 'ASSIGNED'),
      G('loan_condition', '*', 'ASSIGNED'), G('aus_finding', '*', 'ASSIGNED', 'PDF'), G('verification_report', '*', 'ASSIGNED', 'PDF'), G('fraud_compliance_check', '*', 'ASSIGNED', 'PDF', 'Fraud Guard / OFAC / AML-KYC'),
      G('task', '*', 'OWN'), G('dashboard', ['READ'], 'OWN', 'PDF'), G('attendance', ['CREATE', 'READ'], 'OWN')],
    denies: [D('lead', ['CREATE', 'ASSIGN'], 'ASSUMPTION'), D('communication', ['CREATE'], 'ASSUMPTION')],
  },
  {
    id: 'role_realtor', name: 'Realtor / Real Estate Agent', pdfName: 'Preset Role Template: Realtor', tier: 'USER', scope: 'TENANT', isPreset: true, basis: 'PDF_AND_ASSUMPTION', verticals: ['REALTOR'],
    limitation: 'Assigned buyers/sellers/listings; Realtors cannot view loan files.',
    grants: [G('lead', ['CREATE', 'READ', 'UPDATE'], 'ASSIGNED', 'PDF'), G('property', '*', 'TENANT', 'PDF'), G('listing', '*', 'ASSIGNED', 'PDF'), G('showing', '*', 'ASSIGNED', 'PDF'), G('offer', '*', 'ASSIGNED', 'PDF'), G('transaction', '*', 'ASSIGNED', 'PDF'),
      G('referral_partner', ['READ'], 'ASSIGNED', 'PDF'), G('referral_fee', ['CREATE', 'READ'], 'ASSIGNED', 'PDF'), G('communication', '*', 'ASSIGNED'), G('communication_template', ['READ'], 'TENANT'),
      G('marketing_campaign', ['CREATE', 'READ', 'UPDATE'], 'OWN'), G('ai_draft', '*', 'ASSIGNED', 'PDF'), G('ai_voice_schedule', '*', 'ASSIGNED', 'PDF'), G('task', ['CREATE', 'READ', 'UPDATE'], 'OWN'),
      G('attendance', ['CREATE', 'READ'], 'OWN'), G('report', ['READ'], 'OWN'), G('dashboard', ['READ'], 'OWN'), G('usage_wallet', ['READ'], 'TENANT', 'PDF'), G('consent_record', '*', 'ASSIGNED'), G('support_ticket', ['CREATE', 'READ'], 'OWN')],
    denies: [D('mortgage_loan', '*', 'PDF', 'Realtors cannot view loan files'), D('credit_report', '*', 'PDF')],
  },
  // ---------- portal / external roles ----------
  {
    id: 'role_referral_partner', name: 'Broker / Referral Partner', pdfName: '1.4 Broker & Referral Partner (Mortgage Broker / Referral Partner / Realtor Partner)', tier: 'EXTERNAL', scope: 'PORTAL', isPreset: true, basis: 'PDF',
    limitation: 'Single-user login scoped to own submitted leads; loan visibility follows the 4-tier access granted by customer or LO.',
    grants: [G('partner_lead', '*', 'OWN', 'PDF', 'Lead submission form + read-only pipeline stage view'), G('portal_loan', ['READ'], 'ACCESS_TIER', 'PDF', '6.2 Limited Access 1/2 or Full'), G('portal_document', '*', 'ACCESS_TIER', 'PDF', 'Full Access: view/upload requested docs (only own uploads visible)'), G('portal_message', '*', 'OWN')],
    denies: [D('lead', '*', 'PDF', 'No access to internal users, other partners or internal notes'), D('user', ['READ'], 'PDF'), D('communication', ['READ'], 'PDF', 'Internal notes hidden')],
  },
  ...['borrower', 'co_borrower'].map((k) => ({
    id: `role_${k}`, name: k === 'borrower' ? 'Borrower' : 'Co-Borrower', pdfName: '6.1 Borrower Portal (co-customer up to 4 persons)', tier: 'EXTERNAL', scope: 'PORTAL', isPreset: true, basis: 'PDF', verticals: ['MORTGAGE'],
    limitation: 'Own loan file only.',
    grants: [G('portal_loan', ['READ'], 'OWN', 'PDF'), G('portal_document', '*', 'OWN', 'PDF', 'Live checklist + secure uploads'), G('portal_esignature', '*', 'OWN', 'PDF'), G('portal_message', '*', 'OWN'), G('portal_screen_share', '*', 'OWN', 'PDF', 'Additional permission required'), G('consent_record', ['CREATE'], 'OWN', 'PDF', 'Docs sharing consent for Realtor')],
    denies: [D('credit_report', '*', 'ASSUMPTION')],
  })),
  ...['buyer', 'co_buyer'].map((k) => ({
    id: `role_${k}`, name: k === 'buyer' ? 'Buyer' : 'Co-Buyer', pdfName: '6.3 Realtor CRM Client Portal - Buyer / Co-Buyer', tier: 'EXTERNAL', scope: 'PORTAL', isPreset: true, basis: 'PDF', verticals: ['REALTOR'],
    limitation: 'Own buyer file, saved properties, showings and offers.',
    grants: [G('portal_property', '*', 'OWN', 'PDF'), G('portal_showing', '*', 'OWN', 'PDF'), G('portal_offer', '*', 'OWN', 'PDF', 'Accept, reject or request changes'), G('portal_document', '*', 'OWN', 'PDF'), G('portal_esignature', '*', 'OWN', 'PDF'), G('portal_message', '*', 'OWN', 'PDF'), G('portal_screen_share', '*', 'OWN', 'PDF')],
  })),
  ...['seller', 'co_seller'].map((k) => ({
    id: `role_${k}`, name: k === 'seller' ? 'Seller' : 'Co-Seller', pdfName: '6.3 Realtor CRM Client Portal - Seller / Co-Seller', tier: 'EXTERNAL', scope: 'PORTAL', isPreset: true, basis: 'PDF', verticals: ['REALTOR'],
    limitation: 'Own listing, its showings/feedback and incoming offers.',
    grants: [G('portal_listing', '*', 'OWN', 'PDF', 'Listing performance dashboard'), G('portal_offer', '*', 'OWN', 'PDF', 'Compare, accept, reject, counter'), G('portal_document', '*', 'OWN', 'PDF'), G('portal_esignature', '*', 'OWN', 'PDF'), G('portal_message', '*', 'OWN', 'PDF'), G('portal_screen_share', '*', 'OWN', 'PDF')],
  })),
];

export const USERS = [
  // id, tenantId, resellerId, roleId, first, last, title, status, license, teamId
  ['user_001', null, null, 'role_super_admin', 'Avery', 'Lindqvist', 'Platform Owner', 'ACTIVE', 'NONE', null],
  ['user_002', null, null, 'role_super_admin', 'Marcus', 'Osei', 'Platform Operations Lead', 'ACTIVE', 'NONE', null],
  ['user_003', null, null, 'role_platform_accounting', 'Dana', 'Whitfield', 'Accounting Specialist', 'ACTIVE', 'NONE', null],
  ['user_007', null, null, 'role_platform_support', 'Kenji', 'Morales', 'Customer Support Specialist', 'ACTIVE', 'NONE', null],
  ['user_004', null, 'reseller_001', 'role_white_label_admin', 'Priya', 'Raman', 'Partner Success Director', 'ACTIVE', 'NONE', null],
  ['user_005', null, 'reseller_002', 'role_white_label_admin', 'Colin', 'Mercer', 'Reseller Admin', 'ACTIVE', 'NONE', null],
  ['user_006', null, 'reseller_003', 'role_white_label_admin', 'Hannah', 'Brooks', 'Reseller Admin', 'SUSPENDED', 'NONE', null],
  ['user_010', 'tenant_001', null, 'role_team_admin', 'Emily', 'Carter', 'Owner & Account Admin', 'ACTIVE', 'MORTGAGE', 'team_001'],
  ['user_011', 'tenant_001', null, 'role_branch_manager', 'Jordan', 'Ellis', 'Branch Manager', 'ACTIVE', 'MORTGAGE', 'team_002'],
  ['user_012', 'tenant_001', null, 'role_loan_officer', 'Sofia', 'Martinez', 'Senior Loan Officer', 'ACTIVE', 'MORTGAGE', 'team_002'],
  ['user_013', 'tenant_001', null, 'role_loan_officer', 'Liam', 'Okafor', 'Loan Officer', 'ACTIVE', 'MORTGAGE', 'team_002'],
  ['user_014', 'tenant_001', null, 'role_loan_processor', 'Grace', 'Kim', 'Senior Loan Processor', 'ACTIVE', 'MORTGAGE', 'team_003'],
  ['user_015', 'tenant_001', null, 'role_assistant_lo', 'Noah', 'Patel', 'Assistant Loan Officer', 'ACTIVE', 'MORTGAGE', 'team_002'],
  ['user_016', 'tenant_001', null, 'role_loan_processor', 'Olivia', 'Grant', 'Loan Processor', 'INVITED', 'MORTGAGE', 'team_003'],
  ['user_020', 'tenant_002', null, 'role_team_admin', 'Rachel', 'Donovan', 'Managing Broker', 'ACTIVE', 'REALTOR', 'team_004'],
  ['user_021', 'tenant_002', null, 'role_realtor', 'Ethan', 'Calloway', 'Listing Agent', 'ACTIVE', 'REALTOR', 'team_005'],
  ['user_022', 'tenant_002', null, 'role_realtor', 'Mia', 'Thompson', 'Buyer Specialist', 'ACTIVE', 'REALTOR', 'team_004'],
  ['user_023', 'tenant_002', null, 'role_assistant', 'Lucas', 'Reyes', 'Transaction Coordinator', 'ACTIVE', 'REALTOR', 'team_004'],
  ['user_024', 'tenant_002', null, 'role_realtor', 'Chloe', 'Bennett', 'Realtor', 'DEACTIVATED', 'REALTOR', 'team_005'],
  ['user_030', 'tenant_003', null, 'role_team_admin', 'Victor', 'Hale', 'VP Mortgage Operations', 'ACTIVE', 'MORTGAGE', 'team_006'],
  ['user_031', 'tenant_003', null, 'role_loan_officer', 'Natalie', 'Ford', 'Retail Loan Officer', 'ACTIVE', 'MORTGAGE', 'team_006'],
  ['user_032', 'tenant_003', null, 'role_loan_processor', 'Samuel', 'Ortiz', 'Loan Processor', 'ACTIVE', 'MORTGAGE', 'team_006'],
  ['user_033', 'tenant_003', null, 'role_underwriter', 'Irene', 'Walsh', 'Senior Underwriter', 'ACTIVE', 'MORTGAGE', 'team_007'],
  ['user_034', 'tenant_003', null, 'role_underwriter', 'Derek', 'Lin', 'Underwriter', 'ACTIVE', 'MORTGAGE', 'team_007'],
  ['user_035', 'tenant_003', null, 'role_branch_manager', 'Paula', 'Nguyen', 'Branch Manager', 'ACTIVE', 'MORTGAGE', 'team_006'],
  ['user_040', 'tenant_004', null, 'role_team_admin', 'Benjamin', 'Shaw', 'Broker-Owner', 'ACTIVE', 'BOTH', 'team_008'],
  ['user_041', 'tenant_004', null, 'role_loan_officer', 'Ava', 'Collins', 'Loan Officer', 'ACTIVE', 'MORTGAGE', 'team_008'],
  ['user_042', 'tenant_004', null, 'role_realtor', 'Henry', 'Adams', 'Realtor', 'ACTIVE', 'REALTOR', 'team_009'],
  ['user_043', 'tenant_004', null, 'role_loan_processor', 'Zoe', 'Park', 'Loan Processor', 'ACTIVE', 'MORTGAGE', 'team_008'],
  ['user_050', 'tenant_005', null, 'role_team_admin', 'Isabel', 'Moreno', 'Broker', 'ACTIVE', 'REALTOR', 'team_010'],
  ['user_051', 'tenant_005', null, 'role_realtor', 'Owen', 'Fletcher', 'Realtor', 'ACTIVE', 'REALTOR', 'team_010'],
  ['user_060', 'tenant_006', null, 'role_team_admin', 'Daniel', 'Price', 'Owner', 'ACTIVE', 'MORTGAGE', 'team_011'],
  ['user_061', 'tenant_006', null, 'role_loan_officer', 'Leah', 'Sutton', 'Loan Officer', 'ACTIVE', 'MORTGAGE', 'team_011'],
  ['user_070', 'tenant_007', null, 'role_team_admin', 'Frank', 'Delgado', 'Owner', 'ACTIVE', 'MORTGAGE', 'team_012'],
  ['user_071', 'tenant_007', null, 'role_loan_officer', 'Megan', 'Cole', 'Loan Officer', 'ACTIVE', 'MORTGAGE', 'team_012'],
];

const TEAMS = [
  ['team_001', 'tenant_001', 'BluePeak HQ', 'BRANCH', null, 'user_010', 'MORTGAGE'],
  ['team_002', 'tenant_001', 'Lending Team East', 'SUB_TEAM', 'team_001', 'user_011', 'MORTGAGE'],
  ['team_003', 'tenant_001', 'Processing Desk', 'DEPARTMENT', 'team_001', 'user_014', 'MORTGAGE'],
  ['team_004', 'tenant_002', 'Keystone Buyers Team', 'TEAM', null, 'user_020', 'REALTOR'],
  ['team_005', 'tenant_002', 'Keystone Listings Team', 'TEAM', null, 'user_021', 'REALTOR'],
  ['team_006', 'tenant_003', 'Riverbend Retail Lending', 'BRANCH', null, 'user_035', 'MORTGAGE'],
  ['team_007', 'tenant_003', 'Riverbend Underwriting', 'DEPARTMENT', 'team_006', 'user_033', 'MORTGAGE'],
  ['team_008', 'tenant_004', 'Lakeshore Mortgage', 'TEAM', null, 'user_040', 'MORTGAGE'],
  ['team_009', 'tenant_004', 'Lakeshore Realty', 'TEAM', null, 'user_042', 'REALTOR'],
  ['team_010', 'tenant_005', 'Cedar Grove Agents', 'TEAM', null, 'user_050', 'REALTOR'],
  ['team_011', 'tenant_006', 'Pinnacle Lending', 'TEAM', null, 'user_060', 'MORTGAGE'],
  ['team_012', 'tenant_007', 'Granite Lending', 'TEAM', null, 'user_070', 'MORTGAGE'],
];

export function run() {
  table({
    path: '04-users-roles-permissions/permissions.json', module: 'Users, Roles & Permissions', entity: 'Permission',
    description: 'Action-based permission catalog (resource x action), enforced at API middleware and UI conditional rendering.',
    enums: { action: ['CREATE', 'READ', 'UPDATE', 'DELETE', 'ASSIGN', 'IMPORT', 'EXPORT', 'APPROVE', 'SUSPEND', 'DEACTIVATE', 'REFUND', 'DEPLOY', 'PUSH', 'LOCK', 'EXECUTE', 'CONFIGURE', 'SIGN', 'SAVE', 'RESPOND'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.1 Hierarchical RBAC Matrix - Action-Based Permissions (CRUD)'],
  }, RESOURCES.flatMap(([res, module, actions]) => actions.map((action) => ({
    id: permId(res, action), resource: res, module, action, key: `${res}:${action.toLowerCase()}`,
    description: `${action[0]}${action.slice(1).toLowerCase()} ${res.replace(/_/g, ' ')}`, enforcedAt: ['API_MIDDLEWARE', 'UI_CONDITIONAL_RENDERING'],
    isPortalPermission: module === 'PORTAL',
  }))));

  const rp = [];
  for (const role of ROLES) {
    for (const g of [...(role.grants || []), ...(role.denies || [])]) {
      const res = RESOURCES.find((r) => r[0] === g.resource);
      if (!res) throw new Error('unknown resource ' + g.resource);
      const acts = g.actions === '*' ? res[2] : g.actions;
      for (const a of acts) {
        if (!res[2].includes(a)) throw new Error(`bad action ${a} on ${g.resource}`);
        rp.push({ roleId: role.id, permissionId: permId(g.resource, a), effect: g.effect, dataScope: g.scope, basis: g.basis, note: g.note, tenantId: role.tenantId || null });
      }
    }
  }
  const rolePerms = table({
    path: '04-users-roles-permissions/role-permissions.json', module: 'Users, Roles & Permissions', entity: 'RolePermission',
    description: 'Role-to-permission matrix with ALLOW/DENY effect and data scope. DENY overrides ALLOW. basis=ASSUMPTION marks permissions not fully defined by the PDF.',
    fk: { roleId: 'Role^', permissionId: 'Permission^', tenantId: 'Tenant?' },
    enums: { effect: ['ALLOW', 'DENY'], dataScope: ['PLATFORM', 'OWN_RESELLER', 'RESELLER_TENANTS', 'TENANT', 'TEAM', 'ASSIGNED', 'OWN', 'ACCESS_TIER', null], basis: ['PDF', 'ASSUMPTION'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.1 Custom Role Builder', '1.2 Tier A/B/C restrictions', '1.7 Access & Permission Scope table'],
  }, rp.map((r, i) => ({ id: `role_perm_${String(i + 1).padStart(4, '0')}`, ...r })));

  table({
    path: '04-users-roles-permissions/roles.json', module: 'Users, Roles & Permissions', entity: 'Role',
    description: 'Preset role templates, tier admin roles, custom (cloned) roles and external portal roles. allowedModules/restrictedActions are derived from role-permissions.json.',
    fk: { tenantId: 'Tenant?', clonedFromRoleId: 'Role?' },
    enums: { scope: ['PLATFORM', 'RESELLER', 'TENANT', 'PORTAL'], tier: ['A', 'B', 'C', 'USER', 'EXTERNAL'], basis: ['PDF', 'PDF_AND_ASSUMPTION', 'ASSUMPTION'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.1 Preset Role Templates', '1.2 Three-Tier Admin Workspace', '1.4', 'Layer 6'],
  }, ROLES.map((r) => {
    const mine = rolePerms.filter((x) => x.roleId === r.id);
    const permModule = new Map(RESOURCES.flatMap(([res, mod, acts]) => acts.map((a) => [permId(res, a), mod])));
    const allowMods = [...new Set(mine.filter((x) => x.effect === 'ALLOW').map((x) => permModule.get(x.permissionId)))].sort();
    return {
      id: r.id, name: r.name, pdfName: r.pdfName, tier: r.tier, scope: r.scope, tenantId: r.tenantId || null,
      isPreset: !!r.isPreset, isCustom: !!r.isCustom, clonedFromRoleId: r.clonedFromRoleId || null,
      verticals: r.verticals || ['MORTGAGE', 'REALTOR'], allowedModules: allowMods,
      allowedActionCount: mine.filter((x) => x.effect === 'ALLOW').length,
      restrictedActions: mine.filter((x) => x.effect === 'DENY').map((x) => x.permissionId.replace(/^perm_/, '')),
      recordLimitation: r.limitation, basis: r.basis,
      createdAt: r.isCustom ? at('2026-02-14', '15:00') : at('2025-10-01', '12:00'),
    };
  }));

  const users = table({
    path: '04-users-roles-permissions/users.json', module: 'Users, Roles & Permissions', entity: 'User',
    description: 'Internal users: platform staff (no tenant), White Label admins (reseller), and tenant users. Portal users (borrowers/buyers/sellers/partners) live in 14-customer-portals/portal-accounts.json.',
    fk: { tenantId: 'Tenant?^', resellerId: 'Reseller?^', roleId: 'Role^', primaryTeamId: 'Team?', managerUserId: 'User?' },
    enums: { status: ['ACTIVE', 'INVITED', 'DEACTIVATED', 'SUSPENDED'], licenseType: ['MORTGAGE', 'REALTOR', 'BOTH', 'NONE'] },
    required: ['email', 'status'], sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.1', '1.2', 'Phase 1 intro - license-based permissions'],
  }, USERS.map(([id, tenantId, resellerId, roleId, first, last, title, status, license, teamId], i) => {
    const domain = tenantId ? `${['bluepeak', 'keystonerealty', 'riverbend', 'lakeshorehomes', 'cedargrove', 'pinnaclemortgage', 'granitestate'][Number(tenantId.slice(-1)) - 1]}.example.com` : resellerId ? `${resellerId.replace('_', '')}.example.com` : 'crm-platform.example.com';
    const team = TEAMS.find((t) => t[0] === teamId);
    const manager = team && team[5] !== id ? team[5] : (team && team[4] ? TEAMS.find((t) => t[0] === team[4])[5] : null);
    return {
      id, tenantId, resellerId, roleId, firstName: first, lastName: last, fullName: `${first} ${last}`, email: mail(first, last, domain), phone: phone(),
      title, status, licenseType: license, primaryTeamId: teamId, managerUserId: manager === id ? null : manager,
      mfaEnabled: status !== 'INVITED', timezone: tenantId ? null : 'America/New_York',
      avatarUrl: `https://cdn.example.com/mock/avatars/${id}.png`,
      lastLoginAt: status === 'ACTIVE' ? at(addDays('2026-10-20', -(i % 4)), ['13:05', '14:40', '15:10', '12:25'][i % 4]) : status === 'SUSPENDED' ? at('2026-08-30', '16:00') : null,
      createdAt: at(addDays('2025-10-01', i * 6), '15:00'), deactivatedAt: status === 'DEACTIVATED' ? at('2026-07-31', '22:00') : null,
    };
  }));
  // timezone for tenant users = tenant tz
  const tenantRows = all('Tenant');
  for (const u of users) if (u.tenantId) u.timezone = tenantRows.find((t) => t.id === u.tenantId).timezone;

  table({
    path: '04-users-roles-permissions/teams.json', module: 'Users, Roles & Permissions', entity: 'Team',
    description: 'Teams, branches, departments and sub-teams (deep organizational hierarchy) inside each tenant.',
    fk: { tenantId: 'Tenant^', parentTeamId: 'Team?^', managerUserId: 'User' },
    enums: { teamType: ['BRANCH', 'TEAM', 'SUB_TEAM', 'DEPARTMENT'], vertical: ['MORTGAGE', 'REALTOR'] },
    sourceType: 'PDF', pdfRefs: ['1.1 Data Scoping (team_id)', '1.2 Tier C - Deep organizational hierarchy'],
  }, TEAMS.map(([id, tenantId, name, teamType, parentTeamId, managerUserId, vertical], i) => ({
    id, tenantId, name, teamType, parentTeamId, managerUserId, vertical,
    memberCount: USERS.filter((u) => u[9] === id).length, createdAt: at(addDays('2025-10-02', i * 9), '16:00'),
  })));

  const memberships = [];
  for (const u of USERS) if (u[9]) memberships.push({ userId: u[0], teamId: u[9], tenantId: u[1], roleInTeam: TEAMS.find((t) => t[0] === u[9])[5] === u[0] ? 'MANAGER' : 'MEMBER', isPrimary: true });
  // secondary memberships (collaboration across sub-teams within the same tenant)
  memberships.push({ userId: 'user_015', teamId: 'team_003', tenantId: 'tenant_001', roleInTeam: 'MEMBER', isPrimary: false });
  memberships.push({ userId: 'user_011', teamId: 'team_003', tenantId: 'tenant_001', roleInTeam: 'MEMBER', isPrimary: false });
  memberships.push({ userId: 'user_023', teamId: 'team_005', tenantId: 'tenant_002', roleInTeam: 'MEMBER', isPrimary: false });
  memberships.push({ userId: 'user_010', teamId: 'team_002', tenantId: 'tenant_001', roleInTeam: 'MEMBER', isPrimary: false });
  table({
    path: '04-users-roles-permissions/team-memberships.json', module: 'Users, Roles & Permissions', entity: 'TeamMembership',
    description: 'User-to-team memberships (many-to-many). Each tenant user has exactly one primary team.',
    fk: { userId: 'User^', teamId: 'Team^', tenantId: 'Tenant' }, enums: { roleInTeam: ['MANAGER', 'MEMBER'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.2 Tier C'],
  }, memberships.map((m, i) => ({ id: `team_membership_${String(i + 1).padStart(3, '0')}`, ...m, joinedAt: at(addDays('2025-10-05', i * 5), '09:00') })));

  // seats (license-based permissions)
  const seats = [];
  const plans = all('SubscriptionPlan');
  for (const t of tenantRows) {
    const plan = plans.find((p) => p.id === t.currentPlanId);
    const tUsers = users.filter((u) => u.tenantId === t.id && u.status !== 'DEACTIVATED');
    t.activeUserCount = tUsers.filter((u) => u.status === 'ACTIVE').length;
    t.seatLimit = plan.maxUsers;
    for (const v of t.verticals) {
      const assigned = tUsers.filter((u) => u.licenseType === v || u.licenseType === 'BOTH');
      seats.push({ tenantId: t.id, licenseType: v, seatsPurchased: Math.max(plan.includedSeats, assigned.length) + (t.id === 'tenant_001' ? 1 : 0), assignedUserIds: assigned.map((u) => u.id) });
    }
  }
  table({
    path: '04-users-roles-permissions/seat-allocations.json', module: 'Users, Roles & Permissions', entity: 'SeatAllocation',
    description: 'License seats per tenant and vertical (Mortgage CRM vs Realtor CRM) with dynamic re-allocation.',
    fk: { tenantId: 'Tenant^', assignedUserIds: '[User]' }, enums: { licenseType: ['MORTGAGE', 'REALTOR'] },
    sourceType: 'PDF', pdfRefs: ['Phase 1 intro - license-based permissions', '1.2 Tier C - Dynamic seat re-allocation'],
  }, seats.map((s, i) => ({ id: `seat_alloc_${String(i + 1).padStart(3, '0')}`, ...s, seatsAssigned: s.assignedUserIds.length, seatsAvailable: s.seatsPurchased - s.assignedUserIds.length, updatedAt: at(addDays('2026-09-15', i), '10:00') })));

  const sessUsers = ['user_001', 'user_002', 'user_010', 'user_012', 'user_014', 'user_021', 'user_022', 'user_031', 'user_033', 'user_041', 'user_042', 'user_051', 'user_061', 'user_004', 'user_013'];
  table({
    path: '04-users-roles-permissions/user-sessions.json', module: 'Users, Roles & Permissions', entity: 'UserSession',
    description: 'Session logging with MFA method, device/IP tracking and termination reason.',
    fk: { userId: 'User^', tenantId: 'Tenant?' },
    enums: { device: ['WEB', 'MOBILE_IOS', 'MOBILE_ANDROID'], mfaMethod: ['TOTP', 'SMS_OTP', 'NONE'], status: ['ACTIVE', 'ENDED', 'EXPIRED', 'FORCED_LOGOUT'] },
    sourceType: 'PDF', pdfRefs: ['1.1 Enterprise Security - MFA, session logging', '6.3 1. Session management'],
  }, sessUsers.map((uid, i) => {
    const u = users.find((x) => x.id === uid);
    const start = at(addDays('2026-10-20', -(i % 3)), ['12:10', '13:30', '14:45', '08:55', '15:20'][i % 5]);
    const status = i % 7 === 3 ? 'FORCED_LOGOUT' : i % 5 === 4 ? 'EXPIRED' : i % 3 === 0 ? 'ACTIVE' : 'ENDED';
    return {
      id: `session_${String(i + 1).padStart(3, '0')}`, userId: uid, tenantId: u.tenantId, device: ['WEB', 'MOBILE_IOS', 'WEB', 'MOBILE_ANDROID'][i % 4],
      ipAddress: ip(i * 7), userAgent: i % 4 === 0 ? 'Mozilla/5.0 (mock desktop browser)' : 'CRM Mobile App 1.4.2 (mock)', mfaMethod: u.mfaEnabled ? (i % 2 ? 'SMS_OTP' : 'TOTP') : 'NONE',
      status, startedAt: start, endedAt: status === 'ACTIVE' ? null : addMinutes(start, 35 + i * 4),
      endReason: status === 'FORCED_LOGOUT' ? 'ADMIN_FORCED_LOGOUT' : status === 'EXPIRED' ? 'IDLE_TIMEOUT' : status === 'ENDED' ? 'USER_LOGOUT' : null,
    };
  }));

  table({
    path: '04-users-roles-permissions/impersonation-sessions.json', module: 'Users, Roles & Permissions', entity: 'ImpersonationSession',
    description: 'Admin "Login-As" sessions by Super Admins; each one is mirrored in the immutable audit log (timestamp, admin ID, target user ID).',
    fk: { adminUserId: 'User^', targetUserId: 'User^', targetTenantId: 'Tenant', supportTicketId: 'SupportTicket?' },
    enums: { status: ['ENDED', 'ACTIVE'] }, appendOnly: true,
    sourceType: 'PDF', pdfRefs: ['1.1 Admin Impersonation - Login-As'],
  }, [
    ['user_001', 'user_014', 'tenant_001', 'support_ticket_001', '2026-10-14T15:02:00Z', 22, 'Investigate checklist items not syncing for loan_001'],
    ['user_002', 'user_022', 'tenant_002', 'support_ticket_003', '2026-10-16T17:40:00Z', 15, 'Reproduce portal offer comparison display issue'],
    ['user_001', 'user_031', 'tenant_003', null, '2026-09-29T13:10:00Z', 9, 'Verify AUS findings upload permissions after role change'],
    ['user_002', 'user_061', 'tenant_006', 'support_ticket_005', '2026-10-02T19:25:00Z', 31, 'Confirm read-only mode after plan downgrade'],
    ['user_001', 'user_042', 'tenant_004', 'support_ticket_006', '2026-10-20T14:50:00Z', null, 'Live troubleshooting of showing scheduler'],
  ].map(([adminUserId, targetUserId, targetTenantId, supportTicketId, startedAt, mins, reason], i) => ({
    id: `impersonation_${String(i + 1).padStart(3, '0')}`, adminUserId, targetUserId, targetTenantId, supportTicketId, reason,
    startedAt, endedAt: mins ? addMinutes(startedAt, mins) : null, status: mins ? 'ENDED' : 'ACTIVE', ipAddress: ip(i + 1, 1), actionsPerformed: mins ? 3 + i : 1,
  })));
}
