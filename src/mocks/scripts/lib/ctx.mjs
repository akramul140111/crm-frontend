// Shared generator context: table registry, ID counters, date / money / math helpers.
// Everything here is deterministic so that re-running the generator produces identical output.
import crypto from 'node:crypto'

export const SNAPSHOT = '2026-10-20T16:00:00Z'
export const SNAPSHOT_DATE = '2026-10-20'
export const CURRENCY = 'USD'

// Polymorphic type discriminator -> entity name. Used by `poly` relationship specs.
export const TYPE_MAP = {
  AUTH_CREDENTIAL: 'AuthCredential',
  USER_SESSION: 'UserSession',
  PORTAL_SESSION: 'PortalSession',
  SSO_CONFIGURATION: 'SsoConfiguration',
  MFA_FACTOR: 'MfaFactor',
  TRUSTED_DEVICE: 'TrustedDevice',
  PASSWORD_RESET: 'PasswordResetRequest',
  TENANT: 'Tenant',
  RESELLER: 'Reseller',
  USER: 'User',
  TEAM: 'Team',
  ROLE: 'Role',
  CONTACT: 'Contact',
  LEAD: 'Lead',
  MORTGAGE_LOAN: 'MortgageLoan',
  BORROWER: 'Borrower',
  CO_BORROWER: 'CoBorrower',
  BUYER: 'Buyer',
  SELLER: 'Seller',
  CO_CLIENT: 'CoClient',
  REFERRAL_PARTNER: 'ReferralPartner',
  PROPERTY: 'Property',
  LISTING: 'PropertyListing',
  SHOWING: 'PropertyShowing',
  OFFER: 'Offer',
  COUNTEROFFER: 'Counteroffer',
  TRANSACTION: 'Transaction',
  TRANSACTION_MILESTONE: 'TransactionMilestone',
  LOAN_DOCUMENT: 'LoanDocument',
  LOAN_CONDITION: 'LoanCondition',
  LOAN_MILESTONE: 'LoanMilestone',
  TASK: 'Task',
  APPOINTMENT: 'Appointment',
  COMMUNICATION: 'Communication',
  SMS_LOG: 'SmsLog',
  CALL_LOG: 'CallLog',
  EMAIL_LOG: 'EmailLog',
  AI_EXECUTION: 'AiExecutionLog',
  AI_DRAFT: 'AiDraft',
  AI_VOICE_CALL: 'AiVoiceCallSchedule',
  INVOICE: 'Invoice',
  SUBSCRIPTION: 'Subscription',
  PAYMENT: 'PaymentTransaction',
  BILLING_ADJUSTMENT: 'BillingAdjustment',
  CAMPAIGN: 'MarketingCampaign',
  SUPPORT_TICKET: 'SupportTicket',
  PIPELINE: 'Pipeline',
  PIPELINE_STAGE: 'PipelineStage',
  WORKFLOW_AUTOMATION: 'WorkflowAutomation',
  PORTAL_ACCOUNT: 'PortalAccount',
  USAGE_WALLET: 'UsageWallet',
  USAGE_RECORD: 'UsageRecord',
  CREDIT_PACKAGE_PURCHASE: 'WalletLedgerEntry',
  FRAUD_REPORT: 'FraudReport',
  VERIFICATION_REPORT: 'VerificationReport',
  AUS_FINDING: 'AusFinding',
  OFAC_SCREENING: 'OfacScreening',
  AML_KYC_CHECK: 'AmlKycCheck',
  FINANCIAL_ASSESSMENT: 'FinancialAssessment',
  DOCUMENT_EXTRACTION: 'DocumentExtraction',
  TENANT_SETTING: 'TenantSetting',
  PLATFORM_SETTING: 'PlatformSetting',
  MODULE: 'Module',
  CONSENT_RECORD: 'ConsentRecord',
  REFERRAL_FEE: 'ReferralFee',
  ESIGNATURE_REQUEST: 'EsignatureRequest',
  LENDER: 'Lender',
  LENDER_MATCH: 'LenderMatch',
  ATTENDANCE_RECORD: 'AttendanceRecord',
  INTEGRATION_CONFIGURATION: 'IntegrationConfiguration',
  CREDIT_RISK_ALERT: 'CreditRiskAlert',
  PROPERTY_INQUIRY: 'PropertyInquiry',
  OPEN_HOUSE: 'OpenHouseEvent',
  ESCALATION: 'Escalation',
  PORTAL_MESSAGE: 'PortalMessage',
  SUBSCRIPTION_PLAN: 'SubscriptionPlan',
  IMPERSONATION_SESSION: 'ImpersonationSession',
  DNC_ENTRY: 'DncEntry',
  PERMISSION: 'Permission',
  ROLE_PERMISSION: 'RolePermission',
  WEBHOOK: 'Webhook',
  REPORT_DEFINITION: 'ReportDefinition',
  ATTENDANCE_CORRECTION: 'AttendanceCorrection',
  VENDOR: 'Vendor',
  VENDOR_REFERRAL: 'VendorReferral',
  RETENTION_SCHEDULE: 'RetentionSchedule',
  LOAN_SCENARIO: 'LoanScenario',
  UNDERWRITING_REVIEW: 'UnderwritingReview',
  RISK_FLAG: 'RiskFlag',
  LOS_DECISION: 'LosDecision',
  AI_INSIGHT: 'AiInsight',
  AI_SUGGESTION: 'AiSuggestion',
  TEAM_ANNOUNCEMENT: 'TeamAnnouncement',
  TEAM_MEETING: 'TeamMeeting',
  COMMISSION_RECORD: 'CommissionRecord',
  PROCESSING_FEE: 'ProcessingFee',
  RESELLER_REVENUE_SHARE: 'ResellerRevenueShare',
  SCREEN_SHARE: 'ScreenShareSession',
  CHECKLIST_ITEM: 'ChecklistItem',
  SEQUENCE_ENROLLMENT: 'SequenceEnrollment',
  LEAD_ROUTING_RULE: 'LeadRoutingRule',
}

const tables = []
const byEntity = new Map()
const pending = new Map()
const counters = new Map()

/** Register a table (one JSON file). Records collected earlier via collect() are appended. */
export function table(def, records = []) {
  if (byEntity.has(def.entity)) throw new Error(`Duplicate entity ${def.entity}`)
  const extra = pending.get(def.entity) || []
  pending.delete(def.entity)
  let rows = [...records, ...extra]
  if (def.sort !== false) rows = rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  if (!rows.length) throw new Error(`Empty table ${def.entity}`)
  const t = { ...def, records: rows }
  tables.push(t)
  byEntity.set(def.entity, rows)
  return rows
}
/** Add a record to an entity whose table will be emitted later by another module. */
export function collect(entity, rec) {
  if (byEntity.has(entity)) throw new Error(`Table ${entity} already emitted; cannot collect`)
  if (!pending.has(entity)) pending.set(entity, [])
  pending.get(entity).push(rec)
  return rec
}
export const collected = (entity) => pending.get(entity) || []
export const pendingEntities = () => [...pending.keys()]
export const allTables = () => tables
export function all(entity) {
  const r = byEntity.get(entity)
  if (!r) throw new Error(`Table not yet emitted: ${entity}`)
  return r
}
export function find(entity, id) {
  const r = all(entity).find((x) => x.id === id)
  if (!r) throw new Error(`Missing ${entity} ${id}`)
  return r
}
export function nextId(prefix) {
  const n = (counters.get(prefix) || 0) + 1
  counters.set(prefix, n)
  return `${prefix}_${String(n).padStart(3, '0')}`
}
export const id = (prefix, n) => `${prefix}_${String(n).padStart(3, '0')}`

// ---------- dates ----------
export const at = (date, time = '14:00') => `${date}T${time.length === 5 ? time + ':00' : time}Z`
const fmt = (d) => d.toISOString().replace('.000Z', 'Z')
export function addDays(s, n) {
  const dateOnly = s.length === 10
  const d = new Date(dateOnly ? s + 'T00:00:00Z' : s)
  d.setUTCDate(d.getUTCDate() + n)
  return dateOnly ? d.toISOString().slice(0, 10) : fmt(d)
}
export function addMinutes(s, m) {
  const d = new Date(s)
  d.setUTCMinutes(d.getUTCMinutes() + m)
  return fmt(d)
}
export const addHours = (s, h) => addMinutes(s, h * 60)
export const dateOf = (s) => s.slice(0, 10)
export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000)

// ---------- math ----------
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100
export const pct = (a, b) => (b === 0 ? 0 : r2((a / b) * 100))
/** Standard amortized monthly principal & interest payment. */
export function pmt(principal, annualRatePct, months) {
  const r = annualRatePct / 100 / 12
  if (r === 0) return r2(principal / months)
  return r2((principal * r) / (1 - Math.pow(1 + r, -months)))
}
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex')

// ---------- fictional contact data ----------
const AREAS = ['303', '720', '512', '614', '404', '312', '646', '415', '617', '702', '206', '480']
let phoneSeq = 0
/** Fictional phone numbers in the reserved 555-0100..0199 range. */
export function phone() {
  const i = phoneSeq++
  return `+1-${AREAS[Math.floor(i / 100) % AREAS.length]}-555-01${String(i % 100).padStart(2, '0')}`
}
export const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '')
export const mail = (first, last, domain = 'example.com') => `${slug(first)}.${slug(last)}@${domain}`
/** Documentation-range IPs (RFC 5737). */
export const ip = (n, net = 3) => `${['', '192.0.2', '198.51.100', '203.0.113'][net]}.${(n % 250) + 2}`
export const fileUrl = (path) => `https://files.example.com/mock/${path}`
