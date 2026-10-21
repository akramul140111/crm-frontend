# PDF Requirements Coverage

Source: **Features of Mortgage and Real Estate CRM V2.pdf** (32 pages; the document itself is titled "CRM Feature - V1 / Phase 1 | Web & Mobile App"). Page numbers below were verified against the PDF text; section headings use the PDF's own numbering.

Coverage legend:

- **Complete** - every item in the section has records that a UI can render and filter, with relationships to the rest of the dataset.
- **Partial** - represented, but some behavior can only be shown by an API, a running integration or business logic (stated in Notes).
- **Not applicable** - cannot be meaningfully expressed as static mock data, or depends on a document that was not provided.

Every JSON path below is relative to the dataset root. `MOCK_DATA_INDEX.json` lists the exact record counts and PDF references per file.

---

## Phase 1 introduction (p.1)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| Unified features for Mortgage CRM and Realtor CRM, controlled by license-based permissions | `03-tenant-management/tenants.json` (`verticals`), `04-users-roles-permissions/users.json` (`licenseType`), `seat-allocations.json`, `roles.json` (`verticals`) | Complete | Tenants are MORTGAGE, REALTOR or HYBRID (tenant_004 has both). Validator check `LICENSE_VERTICAL` enforces that user licenses match tenant verticals. |

## Layer 1 - Platform Foundation & Governance (p.1-10)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| Guiding principles: RBAC at API + UI, scoped by Tenant ID and Team ID, immutable trails, zero-leakage queries (p.1) | `permissions.json` (`enforcedAt`), `role-permissions.json`, every tenant-scoped file (`tenantId`), `leads.json`/`mortgage-loans.json` (`teamId`), `19-compliance/audit-logs.json` | Partial | Data carries the scoping keys and the validator enforces tenant isolation across every FK. Actual middleware/rate-limiter enforcement is API logic. |
| 1.1 Action-based CRUD permissions (p.1) | `04-users-roles-permissions/permissions.json`, `role-permissions.json` | Complete | 176 resource x action permissions; 610 ALLOW/DENY grants with data scope (PLATFORM / RESELLER_TENANTS / TENANT / TEAM / ASSIGNED / OWN / ACCESS_TIER). `basis` marks PDF vs ASSUMPTION. |
| 1.1 Preset role templates: Mortgage LO, Processor, Realtor, Assistant, Branch Manager (p.1) | `roles.json` (`isPreset`) | Complete | `role_loan_officer`, `role_loan_processor`, `role_realtor`, `role_assistant`, `role_branch_manager`. |
| 1.1 Custom role builder - "Allow view lead + Restrict view credit report"; Processors may add conditions; Realtors cannot view loan files (p.2) | `roles.json` (`role_assistant_lo`, `clonedFromRoleId`), `role-permissions.json` DENY rows, `19-compliance/access-logs.json` (PERMISSION_DENIED) | Complete | Assistant LO is a tenant_001 custom role cloned from Assistant with DENY on credit report and full loan file; Realtor has DENY on `mortgage_loan`; a Realtor (user_042) permission-denied event is logged. |
| 1.1 Data scoping "The Wall" / visibility limits (p.2) | `tenantId`/`teamId` keys, `lead-collaborators.json`, `role-permissions.json` (`dataScope`) | Partial | Query-time filtering is API logic; `api/collections.ts` provides a `forTenant()` helper. |
| 1.1 MFA, session logging, IP restrictions (p.2) | `user-sessions.json`, `ip-access-rules.json`, `19-compliance/access-logs.json`, `tenant-settings.json` (`security`) | Complete | Includes IP_BLOCKED, MFA, forced logout, idle timeout events. |
| 1.1 Admin impersonation (Login-As) logged with timestamp, admin ID, target user ID (p.2) | `impersonation-sessions.json`, `audit-logs.json` (IMPERSONATION_STARTED/ENDED, `impersonatedByUserId`) | Complete | One session is still ACTIVE for UI testing. |
| 1.1 Cross-tenant isolation; Developer note zero-leakage + rate limiter (p.2) | All tenant-scoped files; `platform-settings.json` (`queries.requireTenantScope`, rate limiter) | Partial | Enforcement is runtime behavior; the dataset contains no cross-tenant links (validator `TENANT_ISOLATION`). |
| 1.2 Tier A - provision / suspend White-Label partners (p.2) | `02-white-label-reseller/resellers.json` | Complete | reseller_003 is SUSPENDED. |
| 1.2 Tier A - toggle Mortgage vs Realtor CRM globally; module status active/trial/suspended; add-ons; usage caps; optional modules (outbound dialing, live transfer, AI voice) (p.2) | `01-platform-administration/modules.json`, `03-tenant-management/tenant-module-activations.json`, `subscription-plans.json` | Complete | |
| 1.2 Tier A - system-wide templates, permissions, compliance settings (p.2) | `platform-settings.json`, `17-communication/communication-templates.json` (tenantId null), `pipelines.json` (system templates) | Complete | |
| 1.2 Tier A - call routing, escalation rules, queue limits (p.2) | `01-platform-administration/call-routing-rules.json` | Complete | |
| 1.2 Tier A - incoming / outgoing webhooks (p.2) | `01-platform-administration/webhooks.json` | Complete | Includes a FAILING webhook; secrets are vault reference placeholders. |
| 1.2 Tier A - AI model & predictive governance (behavioral data workspace, train/test/deploy, monitor scoring, AI call flows) (p.2-3) | `18-ai-features/ai-models.json`, `ai-execution-logs.json`, `ai-voice-call-schedules.json`, `audit-logs.json` (AI_MODEL_DEPLOYED) | Partial | Model training itself is not representable; registry + transparency logs are. |
| 1.2 Tier A - Compliance & Audit Workspace: consent overrides, DNC release requests, blocked outreach, AI activity logs, mandatory consent checks (p.3) | `19-compliance/dnc-release-requests.json`, `compliance-checks.json`, `consent-records.json`, `ai-execution-logs.json` | Complete | User-level consent overrides are not permitted (PDF 1.3) - release requests are reviewed by the Super Admin. |
| 1.2 Tier A - access all reports, recordings, call data across tenants (p.3) | `17-communication/call-logs.json` (`recordingUrl`), `25-dashboard-reporting/report-results.json` (tenantId null = cross-tenant) | Complete | |
| 1.2 Tier A - Stripe + Chargebee, suspension/activation logic (p.3) | `23-billing-finance/subscriptions.json`, `payment-transactions.json`, `01-platform-administration/system-jobs.json`, `20-integrations/integration-configurations.json` | Complete | tenant_007 is suspended after failed payments. |
| 1.2 Tier A - real-time financial dashboard: commissions, processing fees, closed-loan revenue; reseller commissions (p.3) | `24-financial-governance/commission-records.json`, `processing-fees.json`, `reseller-revenue-shares.json`, `25-dashboard-reporting/dashboard-metrics.json` (PLATFORM) | Complete | |
| 1.2 Tier A - billing automation: auto invoices, detect errors/duplicates, payment reminders (SMS/email), plan-change suggestions, downgrade read-only, reconcile & flag mismatches, discounts/credits/prorations, financial reports (p.3) | `invoices.json`, `invoice-items.json`, `billing-anomalies.json`, `billing-adjustments.json`, `26-notifications-support/notifications.json` (PAYMENT_DUE), `18-ai-features/ai-suggestions.json` (PLAN_UPGRADE), `tenants.json` (`readOnlyFeatures`), `tenant-module-activations.json` (READ_ONLY), `report-results.json` (PLATFORM_FINANCIAL) | Complete | Duplicate charge + refund, repeated failed payments, payment mismatch; tenant_006 downgrade with prorated refund and read-only e-sign/AI drafting. |
| 1.2 Tier A - immutable transaction ledger (p.3) | `24-financial-governance/transaction-ledger.json` | Complete | Append-only, SHA-256 hash-chained (validator `LEDGER_HASH_CHAIN`). |
| 1.2 Tier B - branding: CNAME/custom domains, logos, CSS themes, email sender identity, SMS caller ID, portal branding (p.3) | `white-label-configurations.json`, `domain-settings.json`, `sender-identities.json` | Complete | Domains include VERIFIED / PENDING_DNS / FAILED. |
| 1.2 Tier B - sub-tenants, pricing tiers Bronze/Gold/Platinum/Enterprise, hard limits on users & features, custom plan packages & invoicing, billing/collection (p.3-4) | `tenants.json` (`resellerId`), `subscription-plans.json` (incl. reseller custom packages), `tenant-module-activations.json`, `subscriptions.json`, `invoices.json` (`billedBy` RESELLER) | Complete | |
| 1.2 Tier B - own Stripe/Chargebee with platform application fee deducted at transaction (p.4) | `reseller-payment-gateways.json`, `reseller-revenue-shares.json` | Complete | Share % per reseller is an assumption (PDF gives no number). |
| 1.2 Tier B - portfolio oversight; hard limits (no AI governance, no global compliance, no outside audit logs, no lead data unless granted, no source code) (p.4) | `role-permissions.json` (WLA DENY rows, RESELLER_TENANTS scope), `25-dashboard-reporting/dashboard-layouts.json` (RESELLER) | Partial | The tenant-granted exception for lead data has no defined mechanism in the PDF; modeled as DENY only. |
| 1.2 Tier C - user & role management, custom roles, CRUD matrix, cross-role visibility, seat re-allocation, sub-team hierarchy (p.4) | `users.json`, `roles.json`, `role-permissions.json`, `teams.json` (`parentTeamId`), `team-memberships.json`, `seat-allocations.json`, `audit-logs.json` (SEAT_REALLOCATED) | Complete | |
| 1.2 Tier C - team oversight: activity logs, templates, round-robin & performance routing, pipeline/automation templates, call windows & SMS caps (p.4) | `audit-logs.json`, `communication-templates.json`, `05-lead-management/lead-routing-rules.json`, `workflow-automations.json`, `tenant-settings.json` (`callWindow`, `frequencyCaps`), `call-routing-rules.json` | Complete | |
| 1.2 Tier C - account billing, bulk export, reports/recordings/analytics (p.4) | `subscriptions.json`, `invoices.json`, `audit-logs.json` (BULK_EXPORT), `report-results.json` | Partial | Export files themselves are not generated. |
| 1.3 No-code module manager, usage caps, per-tenant API & upload rate limits (p.5) | `tenant-module-activations.json` (`usageCap`), `tenant-settings.json` (`rateLimits`), `subscription-plans.json` (`apiRateLimitPerMinute`) | Complete | |
| 1.3 Dynamic call windows in lead local time zone (p.5) | `tenant-settings.json` (`callWindow`), `contacts.json` (`timezone`), `workflow-execution-logs.json` (SKIPPED: OUTSIDE_CALL_WINDOW), `compliance-checks.json` (CALL_WINDOW) | Complete | |
| 1.3 Consent Vault - timestamp + IP + source, versioning, duration, mandatory enforcement (p.5) | `19-compliance/consent-records.json`, `consent-disclosure-versions.json` | Complete | Append-only; revocations / expirations are superseding rows. 12-month validity is an assumption. Validator `CONSENT_BEFORE_OUTREACH` checks every delivered outbound message. |
| 1.3 Ask-permission flows and dedicated consent page (p.5) | `19-compliance/consent-requests.json`, `communication-templates.json` (consent template) | Complete | Pending, completed and expired requests. |
| 1.3 SMS / AI voice / email frequency caps; credit bundles or auto-payment with hard limits (p.5) | `tenant-settings.json` (`frequencyCaps`), `compliance-checks.json` (FREQUENCY_CAP), `24-financial-governance/credit-packages.json`, `usage-wallets.json` (`hardUsageLimit`, `autoPaymentEnabled`) | Complete | |
| 1.3 AI safety: HITL review, per-tenant & per-module AI toggles, rate & underwriting guardrails, summarization toggle (p.5-6) | `tenant-settings.json` (`hitlRequired`, `aiToggles`), `platform-settings.json` (AI_GOVERNANCE), `18-ai-features/ai-drafts.json`, `ai-guardrail-events.json`, `call-logs.json` (`aiSummary`) | Complete | A draft quoting a rate is BLOCKED_GUARDRAIL; underwriting decisions are human only. |
| 1.3 Milestone triggers; SLA timers & escalation ("untouched 2+ days") (p.6) | `15-pipeline-workflow/workflow-automations.json`, `workflow-execution-logs.json`, `escalations.json`, `tenant-settings.json` (`slaDefaults`) | Complete | |
| 1.3 All configuration updates logged with user, time, previous values (p.5) | `19-compliance/audit-logs.json` (`changes[].oldValue/newValue`), `pipeline-versions.json` | Complete | |
| 1.4 Partner accounts: profile, license, type, status, fixed LO/Realtor, referral fee toggle (flat / %), portal access, notes & activity log (p.6) | `10-broker-referral-partners/referral-partners.json`, `partner-activity-logs.json`, `14-customer-portals/portal-accounts.json` | Complete | Partners are external single-person accounts (portal accounts, not internal users). |
| 1.4 Lead flow: inbound auto-assign to fixed user + notification; source tagging; outbound referrals; fee on close only when enabled (p.6) | `leads.json` (`referralPartnerId`, `sourceId`), `lead-assignments.json` (PARTNER_FIXED), `outbound-referrals.json`, `referral-fees.json`, `notifications.json` | Complete | Validator `PARTNER_ROUTING`. |
| 1.4 Partner portal: scoped login, lead submission, read-only stage view, personal summary, stage notifications (p.6-7) | `portal-accounts.json`, `portal-access.json`, `portal-activities.json` (SUBMIT_LEAD), `notifications.json` (PARTNER_STAGE_CHANGE), `role-permissions.json` (`role_referral_partner`) | Complete | |
| 1.4 Reports: partner pipeline, conversion, referral fee, outbound referral, partner activity (p.7) | `25-dashboard-reporting/report-definitions.json`, `report-results.json` | Complete | |
| 1.5 Automated billing lifecycle: Stripe/Chargebee, cron activation/expiration, notifications & portal banners, prorated refunds, add-on pricing (p.7) | `subscriptions.json`, `system-jobs.json`, `notifications.json` (PAYMENT_DUE, PAYMENT_CONFIRMATION, PORTAL_BANNER_PAYMENT_DUE), `billing-adjustments.json` (PRORATION_REFUND), `subscription-addons.json` | Complete | |
| 1.5 Manual flows: payment request email, phone payment by accounting, balance management (p.7) | `payment-requests.json`, `payment-transactions.json` (PHONE_MANUAL, `recordedByUserId`), `usage-wallets.json` | Complete | |
| 1.5 Consumption ledger (wallet) + visual dashboard (p.7) | `usage-wallets.json`, `wallet-ledger.json`, `usage-records.json` | Complete | Itemized usage from 2026-10-16; earlier October usage is one aggregate ledger row (documented). |
| 1.5 Advance credit limit, 80/95/100% alerts, auto-lock (p.8) | `usage-wallets.json`, `credit-risk-alerts.json`, `notifications.json`, `audit-logs.json` (WALLET_AUTO_LOCKED) | Complete | tenant_001 80%, tenant_006 95%, tenant_007 100% + locked. |
| 1.6 Action audit (old vs new values), user action logs (p.8) | `19-compliance/audit-logs.json`, `lead-activities.json`, `task-history.json`, `stage-history.json` | Complete | |
| 1.6 Communication archive (p.8) | `17-communication/communications.json`, `email-logs.json`, `sms-logs.json`, `call-logs.json` | Complete | |
| 1.6 AI transparency logs (p.8) | `18-ai-features/ai-execution-logs.json` | Complete | Every AI record links to its log (`aiExecutionLogId`). |
| 1.6 Financial governance: transaction ledger, revenue tracking, commission tracking, processing fees; append-only developer note (p.8-9) | `transaction-ledger.json`, `commission-records.json`, `processing-fees.json`, `revenue-projections.json`; `appendOnly` flag in `schemas/entity-schemas.json` | Complete | Validator rejects `updatedAt` on append-only entities. |
| 1.7 Pipeline permission table (Super Admin / WLA / Team Admin) (p.9) | `role-permissions.json` (`pipeline_template`, `pipeline`), `pipelines.json` (`isTemplate`, `isLocked`, `pushedToTenantIds`) | Complete | |
| 1.7 Mortgage pipelines: default stages; Purchase / Refinance / HELOC / Commercial (p.9-10) | `pipelines.json`, `pipeline-stages.json` | Complete | See ambiguity A3. |
| 1.7 Realtor pipelines: default stages; Buyer / Seller-Listing (p.10) | `pipelines.json`, `pipeline-stages.json` | Complete | See ambiguity A4. |
| 1.7 Custom pipelines; custom mandatory/optional stage tasks; versioning (p.10) | `pipelines.json` (pipeline_016 Rental & Lease), `pipeline-stage-tasks.json`, `pipeline-versions.json`, `tasks.json` (`isMandatoryForStageExit`) | Complete | |
| 1.8 Onboarding & tenant provisioning flow / platform tour (p.10) | `03-tenant-management/tenant-onboarding.json` | Complete | |
| 1.8 Support & escalation access (helpdesk incl. White Label Admins) (p.11) | `26-notifications-support/support-tickets.json`, `support-ticket-messages.json` | Complete | TENANT -> RESELLER -> PLATFORM escalation levels. |

## Authentication (cross-cutting: 1.1 p.2, 1.2 p.2-4, 1.4 p.6-7, 6.3 p.23)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| 1.1 Multi-factor authentication | `27-authentication/mfa-factors.json`, `mfa-challenges.json`, `auth-policies.json` (`mfa`), `auth-credentials.json` (`mfaEnabled`) | Complete | TOTP / SMS / email / recovery codes; one revoked and one pending factor; failed and pending challenges. |
| 1.1 Session logging | `04-users-roles-permissions/user-sessions.json`, `27-authentication/portal-sessions.json`, `login-attempts.json`, `refresh-tokens.json` | Complete | Every session traces back to exactly one successful attempt. |
| 1.1 IP-based access restrictions | `login-attempts.json` (IP_NOT_ALLOWED), `ip-access-rules.json`, `auth-policies.json` (`ipRestrictionEnabled`) | Complete | |
| 1.1 Admin impersonation needs strong verification | `mfa-challenges.json` (STEP_UP linked to each impersonation session) | Partial | Step-up before Login-As is an inferred control. |
| 1.1 RBAC enforced at API middleware and UI rendering | `access-token-claims.json` (effective permissions, roles, tenant, teams, landing route) | Partial | Claims are ready for guards; enforcement is backend/UI logic. |
| 1.4 Partner portal login; access revocation | `auth-credentials.json` (DISABLED, PORTAL_ACCESS_REVOKED), `login-attempts.json` (ACCOUNT_DISABLED) | Complete | |
| 1.5 Auto-lock / suspended accounts | `access-token-claims.json` (`restrictedMode: BILLING_ONLY` for tenant_007) | Partial | The PDF auto-locks outgoing SMS/calls; restricting the UI to billing is an inferred choice. |
| 6.3 1. Access controls: MFA, session management, device/IP tracking | `trusted-devices.json`, `portal-sessions.json` (20-minute idle timeout), `mfa-factors.json`, `login-attempts.json` | Complete | |
| Password policy, lockout, password reset, email verification, refresh tokens, SSO | `auth-policies.json`, `password-reset-requests.json`, `email-verifications.json`, `refresh-tokens.json`, `sso-configurations.json`, `external-identities.json` | Complete (inferred) | Not specified in the PDF; added so login, reset, invite and SSO screens have data. Values are assumptions (ambiguity A17). |

## Layer 2 - Core CRM Infrastructure (p.11-14)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| 2.1 Lead tracking, at-a-glance pipeline, source tracking | `leads.json`, `lead-sources.json`, `pipeline-stages.json` | Complete | |
| 2.1 Tagging & segmentation (Buyer-Co Buyer / Seller-Co Seller / Mortgage Broker (LO) / Hot-Warm-Cold-Dead / custom) | `lead-tags.json`, `lead-tag-assignments.json`, `leads.json` (`temperature`) | Complete | |
| 2.1 One primary agent + multiple collaborators | `lead-collaborators.json` | Complete | Validator `LEAD_COLLABORATORS`. |
| 2.1 Sorting/filtering priority worklist; AI- or rule-driven contact views | `leads.json` (`priorityScore`, `nextFollowUpAt`), `lead-scores.json`, `ai-conversion-predictions.json`, `ai-channel-decisions.json` | Partial | Views are UI logic; data supports them. |
| 2.1 Custom dynamic fields | `custom-field-definitions.json`, `custom-field-values.json` | Complete | |
| 2.1 Duplicate detection + merge | `duplicate-lead-matches.json`, `leads.json` (MERGED, `mergedIntoLeadId`), `contacts.json` (`mergedIntoContactId`) | Complete | |
| 2.1 Bulk actions (assign, tag, stage move, export/import) | `lead-assignments.json` (BULK_ASSIGN enum), `lead-tag-assignments.json` (`appliedBy` BULK_ACTION), `stage-history.json` (BULK_MOVE enum), `audit-logs.json` (BULK_EXPORT), `lead-sources.json` (CSV import) | Partial | Bulk operations are API behavior; their results/logs are present. |
| 2.1 Stage aging + stuck worklist | `leads.json` (`daysInStage`, `isStuck`), `stage-history.json`, `pipeline-stages.json` (`stuckAfterDays`) | Complete | |
| 2.1 Data quality checks (missing phone/email, invalid numbers, bounced email) | `data-quality-flags.json`, `contacts.json` (`phoneValid`, `emailBounced`) | Complete | |
| 2.1 Intent detection (purchase / refi / rate shop / cold) | `leads.json` (`intent`), `ai-insights.json` (INTENT_DETECTED) | Complete | |
| 2.1 Ask-permission consent links | `consent-requests.json`, `consent-records.json` | Complete | |
| 2.1 Customer can have multiple projects | `contacts.json` -> `leads.json` | Complete | Angela Foster (lead_005 + lead_015); hybrid customers Mitchell / Hendricks. |
| 2.1 Routing: round robin, performance-based, speed-to-lead, overflow | `lead-routing-rules.json`, `lead-assignments.json`, `loan-officer-profiles.json` | Complete | |
| 2.2 Shared mechanics: visual pipeline, milestone automation, stuck-file alerts, SLA engine, setup wizard, next-step tasks, escalation, under-contract reminders, contingency deadline alerts | `pipeline-stages.json`, `workflow-automations.json`, `workflow-execution-logs.json`, `escalations.json`, `tenant-onboarding.json`, `pipeline-stage-tasks.json`, `transaction-milestones.json` (`alertDaysBefore`) | Complete | |
| 2.2 Mortgage loan milestones 1-7 (auto/manual trigger; borrower messaging, realtor updates, internal tasks) | `06-mortgage-crm/loan-milestones.json` | Complete | 7 rows per loan; `autoTriggers` flags. |
| 2.2 Realtor stages 1-7 incl. 3A buyer / 3B seller workflows; reopen / recycle / re-engagement | `pipeline-stages.json`, `stage-history.json` (lead_025 Under Contract -> back to Active Buyer), `ai-lead-resurrections.json` | Complete | See ambiguity A4. |
| 2.3 Speed-to-lead tasking, follow-up reminders & sequences, daily outreach tasks, milestone/deadline alerts, escalation | `tasks.json`, `follow-up-sequences.json`, `sequence-steps.json`, `sequence-enrollments.json`, `appointments.json`, `notifications.json` | Complete | |
| 2.4 SMS, email, web phone/click-to-call, team inbox, timeline, auto-logging, AI notes, templates/snippets, consent page | `communications.json` + channel logs, `team-inboxes.json`, `communication-templates.json`, `call-logs.json` (`aiSummary`), `lead-activities.json` | Complete | |
| 2.5 Calendar sync (Google/Outlook), secure email (API/IMAP), channel integrations | `20-integrations/integrations.json`, `integration-configurations.json`, `integration-sync-logs.json`, `appointments.json` / `property-showings.json` (calendar sync fields) | Partial | Live sync requires the integrations. |
| 2.5 Customer-requested screen sharing / control (extra permission) | `14-customer-portals/screen-share-sessions.json`, `consent-records.json` (SCREEN_CONTROL), `modules.json` (`module_screen_share`) | Complete | |

## Layer 3 - Lead Generation & Intake (p.14-15)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| 3.1 Facebook / Google / TikTok / LinkedIn ads; SMS keyword; API aggregators; alerts & triggers; predefined task rules | `lead-sources.json`, `integrations.json`, `21-marketing/sms-keywords.json`, `workflow-automations.json` | Complete | TikTok source is present but inactive (edge case). |
| 3.2 Mortgage sources: LOS export/import (Encompass, Calyx, LendingPad, Byte, Blend, Lending Box, ARIVE, Blue Sage), property inquiry widgets, SMS keyword follow-up, API intake (Zillow, LendingTree, Realtor.com, Homes.com, Bankrate, Credit Karma, NerdWallet), lead-triggered alerts | `lead-sources.json`, `integrations.json`, `integration-configurations.json`, `los-field-mappings.json`, `property-inquiries.json`, `notifications.json` | Complete | |
| 3.3 Realtor sources: IDX/MLS search + saved listings, inquiry + schedule-showing widgets, keyword campaigns ("Text HOME"), referral intake (agent-to-agent + client), API intake (Zillow, Realtor.com, Homes.com, Redfin, IDX, Sierra, Real Geeks) | `lead-sources.json`, `saved-properties.json`, `saved-searches.json`, `property-inquiries.json`, `sms-keywords.json`, `leads.json` | Complete | |
| 3.4 Vendor marketplace (inspectors, lenders, contractors, movers, agent-recommended), booking, referral tracking, AI suggestions by stage | `11-realtor-crm/vendors.json`, `vendor-referrals.json`, `vendor-lists.json`, `ai-suggestions.json` (VENDOR) | Complete | |

## Layer 4 - AI Intelligence & Automation (p.16-20)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| 4.1 Conversion prediction 7 / 30 / 90 days | `18-ai-features/ai-conversion-predictions.json` | Complete | Monotonic probabilities (validator `AI_PREDICTIONS`). |
| 4.2 AI drafting (SMS/email/voicemail); nurture bot (scheduling, qualification, note taking) | `ai-drafts.json`, `appointments.json` (`suggestedByAi`), `call-logs.json` (`aiSummary`) | Complete | |
| 4.3 Mortgage AI: automated reminders, communication analysis -> task suggestions, appointment types with pre-appointment summary | `ai-suggestions.json` (TASK), `ai-insights.json` (PRE_APPOINTMENT_SUMMARY), `appointments.json`, `tasks.json` (AI_GENERATED) | Complete | |
| 4.4 Realtor AI: appointment suggestions, reminders, behavioral tracking, engagement scoring (hot/warm/cold), failed-appointment reschedule until under contract | `property-interactions.json`, `lead-scores.json`, `ai-insights.json` (INTEREST_SIGNAL), `property-showings.json` (RESCHEDULED chain), `workflow-automations.json` | Complete | |
| 4.5 A Document intake: OCR + NLP, identify doc types, completeness/risk, extraction with references, flags, AI doc checklist with overrides, AI lender suggestions modifiable by processor, refinance alert next steps | `document-extractions.json`, `loan-documents.json` (`ocrDetectedType`), `processing-checklists.json`, `checklist-items.json`, `lender-matches.json` (REMOVED_BY_PROCESSOR), `ai-insights.json` (REFINANCE_OPPORTUNITY), `ai-suggestions.json` | Complete | |
| 4.5 B Condition management automation | `loan-conditions.json` (`taskId`), `tasks.json`, `workflow-automations.json` (CONDITION_CREATED) | Complete | |
| 4.5 C Income & scenario calculation (DTI, LTV, eligibility, structuring) | `financial-assessments.json`, `loan-scenarios.json`, `mortgage-loans.json` | Complete | Formulas in DATA_RELATIONSHIPS.md; validator `LOAN_MATH`. |
| 4.5 D Compliant communication monitoring | `compliance-checks.json` (RISKY_LANGUAGE), `ai-guardrail-events.json` | Complete | |
| 4.5 E Portal AI assistant (explain conditions, answer questions, 24/7) | `ai-assistant-conversations.json`, `loan-conditions.json` (`plainLanguageExplanation`) | Complete | |
| 4.5 F Lender performance intelligence | `lender-performance-scores.json`, `lender-submissions.json` | Complete | |
| 4.6 Direct lender AI: underwriting support, deal structuring, risk & compliance (VOE, AML, OFAC), borrower communication, sales optimization, internal assistant | `underwriting-reviews.json` (`aiAssisted`), `financial-assessments.json`, `risk-flags.json`, `verification-reports.json`, `aml-kyc-checks.json`, `ofac-screenings.json`, `ai-suggestions.json`, `ai-insights.json` | Complete | |
| 4.7 Conversation memory + context engine | `ai-conversation-memory.json` | Complete | Links to the source communications. |
| 4.8 Multi-channel orchestration (Email -> Call -> Voicemail -> SMS, permission based) | `ai-channel-decisions.json` | Complete | Path is filtered by effective consent. |
| 4.9 Voice AI compliance: recording disclosure, advance schedule with pre/on-time approval, script monitoring, voice audit logs | `ai-voice-call-schedules.json`, `call-logs.json` (`recordingDisclosurePlayed`, `isAiVoice`), `ai-execution-logs.json`, `compliance-checks.json` | Complete | |
| 4.10 AI lead resurrection (6-24 months) with consent detection | `ai-lead-resurrections.json`, `consent-requests.json` | Complete | |

## Layer 5 - Role-Specific Features (p.20-22)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| 5.1 Loan-file workflow, condition lifecycle, condition -> task mapping | `mortgage-loans.json`, `loan-conditions.json`, `tasks.json` | Complete | Validator `CONDITION_TASKS`. |
| 5.1 Post-close retention playbook | `retention-schedules.json` | Complete | The refi check-in produced lead_015. |
| 5.1 Referral partner performance view | `report-results.json` (PARTNER_CONVERSION / PIPELINE) | Complete | |
| 5.1 Document OCR + auto-indexing | `loan-documents.json`, `document-extractions.json` | Complete | |
| 5.1 LOS sync mapping wizard + conflict resolution | `20-integrations/los-field-mappings.json` | Complete | |
| 5.1 Borrower "guided next step" | `processing-checklists.json` (`borrowerGuidedNextStep`) | Complete | |
| 5.1 Market update automation (also 5.3) | `marketing-campaigns.json` (MARKET_UPDATE), `communication-templates.json` | Complete | |
| 5.1 LOS decisions (Approve / Deny / Suspend) | `08-underwriting/los-decisions.json` | Complete | |
| 5.1 AUS findings (DU, LPA, FHA TOTAL), recommendation status, conditions auto-listed | `aus-findings.json`, `loan-conditions.json` (`ausFindingId`) | Complete | |
| 5.1 VOE / VOI / VOA / VOD manual imports, data fields, missing-verification alerts | `verification-reports.json`, `risk-flags.json` | Complete | |
| 5.1 Fraud Guard / DataVerify, OFAC (mandatory re-check, automatic block), AML/KYC (PEP, adverse media, risk score) | `fraud-reports.json`, `ofac-screenings.json` (`blockApplied`), `aml-kyc-checks.json`, `tasks.json` (fraud review task) | Complete | |
| 5.2 Lender profile, guidelines, AE contact, relation scoring, submission/success report, role dashboards | `lenders.json`, `lender-guidelines.json`, `lender-ae-contacts.json`, `lender-performance-scores.json`, `lender-submissions.json`, `dashboard-layouts.json` | Complete | AE has no login (see A11). |
| 5.2 Lender Matching Engine: advanced filters, configurable rules, search, auto-populated filters, saved presets, assignment + history | `lender-products.json`, `lender-matches.json` (`filtersApplied`, `failedRules`), `lender-filter-presets.json`, `audit-logs.json` (LENDER_ASSIGNED) | Complete | Validator `LENDER_ASSIGNMENT`. |
| 5.3 Listing + transaction linking (lead <-> property <-> deal), showing scheduler + feedback, offer tracking, deal room timeline | `property-listings.json`, `transactions.json`, `property-showings.json`, `showing-feedback.json`, `offers.json`, `counteroffers.json`, `transaction-milestones.json` | Complete | |

## Layer 6 - Portals (p.22-26)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| Co-customer portals (co-borrower / co-buyer / co-seller), up to 4 people | `co-borrowers.json`, `co-clients.json`, `portal-access.json` | Complete | See A5. |
| 6.1 Live checklist, secure uploads, e-signatures, simplified status, loan flow tracking, realtor doc-sharing consent, dashboard, screen share | `checklist-items.json` (`borrowerVisible`), `loan-documents.json` (BORROWER_PORTAL uploads), `esignature-requests.json`, `esignature-signers.json`, `loan-milestones.json`, `consent-records.json` (DOC_SHARING), `portal-activities.json`, `screen-share-sessions.json` | Complete | |
| 6.2 Realtor / referral partner portal with 4 access tiers, activated by customer or LO | `loan-partner-access.json` | Complete | Validator `PARTNER_ACCESS`. |
| 6.3 1. Buyer / Seller / Co-buyer / Co-seller access control, MFA, session management, device/IP tracking | `portal-accounts.json`, `portal-access.json`, `access-logs.json`, `portal-activities.json` | Complete | |
| 6.3 2. Buyer portal: IDX search, favorites, comparison, AI recommendations; showing scheduling; interaction tracking & AI insights; offer review with versions, accept/reject/request changes, e-sign; payment calculator, closing costs, scenario comparison | `saved-properties.json`, `saved-searches.json`, `property-showings.json`, `property-interactions.json`, `ai-insights.json`, `offers.json` (DRAFT -> buyer review), `counteroffers.json`, `esignature-requests.json`, `financial-estimates.json` | Complete | Property comparison is UI behavior over existing records. |
| 6.3 3. Seller portal: listing performance, showing schedule, feedback + AI summary, offer comparison & versions, net proceeds, closing costs, commission breakdown | `property-listings.json` (`performance`), `property-showings.json`, `showing-feedback.json`, `ai-insights.json` (BUYER_PREFERENCE_SUMMARY), `offers.json`, `financial-estimates.json` | Complete | Listing performance counts are computed from the dataset (validator `LISTING_PERFORMANCE`). |
| 6.3 4. Shared: deal room timeline, task/checklist system, document management with versions & requests, messaging & commenting, AI chat, notifications (multi-channel, priority tiers) | `transaction-milestones.json`, `tasks.json`, `loan-documents.json`, `portal-messages.json`, `ai-assistant-conversations.json`, `notifications.json` | Partial | Realtor-side client documents reuse the e-signature and messaging records; a separate realtor document store is not defined in the PDF. |

## Layer 7 - Dashboards & Reporting (p.26-27)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| Customizable dashboards; admin defines visibility per role | `dashboard-layouts.json`, `dashboard-widget-visibility.json` | Complete | PDF states this layer is "to be discussed with the Vendor". |
| 7.1 Mortgage dashboard: AI-ranked leads, hot borrowers, deals at risk, processing alerts, realtor update requests | `dashboard-metrics.json` (MORTGAGE) | Complete | Values are computed from the dataset; `relatedEntityIds` link to records. |
| 7.2 Realtor dashboard: AI-ranked leads, hot buyers & sellers, deals in motion, follow-up required, referral opportunities | `dashboard-metrics.json` (REALTOR) | Complete | |
| 7.3 Smart global search; team performance; vendor directory; campaign performance; commission & production | `report-results.json` (TEAM_PERFORMANCE, CAMPAIGN_PERFORMANCE, COMMISSION_PRODUCTION), `vendor-lists.json`, `commission-records.json` | Partial | Global search is a query feature over all files. |
| 7.4 Stage probability %, admin projections, closed vs projected revenue/units, individual/team/company MTD/YTD, goal %, remaining to goal | `pipeline-stages.json` (`probabilityPercent`), `production-goals.json`, `revenue-projections.json` | Complete | Validator `REVENUE_PROJECTION`. |

## Layer 8 - Marketing, Content & Assets (p.28-31)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| 8.1 IDX experience, SMS listing/open-house campaigns, open house kit (tablet mode, follow-up cards), newsletters, volume & commission projections | `marketing-campaigns.json`, `open-house-events.json`, `open-house-signins.json`, `report-results.json` (REALTOR_VOLUME) | Complete | |
| 8.2.1.1 Task creation (manual + workflow/pipeline/milestone/SLA/condition/AI), all minimum fields, feature-linked completion, origin tagging, configurable task types | `tasks.json`, `task-types.json` | Complete | `completedVia` TASK / FEATURE; `linkedFeaturePath`. |
| 8.2.1.2 Self / admin / manager / team / reassignment / rule-based assignment | `task-assignments.json` | Complete | |
| 8.2.1.3 Statuses incl. configurable labels | `tasks.json` (`status`), `tenant-settings.json` (`taskStatusLabels`) | Complete | |
| 8.2.1.4 Views (My, Team, Overdue, Today, Upcoming, Completed, HR/Admin, CRM-linked; list/grouped/calendar) | `tasks.json` fields | Partial | Views are UI filters over the data. |
| 8.2.1.5 Comments, attachments, completion notes, history | `task-comments.json`, `task-attachments.json`, `task-history.json` | Complete | |
| 8.2.1.6 Priority label + score | `tasks.json` | Complete | |
| 8.2.1.7 Snooze / reschedule options | `tasks.json` (`snoozedUntil`, `snoozeOption`), `task-history.json` (SNOOZED) | Complete | |
| 8.2.1.8 Recurring and scheduled (hidden until trigger date) tasks | `recurring-task-schedules.json`, `tasks.json` (`recurrenceScheduleId`, `visibleFrom`) | Complete | |
| 8.2.2 Attendance: clock in/out, breaks, daily status; web/mobile/manual capture; data fields; statuses; corrections, leave, holidays, exports | `attendance-records.json`, `attendance-corrections.json`, `leave-records.json` (inferred), `holidays.json` | Complete | |
| 8.2.3 Task & HR dashboards | `dashboard-metrics.json` (TASK, HR) | Complete | Validator `DASHBOARD_METRICS`. |
| 8.2.4 Daily / weekly / monthly task reports; attendance summary & exception reports | `report-definitions.json`, `report-results.json` | Complete | |
| 8.3 Team chat, group chat, announcements, meetings (Zoom / Meet) | `team-chat-channels.json`, `team-chat-messages.json`, `team-announcements.json`, `team-meetings.json` | Complete | |
| 8.4 Bulk DNC scrubber: federal & state screening, internal list, visual indicators | `dnc-entries.json` (`indicatorColor`), `dnc-scrub-jobs.json`, `contacts.json` (`dncStatus`) | Complete | |

## Layer 9 - Add-On Modules (p.31-32)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| 9.1 Marketing & social media campaign tooling | `marketing-campaigns.json` (SOCIAL, `digitalAssets`), `modules.json` | Complete | |
| 9.2 Email marketing: open/click/reply tracking, engagement scoring, multiple emails per contact, bounce & suppression, drip (time + trigger), conditional logic, newsletters, reporting, AI enhancements | `campaign-recipients.json`, `campaign-activities.json`, `campaign-steps.json`, `email-suppressions.json`, `contacts.json` (`secondaryEmail`), `marketing-campaigns.json` (`metrics`, `aiEnhancements`) | Complete | Validator `CAMPAIGN_METRICS`. |

## Layer 10 - Mobile Application (p.32)

| PDF requirement | Generated file(s) | Coverage | Notes |
|---|---|---|---|
| Mobile app details in CRM_Mobile_App_Feature_V1.docx | `user-sessions.json` (MOBILE_IOS / MOBILE_ANDROID), `attendance-records.json` (MOBILE_APP capture), `portal-activities.json` (`device`) | Not applicable | The referenced document was not provided; only mobile-channel attributes on shared records are included. |

---

## Roles represented

| Role (requested) | PDF basis | Dataset role id(s) | Users / accounts |
|---|---|---|---|
| Super Admin | Tier A | `role_super_admin` (+ inferred `role_platform_support`, `role_platform_accounting` for the PDF's support/sales and accounting teams) | user_001, user_002, user_003, user_007 |
| White Label Admin | Tier B | `role_white_label_admin` | user_004 - user_006 |
| Tenant Admin | Not named in PDF | mapped to `role_team_admin` (see A2) | user_010, 020, 030, 040, 050, 060, 070 |
| Team Admin / Group Manager | Tier C | `role_team_admin` | as above |
| Branch Manager | Preset template | `role_branch_manager` | user_011, user_035 |
| Loan Officer | Preset "Mortgage LO" | `role_loan_officer` | user_012, 013, 031, 041, 061, 071 |
| Assistant / Assistant LO | Preset + custom-role example | `role_assistant`, `role_assistant_lo` | user_023, user_015 |
| Loan Processor | Preset | `role_loan_processor` | user_014, 016, 032, 043 |
| Underwriter | 4.6, 5.1, 5.2 | `role_underwriter` | user_033, user_034 |
| Realtor / Real Estate Agent | Preset | `role_realtor` | user_021, 022, 024, 042, 051 |
| Broker / Referral Partner | 1.4 | `role_referral_partner` | partner portal accounts |
| Borrower / Co-Borrower | 6.1 | `role_borrower`, `role_co_borrower` | portal accounts |
| Buyer / Co-Buyer, Seller / Co-Seller | 6.3 | `role_buyer`, `role_co_buyer`, `role_seller`, `role_co_seller` | portal accounts |

## Ambiguities, conflicts and assumptions (for review)

| # | Topic | What the PDF says | Decision in the dataset |
|---|---|---|---|
| A1 | Version | File name says V2; every page header says "CRM Feature - V1". | Treated as one document; referenced as given. |
| A2 | "Tenant Admin" | Not defined. Tier C "Team Admin / Group Manager" also manages account billing and all users of the account. | `role_team_admin` is the tenant/account admin; branch-level management uses `role_branch_manager`. |
| A3 | Mortgage stages | 1.7 lists 9 default pipeline stages; 2.2 lists 7 loan milestones. "Loan Selection & Scenario Analysis" has no 1.7 stage. | Both kept: loans have `pipelineStageId` (1.7) and `currentMilestone` (2.2); `pipeline-stages.mappedMilestone` documents the mapping. |
| A4 | Realtor stages | 1.7 lists New Lead -> ... -> Past Client Nurture; 2.2 lists Lead Capture -> Client Qualification -> Active Search/Listing (3A/3B) -> Offer & Negotiation -> Under Contract -> Closing -> Post-Closing. | 1.7 stages used for pipelines; 2.2 names in `mappedMilestone`. Offer & Negotiation is represented by offers/counteroffers while the lead is in "Active Buyer/Seller". |
| A5 | Co-customer limit | "Co Borrower ... Co-Buyer or Co-Seller Portal - Up to 4 person". | Interpreted as 4 people total: primary + max 3 co-parties (loan_011 is the max case). |
| A6 | External documents | References "Mortgage Loan Officer CRM - Workflow & System Requirements", "Realtor CRM - Workflow & System Requirements" and "CRM_Mobile_App_Feature_V1.docx". | Not provided - not covered beyond what this PDF states. |
| A7 | Numbering | Section 8.2 reuses 8.2.2 / 8.2.3 / 8.2.4 for different topics. | Cited by heading text. |
| A8 | Overdue | "Overdue" is a default task status but is also time-derived. | Stored as status; generator and validator keep it consistent with `dueAt`. |
| A9 | Partners | Brokers/referral partners are "external individual users". | Modeled as `referral-partners` + portal accounts, not internal `users`. |
| A10 | Underwriter role | Not in the preset list (1.1) but required by 4.6 / 5.1 / 5.2. | `role_underwriter` (non-preset), used by the direct-lender tenant. Broker tenants record lender UW outcomes without an internal underwriter. |
| A11 | AE dashboards | 5.2 mentions dashboards for "Underwriter, AE, Processor, Manager". | AE is a lender contact (`lender-ae-contacts.json`) without a login; no AE role created. |
| A12 | Leave / HR records | Only "mark leave" and attendance fields are specified; no leave-request workflow or employee profile. | `leave-records.json` (marked INFERRED); no employee-records file. |
| A13 | Consent duration, prices, caps, fees, revenue-share %, guideline maxima, stage probabilities, LO comp % | Not specified. | Fictional assumptions documented in DATA_RELATIONSHIPS.md section 2. |
| A14 | 4.5 vs 4.6 | Document intake/extraction text is repeated for processing and direct lender. | One shared model (`document-extractions.json`, `ai-execution-logs.json`). |
| A15 | WLA lead access "unless explicitly granted" | No grant mechanism described. | DENY in role-permissions; flagged for product decision. |
| A17 | Authentication details | The PDF names MFA, session logging, IP restrictions, impersonation, device/IP tracking and session management only. | Password rules, lockout (5 attempts / 30-60 min), timeouts, 15-minute access tokens, 7/30-day refresh tokens, reset and invite flows, and optional SSO are inferred. One shared demo password and mock hashes are used for fixtures. |
| A16 | Super Admin cross-tenant access vs zero-leakage | Tier A can access all tenants' reports/recordings; 1.1 says no user may access data outside their tenant. | Super Admin (platform scope, tenantId null) is the only exception; documented in role-permissions `dataScope` PLATFORM. |

## Requirements that need more than mock data

- API enforcement of RBAC, tenant scoping, rate limiting and append-only storage (the data carries the keys and flags only).
- Live integrations (Stripe/Chargebee, LOS, IDX/MLS, calendars, telephony/SMS, verification/fraud vendors, e-signature, Zoom/Meet).
- AI model training/inference; the dataset contains outputs and transparency logs, not models.
- Real-time behaviors: cron jobs, SLA timers, notification delivery, screen sharing, global search, exports.
