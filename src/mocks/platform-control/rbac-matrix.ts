/**
 * The RBAC permission matrix, transcribed from CRM_RBAC_Matrix.pdf (supplied by the user): 19 roles, 234 permission
 * keys, and for each pair the SCOPE at which the role holds the permission. Hand-written, not generated.
 */

/** A scope. A: all tenants. T: tenant. B: branch or team. O: own. L: linked. S: self. A blank cell is no access. */
export type RbacScope = 'A' | 'T' | 'B' | 'O' | 'L' | 'S'

export const RBAC_SCOPES: readonly RbacScope[] = ['A', 'T', 'B', 'O', 'L', 'S']

export const RBAC_SCOPE_LABEL: Record<RbacScope, string> = {
  A: 'All tenants',
  T: 'Tenant',
  B: 'Branch or team',
  O: 'Own',
  L: 'Linked',
  S: 'Self',
}

export const RBAC_SCOPE_DESCRIPTION: Record<RbacScope, string> = {
  A: 'Crosses the tenant boundary. Only ever the Super Admin.',
  T: 'All records within the user’s own tenant.',
  B: 'Records within the user’s branch or team only.',
  O: 'Records where the user is primary owner or a collaborator.',
  L: 'Only records the external user is explicitly linked to.',
  S: 'The user’s own record or settings only.',
}

export type RbacRoleClass = 'Platform' | 'Internal' | 'External partner' | 'Customer'

export interface RbacRole {
  code: string
  name: string
  roleClass: RbacRoleClass
  /** A role added on the Roles tab rather than one of the 19 in the PDF. */
  custom?: boolean
  description?: string
}

/** In the column order of the matrix. */
export const rbacRoles: readonly RbacRole[] = [
  { code: 'SA', name: 'Super Admin', roleClass: 'Platform' },
  { code: 'WLA', name: 'White Label Admin', roleClass: 'Platform' },
  { code: 'TA', name: 'Team Admin', roleClass: 'Platform' },
  { code: 'BM', name: 'Branch Manager', roleClass: 'Internal' },
  { code: 'LO', name: 'Loan Officer', roleClass: 'Internal' },
  { code: 'LOA', name: 'LO Assistant', roleClass: 'Internal' },
  { code: 'PROC', name: 'Processor', roleClass: 'Internal' },
  { code: 'UW', name: 'Underwriter', roleClass: 'Internal' },
  { code: 'CO', name: 'Credit Officer', roleClass: 'Internal' },
  { code: 'COMP', name: 'Compliance Officer', roleClass: 'Internal' },
  { code: 'AGT', name: 'Realtor / Agent', roleClass: 'Internal' },
  { code: 'TC', name: 'Transaction Coord.', roleClass: 'Internal' },
  { code: 'BRK', name: 'Broker', roleClass: 'Internal' },
  { code: 'ASST', name: 'Assistant', roleClass: 'Internal' },
  { code: 'HR', name: 'HR / Admin', roleClass: 'Internal' },
  { code: 'PART', name: 'Referral Partner', roleClass: 'External partner' },
  { code: 'BORR', name: 'Borrower', roleClass: 'Customer' },
  { code: 'BUY', name: 'Buyer', roleClass: 'Customer' },
  { code: 'SELL', name: 'Seller', roleClass: 'Customer' },
]

export const RBAC_ROLE_CLASSES: readonly RbacRoleClass[] = [
  'Platform',
  'Internal',
  'External partner',
  'Customer',
]

/** External users are on a separate auth boundary: their scope is always L or S. */
export const isExternalRole = (role: RbacRole) =>
  role.roleClass === 'External partner' || role.roleClass === 'Customer'

export interface RbacPermission {
  key: string
  group: string
  description: string
  /** One character per role in `rbacRoles` order: a scope, or `.` for no access. */
  cells: string
  /** Denied to every role, always. Exists on purpose and is never filled in. */
  permanentlyDenied: boolean
}

/** Permanently denied to every role. */
export const PERMANENTLY_DENIED_KEYS: readonly string[] = [
  'consent.override',
  'ofac.override',
  'audit.modify',
  'task.snooze_compliance',
]

/** `internal` is the nine columns SA to CO, `rest` the ten columns COMP to SELL, as the PDF prints them. */
function row(
  key: string,
  group: string,
  description: string,
  internal: string,
  rest = '..........',
): RbacPermission {
  return {
    key,
    group,
    description,
    cells: internal + rest,
    permanentlyDenied: PERMANENTLY_DENIED_KEYS.includes(key),
  }
}

export const rbacPermissions: RbacPermission[] = [
  // Platform
  row('platform.tenant.provision', 'Platform', 'Create/suspend tenant accounts', 'AT.......'),
  row('platform.reseller.manage', 'Platform', 'Provision and suspend white-label partners', 'A........'),
  row(
    'platform.module.toggle_global',
    'Platform',
    'Enable/disable Mortgage vs Realtor modules globally',
    'A........',
  ),
  row('platform.addon.toggle', 'Platform', 'Activate/deactivate add-on modules per tenant', 'ATT......'),
  row('platform.usage_cap.set', 'Platform', 'Set usage caps and feature limits per plan', 'AT.......'),
  row('platform.webhook.manage', 'Platform', 'Manage inbound/outbound webhooks', 'A........'),
  row('platform.call_routing.configure', 'Platform', 'Define routing, escalation, queue limits', 'A........'),
  row('platform.rate_limit.configure', 'Platform', 'Set API and upload rate limits per tenant', 'A........'),
  row('platform.impersonate', 'Platform', 'Login-as another user (fully logged)', 'A........'),
  row('platform.infrastructure.access', 'Platform', 'Source code and infrastructure settings', 'A........'),
  row('platform.report.cross_tenant', 'Platform', 'Read reports/recordings across all tenants', 'A........'),
  // Reseller
  row('reseller.subtenant.manage', 'Reseller', 'Create and manage own sub-tenants', 'AT.......'),
  row('reseller.branding.configure', 'Reseller', 'Domains, logos, themes, sender identity', 'AT.......'),
  row(
    'reseller.pricing_tier.configure',
    'Reseller',
    'Bronze/Gold/Platinum/Enterprise per customer',
    'AT.......',
  ),
  row('reseller.billing.collect', 'Reseller', 'Bill and collect from own sub-tenants', 'AT.......'),
  row(
    'reseller.portfolio.report',
    'Reseller',
    'Aggregated billing/revenue across own sub-tenants',
    'AT.......',
  ),
  row('reseller.subtenant_lead.read', 'Reseller', 'Read sub-tenant lead data (only if granted)', 'AL.......'),
  // IAM
  row('user.create', 'IAM', 'Add users to the tenant', 'ATTB.....'),
  row('user.read', 'IAM', 'View user records', 'ATTBTTTTT', 'TTTTT.....'),
  row('user.update', 'IAM', 'Edit user records', 'ATTB.....'),
  row('user.deactivate', 'IAM', 'Deactivate a user', 'ATTB.....'),
  row('role.create', 'IAM', 'Create or clone custom roles', 'ATT......'),
  row('role.update', 'IAM', 'Modify role permissions', 'ATT......'),
  row('role.delete', 'IAM', 'Delete a custom role', 'A.T......'),
  row('permission.assign', 'IAM', 'Assign permissions to users', 'ATTB.....'),
  row('seat.reallocate', 'IAM', 'Reassign licences across team members', 'ATT......'),
  row('team.manage', 'IAM', 'Create and manage teams / sub-teams', 'ATTB.....'),
  row('visibility.configure', 'IAM', 'Cross-role and cross-team visibility rules', 'ATT......'),
  // Security
  row('security.mfa_policy.configure', 'Security', 'Require MFA per role or tenant', 'ATT......'),
  row('security.ip_restriction.configure', 'Security', 'IP allow-list', 'ATT......'),
  row('security.session.read', 'Security', 'View active sessions and login history', 'ATTB.....'),
  row('security.session.terminate', 'Security', 'Force logout of a session', 'A.TB.....'),
  row('security.timeout.configure', 'Security', 'Session timeout settings', 'ATT......'),
  // Audit
  row('audit.read', 'Audit', 'Read the immutable audit trail', 'ATTB.....', 'T.........'),
  row('audit.export', 'Audit', 'Export audit records (logged)', 'A.T......', 'T.........'),
  row('audit.modify', 'Audit', 'Edit or delete audit records', '.........'),
  row('ai_transparency_log.read', 'Audit', 'Read AI reasoning and input logs', 'A.T......', 'T.........'),
  // Leads
  row('lead.create', 'Leads', 'Create a lead manually', 'A.TBTT...', '.T..T.L...'),
  row('lead.read', 'Leads', 'View lead records', 'A.TBOOT..', '.OTTO.L...'),
  row('lead.update', 'Leads', 'Edit lead records', 'A.TBOO...', '.OT.O.....'),
  row('lead.delete', 'Leads', 'Delete a lead', 'A.TB.....'),
  row('lead.assign', 'Leads', 'Assign or reassign a lead', 'A.TBO....', '.O........'),
  row('lead.collaborator.add', 'Leads', 'Add collaborators to a lead', 'A.TBO....', '.O........'),
  row('lead.disposition', 'Leads', 'Set disposition with reason', 'A.TBO....', '.O..O.....'),
  row('lead.merge', 'Leads', 'Merge duplicate records', 'A.TBO....', '.O........'),
  row('lead.bulk_action', 'Leads', 'Bulk assign / tag / stage move', 'A.TB.....'),
  row('lead.import', 'Leads', 'Bulk import leads', 'A.TB.....'),
  row('lead.export', 'Leads', 'Bulk export leads (logged)', 'A.TB.....'),
  row('lead.score.read', 'Leads', 'View AI lead score / ranking', 'A.TBO....', '.O..O.....'),
  // Contacts
  row('contact.create', 'Contacts', 'Create a contact', 'A.TBTTT..', '.TT.T.....'),
  row('contact.read', 'Contacts', 'View contact records', 'A.TBOOT..', '.OTTO.L...'),
  row('contact.update', 'Contacts', 'Edit contact records', 'A.TBOOT..', '.OT.O.....'),
  row('contact.delete', 'Contacts', 'Delete a contact', 'A.T......'),
  row('contact.timeline.read', 'Contacts', 'View full communication history', 'A.TBOOT..', '.OT.O.....'),
  // Loans
  row('loan.create', 'Loans', 'Create a loan file', 'A.TBT....'),
  row('loan.read', 'Loans', 'View a loan file', 'A.TBOOTTT', 'T......L..'),
  row('loan.update', 'Loans', 'Edit loan file data', 'A.TBO.T..'),
  row('loan.delete', 'Loans', 'Delete a loan file', 'A.T......'),
  row('loan.stage_change', 'Loans', 'Advance or move loan stage', 'A.TBO.TT.'),
  row('loan.financial_data.read', 'Loans', 'View income, assets, liabilities', 'A.TBO.TTT', 'T......L..'),
  row('loan.credit_report.read', 'Loans', 'View credit report', 'A.TBO.TTT'),
  row('loan.credit_pull.run', 'Loans', 'Run a credit check', 'A...O.T..'),
  row('loan.scenario.create', 'Loans', 'Create a loan scenario', 'A.T.O....'),
  row('loan.scenario.read', 'Loans', 'View loan scenarios', 'A.TBOOTT.', '.......L..'),
  row('loan.scenario.archive', 'Loans', 'Archive a non-selected scenario', 'A.T.O....'),
  row('loan.application.complete', 'Loans', 'Complete the 1003', 'A...O.T..', '.......L..'),
  row('loan.aus.run', 'Loans', 'Run AUS / DU', 'A...O.TT.'),
  row('loan.aus.read', 'Loans', 'View AUS findings', 'A.TBO.TTT'),
  row('loan.rate_lock.request', 'Loans', 'Request a rate lock', 'A...O....'),
  row('loan.processor.assign', 'Loans', 'Assign a file to a processor', 'A.TBO....'),
  row('loan.underwriter.assign', 'Loans', 'Assign a file to an underwriter', 'A.TB.....'),
  row('loan.decision.issue', 'Loans', 'Issue conditional approval / suspend / deny', 'A......T.'),
  row('loan.exception.request', 'Loans', 'Raise an exception request', 'A...O..T.'),
  row('loan.exception.approve', 'Loans', 'Approve exception within authority limits', 'A.......T'),
  row('loan.ctc.mark', 'Loans', 'Mark Clear to Close', 'A......T.'),
  row('loan.funding.confirm', 'Loans', 'Confirm loan funded', 'A.T...T..'),
  // Conditions
  row('condition.create', 'Conditions', 'Issue underwriting conditions', 'A......T.'),
  row('condition.read', 'Conditions', 'View conditions', 'A.TBOOTTT', '.......L..'),
  row('condition.request_docs', 'Conditions', 'Request documents for a condition', 'A....OT..'),
  row('condition.clear', 'Conditions', 'Clear a condition', 'A......T.'),
  row('condition.reject', 'Conditions', 'Reject a condition response', 'A......T.'),
  row('condition.waive', 'Conditions', 'Waive a condition', 'A......T.'),
  row('condition.escalate', 'Conditions', 'Escalate a condition', 'A..B..TT.'),
  // Documents
  row('document.upload', 'Documents', 'Upload a document', 'A.T.OOTT.', '.OT.O.LLLL'),
  row('document.read', 'Documents', 'Open and view documents', 'A.TBOOTTT', 'TOTT..LLLL'),
  row('document.delete', 'Documents', 'Delete a document', 'A.T......'),
  row('document.request', 'Documents', 'Request a document from a party', 'A...OOT..', '.OT.......'),
  row('document.verify', 'Documents', 'Verify a received document', 'A.....TT.', '.OT.......'),
  row('document.esign.send', 'Documents', 'Send a document for e-signature', 'A...O.T..', '.OT.......'),
  row(
    'document.share_external',
    'Documents',
    'Share a document outside the tenant',
    'A.T.O.T..',
    '.O........',
  ),
  row('document.ocr_reclassify', 'Documents', 'Correct OCR auto-classification', 'A....OT..', '..T.......'),
  // Compliance
  row('verification.enter', 'Compliance', 'Enter VOE/VOI/VOA/VOD results', 'A.....TT.', 'T.........'),
  row('verification.read', 'Compliance', 'View verification results', 'A.T.O.TTT', 'T.........'),
  row('ofac.run', 'Compliance', 'Record an OFAC screening result', 'A.....T..', 'T.........'),
  row('ofac.read', 'Compliance', 'View OFAC screening results', 'A.T...TTT', 'T.........'),
  row('ofac.override', 'Compliance', 'Override an OFAC block', '.........'),
  row(
    'aml_kyc.enter',
    'Compliance',
    'Enter identity / PEP / adverse media results',
    'A........',
    'T.........',
  ),
  row('aml_kyc.read', 'Compliance', 'View AML/KYC results and risk score', 'A.T....TT', 'T.........'),
  row('fraud_report.upload', 'Compliance', 'Upload a fraud report', 'A.....T..', 'T.........'),
  row('fraud_flag.read', 'Compliance', 'View fraud flags', 'A.T...TTT', 'T.........'),
  row('fraud_flag.resolve', 'Compliance', 'Resolve or clear a fraud flag', 'A......T.', 'T.........'),
  row(
    'compliance_setting.configure',
    'Compliance',
    'Configure tenant compliance settings',
    'ATT......',
    'T.........',
  ),
  row('global_compliance.configure', 'Compliance', 'Configure platform-wide compliance rules', 'A........'),
  // Consent
  row('consent.read', 'Consent', 'View consent records', 'A.TBOOT..', 'TOT.O.....'),
  row('consent.capture', 'Consent', 'Send an Ask-Permission consent link', 'A...OO...', '.OT.O.....'),
  row('consent.override', 'Consent', 'Manually mark a contact as consented', '.........'),
  row('consent.revoke_record', 'Consent', 'Record an opt-out or revocation', 'A.T.OO...', 'TOT.O.....'),
  row('dnc.read', 'Consent', 'View DNC status', 'A.TBOO...', 'TOT.O.....'),
  row('dnc.internal_add', 'Consent', 'Add a number to the internal DNC list', 'A.T.O....', 'TO........'),
  row('dnc.bulk_scrub', 'Consent', 'Run bulk DNC scrubbing', 'A.T......', 'T.........'),
  row('dnc.remove', 'Consent', 'Remove a number from internal DNC', 'A.T......', 'T.........'),
  // Pipelines
  row('pipeline.template.create_global', 'Pipelines', 'Create system-wide default templates', 'A........'),
  row('pipeline.template.push', 'Pipelines', 'Push templates to tenants', 'AT.......'),
  row('pipeline.create', 'Pipelines', 'Create a pipeline for own account', 'ATT......'),
  row('pipeline.update', 'Pipelines', 'Modify stages, fields, sequences', 'ATT......'),
  row('pipeline.lock', 'Pipelines', 'Lock structure against tenant edits', 'AT.......'),
  row('pipeline.delete', 'Pipelines', 'Delete a pipeline', 'ATT......'),
  row('stage_task.configure', 'Pipelines', 'Configure stage tasks and exit gates', 'ATT......'),
  // Tasks
  row('task.create', 'Tasks', 'Create a task', 'A.TBOOOOO', 'OOOOOT....'),
  row('task.read', 'Tasks', 'View tasks', 'A.TBOOOOO', 'OOOOOT.LLL'),
  row('task.update', 'Tasks', 'Edit a task', 'A.TBOOOOO', 'OOOOOT....'),
  row('task.complete', 'Tasks', 'Mark a task complete', 'A.TBOOOOO', 'OOOOOT.LLL'),
  row('task.assign', 'Tasks', 'Assign or reassign a task', 'A.TBO.T..', '.O...T....'),
  row('task.snooze', 'Tasks', 'Snooze or reschedule a task', 'A.TBOOOOO', 'OOOOO.....'),
  row('task.snooze_compliance', 'Tasks', 'Snooze a hard compliance task', '.........'),
  row('task.recurring.manage', 'Tasks', 'Create and manage recurring tasks', 'A.TB.....', '.....T....'),
  row(
    'task.scheduled_hidden.create',
    'Tasks',
    'Create a task hidden until its trigger date',
    'A.TB.....',
    '.....T....',
  ),
  // Comms
  row('comm.sms.send', 'Comms', 'Send SMS', 'A.T.OOT..', '.OT.O.....'),
  row('comm.email.send', 'Comms', 'Send email', 'A.T.OOT..', '.OT.O.....'),
  row('comm.call.place', 'Comms', 'Place a call from the CRM', 'A.T.OO...', '.OT.O.....'),
  row('comm.recording.read', 'Comms', 'Access call recordings', 'A.TBO....', 'TO........'),
  row('comm.team_inbox.access', 'Comms', 'Access the shared team inbox', 'A.TBTT...', '.TT.T.....'),
  row('comm.template.manage', 'Comms', 'Create and manage message templates', 'ATTB.....'),
  row('comm.sequence.configure', 'Comms', 'Configure follow-up sequences and cadences', 'A.TB.....'),
  row('comm.call_window.configure', 'Comms', 'Set team call windows', 'ATTB.....'),
  row('comm.frequency_cap.configure', 'Comms', 'Set SMS/email frequency caps', 'ATTB.....'),
  // AI
  row('ai.model.train', 'AI', 'Train, test and deploy predictive models', 'A........'),
  row('ai.governance.configure', 'AI', 'Set global AI guardrails', 'A........'),
  row('ai.behavioral_workspace.access', 'AI', 'Access the behavioural data workspace', 'A........'),
  row('ai.toggle.tenant', 'AI', 'Enable/disable AI per tenant and module', 'ATT......'),
  row('ai.hitl.approve', 'AI', 'Approve AI-drafted content before send', 'A...OOT..', '.OT.......'),
  row(
    'ai.voice_schedule.approve',
    'AI',
    'Approve AI call schedules (pre or on-time)',
    'A.TBO....',
    '.O........',
  ),
  row('ai.output.consume', 'AI', 'View AI scores, drafts and suggestions', 'A.TBOOOOO', 'OOOOO.....'),
  row('ai.call_logic.configure', 'AI', 'Configure AI call flows and scripts', 'A........'),
  // Partners
  row('partner.create', 'Partners', 'Create a referral partner profile', 'A.TB.....'),
  row('partner.read', 'Partners', 'View partner records', 'A.TBO....', '.O........'),
  row('partner.update', 'Partners', 'Edit partner profile', 'A.TB.....'),
  row('partner.deactivate', 'Partners', 'Deactivate or suspend a partner', 'A.TB.....'),
  row('partner.assign_owner', 'Partners', 'Assign partner to a fixed LO/Realtor', 'A.TB.....'),
  row('partner.fee.toggle', 'Partners', 'Enable fee agreement for a partner', 'A.T......'),
  row('partner.fee.trigger', 'Partners', 'Trigger a referral fee record on close', 'A.T.O....', '.O........'),
  row('partner.portal.control', 'Partners', 'Activate or revoke partner portal access', 'A.TB.....'),
  row(
    'partner.report.read',
    'Partners',
    'Partner pipeline, conversion, fee reports',
    'A.TBO....',
    '.O....S...',
  ),
  // Lenders
  row('lender.read', 'Lenders', 'View lender profiles and guidelines', 'A.TBT.TTT'),
  row('lender.manage', 'Lenders', 'Create and edit lender profiles', 'A.TB.....'),
  row('lender.ae_contact.manage', 'Lenders', 'Manage AE contact records', 'A.TBT....'),
  row('lender.performance.read', 'Lenders', 'Lender submission and success reports', 'A.TBT.T..'),
  // Vendors
  row('vendor.read', 'Vendors', 'View the vendor directory', 'A.TBT....', '.TT.T.....'),
  row('vendor.manage', 'Vendors', 'Add and edit vendor records', 'A.TB.....', '.O........'),
  row('vendor.refer', 'Vendors', 'Refer a vendor to a client (logged)', 'A...O....', '.OT.......'),
  row('vendor.list.share', 'Vendors', 'Share a curated vendor list', 'A.T.O....', '.O........'),
  // Realtor
  row('property.create', 'Realtor', 'Create a property record', 'A.T......', '.TT.......'),
  row('property.read', 'Realtor', 'View property records', 'A.TB.....', '.TTTT...LL'),
  row('property.update', 'Realtor', 'Edit property records', 'A.T......', '.OT.......'),
  row('listing.create', 'Realtor', 'Create a listing', 'A.T......', '.OT.......'),
  row('listing.read', 'Realtor', 'View listings', 'A.TB.....', '.TTT.....L'),
  row('listing.activate', 'Realtor', 'Publish a listing (set Active)', 'A........', '.O........'),
  row('listing.price_change', 'Realtor', 'Execute a price change', 'A........', '.O........'),
  row('listing.mls_publish', 'Realtor', 'Push a listing to MLS/IDX', 'A........', '.OT.......'),
  row('listing.performance.read', 'Realtor', 'Listing views, inquiries, showings', 'A.TB.....', '.OTT.....L'),
  row('showing.schedule', 'Realtor', 'Schedule or request a showing', 'A........', '.OT.O...L.'),
  row('showing.read', 'Realtor', 'View showing schedule and history', 'A.TB.....', '.OTTO...LL'),
  row('showing.feedback.capture', 'Realtor', 'Record showing feedback', 'A........', '.OT.......'),
  row('showing.feedback.share', 'Realtor', 'Release feedback to the seller', 'A........', '.O........'),
  row('offer.create', 'Realtor', 'Prepare an offer', 'A........', '.OT.......'),
  row('offer.read', 'Realtor', 'View offers and version history', 'A.TB.....', '.OTT....LL'),
  row('offer.submit', 'Realtor', 'Submit an offer to the other side', 'A........', '.O........'),
  row('offer.counter', 'Realtor', 'Create and submit a counteroffer', 'A........', '.O........'),
  row('offer.decide', 'Realtor', 'Accept / reject / request changes', 'A........', '.O......LL'),
  row('offer.status.update', 'Realtor', 'Set offer status', 'A........', '.OT.......'),
  row('transaction.create', 'Realtor', 'Create a transaction record', 'A.T......', '.OT.......'),
  row('transaction.read', 'Realtor', 'View a transaction', 'A.TB.....', '.OTT....LL'),
  row('transaction.update', 'Realtor', 'Edit transaction data', 'A.T......', '.OT.......'),
  row('timeline.read', 'Realtor', 'View the deal-room timeline', 'A.TB.....', '.OTT....LL'),
  row(
    'timeline.deadline.edit',
    'Realtor',
    'Extend or amend a contractual deadline',
    'A........',
    '.OT.......',
  ),
  row('contingency.clear', 'Realtor', 'Clear or waive a contingency', 'A........', '.O........'),
  row('commission.read', 'Realtor', 'View commission figures', 'A.TB.....', '.OT.......'),
  row('commission.split.approve', 'Realtor', 'Approve a commission split', 'A.T......', '...T......'),
  // Portals
  row('portal.borrower.access', 'Portals', 'Use the borrower portal', '.........', '.......S..'),
  row('portal.client.access', 'Portals', 'Use the buyer/seller portal', '.........', '........SS'),
  row('portal.partner.access', 'Portals', 'Use the referral partner portal', '.........', '......S...'),
  row('portal.borrower.activate', 'Portals', 'Activate a borrower portal', 'A.T.O.T..'),
  row(
    'portal.realtor_access.grant',
    'Portals',
    'Set realtor access tier on a loan',
    'A...O....',
    '.......S..',
  ),
  row('portal.client.activate', 'Portals', 'Activate a buyer/seller portal', 'A.T......', '.OT.......'),
  row('portal.screen_share.request', 'Portals', 'Request a screen-share session', '.........', '.......SSS'),
  row(
    'portal.screen_share.control',
    'Portals',
    'Take screen control (client-granted)',
    'A...O.T..',
    '.OT.......',
  ),
  // Reports
  row('report.own_production', 'Reports', 'Own production and activity', 'A.TBSSSSS', 'SSSSS.....'),
  row(
    'report.team_performance',
    'Reports',
    'Team response time, activity, conversion',
    'A.TB.....',
    '...T......',
  ),
  row('report.tenant_wide', 'Reports', 'All reports scoped to the tenant', 'ATT......'),
  row('report.commission', 'Reports', 'Commission and production analytics', 'A.TBS....', '.S.T......'),
  row('report.campaign', 'Reports', 'Campaign and lead-source ROI', 'A.TB.....'),
  row('report.projection.configure', 'Reports', 'Set stage probabilities and forecast rules', 'A.T......'),
  row('report.goal.set', 'Reports', 'Set monthly/yearly targets', 'A.TB.....'),
  row('report.projection.read', 'Reports', 'View projected revenue and units', 'A.TBS....', '.S.T......'),
  row('report.export', 'Reports', 'Export report data (logged)', 'A.TB.....'),
  row('search.global', 'Reports', 'Smart global search', 'A.TBOOOOO', 'OOOOO.....'),
  row('dashboard.configure', 'Reports', 'Define which widgets each role may use', 'ATT......'),
  row(
    'dashboard.customize',
    'Reports',
    'Arrange own dashboard from allowed widgets',
    'A.TBSSSSS',
    'SSSSSS....',
  ),
  // Billing
  row('billing.platform.manage', 'Billing', 'Platform-level billing and revenue share', 'A........'),
  row('billing.subtenant.manage', 'Billing', 'Bill and collect from sub-tenants', 'AT.......'),
  row('billing.tenant.manage', 'Billing', 'Manage own tenant subscription', 'ATT......'),
  row('billing.addon.activate', 'Billing', 'Activate or deactivate add-ons', 'ATT......'),
  row('billing.credits.topup', 'Billing', 'Purchase credit top-ups', 'ATT......'),
  row('billing.wallet.read', 'Billing', 'View credit balance and consumption', 'ATTB.....'),
  row('billing.ledger.read', 'Billing', 'Read the immutable transaction ledger', 'ATT......'),
  row('billing.discount.apply', 'Billing', 'Apply discounts, credits or prorations', 'AT.......'),
  // HR
  row('hr.attendance.clock', 'HR', 'Clock in/out and record breaks', '..SSSSSSS', 'SSSSSS....'),
  row('hr.attendance.read_own', 'HR', 'View own attendance record', '..SSSSSSS', 'SSSSSS....'),
  row('hr.attendance.read_team', 'HR', 'View team attendance', 'A.TB.....', '...T.T....'),
  row('hr.attendance.correct', 'HR', 'Submit an attendance correction', 'A.TB.....', '.....T....'),
  row('hr.attendance.approve', 'HR', 'Approve an attendance correction', 'A.TB.....', '.....T....'),
  row('hr.leave.mark', 'HR', 'Mark leave', 'A.TB.....', '.....T....'),
  row('hr.holiday.manage', 'HR', 'Manage the business calendar and holidays', 'A.T......', '.....T....'),
  row('hr.report.read', 'HR', 'Attendance summary and exception reports', 'A.TB.....', '.....T....'),
  row(
    'hr.productivity_dashboard.read',
    'HR',
    'Attendance vs productivity dashboard',
    'A.T......',
    '.....T....',
  ),
  row('hr.export', 'HR', 'Export HR and attendance data (logged)', 'A.T......', '.....T....'),
  // Marketing
  row('marketing.campaign.create', 'Marketing', 'Create email/SMS campaigns', 'A.TBO....', '.O........'),
  row('marketing.campaign.send', 'Marketing', 'Send or schedule a campaign', 'A.TBO....', '.O........'),
  row('marketing.template.manage', 'Marketing', 'Manage marketing templates', 'ATTB.....'),
  row('marketing.social.publish', 'Marketing', 'Publish to social platforms', 'A.TBO....', '.O........'),
  row('marketing.asset.manage', 'Marketing', 'Manage the digital asset library', 'A.TBO....', '.O........'),
  row('video.edit', 'Marketing', 'Create and edit videos', 'A.TBO....', '.O..O.....'),
  row('video.render_export', 'Marketing', 'Render and export video', 'A.TBO....', '.O..O.....'),
  row(
    'marketing.suppression.manage',
    'Marketing',
    'Manage bounce and unsubscribe suppression',
    'A.T......',
    'T.........',
  ),
]
