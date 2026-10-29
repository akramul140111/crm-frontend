# Mortgage & Real Estate CRM - Mock Data Package

> **MOCK DATA ONLY.** Every person, company, address, phone number, email, document and financial figure in this package is fictional. It is not production data and nothing in it is financial, lending or legal advice. Emails use `example.com` / `example.test`, phones use the reserved `555-01XX` range, IPs use documentation ranges, URLs point to `*.example.com`, and credentials are only `vault://mock/...` placeholders.

## 1. Overview

A complete, interconnected mock dataset for the multi-tenant Mortgage CRM + Realtor CRM SaaS described in _Features of Mortgage and Real Estate CRM V2.pdf_ (Phase 1, Layers 1-10). It is meant for frontend development, dashboard work, UI testing, API-contract preparation and demos before the backend exists.

|               |                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Data files    | **207** JSON files (one entity per file, a JSON array of records)                              |
| Records       | **6,881**                                                                                      |
| Modules       | 27 folders (incl. `27-authentication`)                                                         |
| Snapshot time | `2026-10-20T16:00:00Z` - "now" for every status, due date and dashboard metric                 |
| Validation    | `node src/mocks/scripts/validate-mock-data.mjs` - 0 errors at time of delivery (see section 8) |
| Dependencies  | none (Node.js 18+ only for the scripts)                                                        |

The data tells one coherent story across 7 tenants, 3 white-label resellers, 35 internal users and 39 portal accounts. Every foreign key resolves, tenant isolation holds, and calculated values (LTV, DTI, P&I, commissions, invoices, wallets, dashboard metrics, revenue projections) are recomputed and checked by the validator.

## 2. Package contents

```text
mortgage-real-estate-crm-mock-data/
├── README.md                       this file
├── DATA_RELATIONSHIPS.md           every FK (parent, child, keys, cardinality, required, PDF vs inferred) + business rules & formulas
├── ENTITY_RELATIONSHIP_DIAGRAM.md  Mermaid ER diagrams (core overview + one per module)
├── PDF_REQUIREMENTS_COVERAGE.md    PDF section/page -> files -> coverage, roles, ambiguities & assumptions
├── MOCK_DATA_INDEX.json            every data file: module, entity, count, PK, FKs, dependencies, source type, PDF refs
├── index.ts                        typed entry point: one namespace per module + the api helpers (generated)
├── modules/                        typed exports per module, e.g. modules/lead-management.ts (generated, never hand-edit)
├── api/                            response envelopes (list / cursor page / item / problem) and tenant/id lookups
├── schemas/
│   └── entity-schemas.json         per-entity JSON Schema + FK / polymorphic / enum / append-only metadata
├── scripts/
│   ├── generate-mock-data.mjs      deterministic generator (rebuilds every file above)
│   ├── generate-typed-exports.mjs  typed TypeScript layer (modules/*.ts, index.ts) derived from MOCK_DATA_INDEX.json
│   ├── validate-mock-data.mjs      validator (structure + relationships + business rules)
│   ├── lib/                        generator helpers
│   └── generator/                  one generator module per domain + scenario.mjs (the story)
└── 01-... 27-                      the data
```

## 3. Modules and files

| Folder                        | What it contains                                                                                                                                                                                                                             | Files                                                                                                                                                                                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-platform-administration`  | Super Admin control tower: global module catalog/status, platform settings, cron jobs, webhooks, call routing                                                                                                                                | modules, platform-settings, system-jobs, webhooks, call-routing-rules                                                                                                                                                                          |
| `02-white-label-reseller`     | Reseller accounts, branding, custom domains, sender identity / caller ID, reseller payment gateways                                                                                                                                          | resellers, white-label-configurations, domain-settings, sender-identities, reseller-payment-gateways                                                                                                                                           |
| `03-tenant-management`        | Tenants, plans (Bronze/Gold/Platinum/Enterprise + reseller packages), per-tenant settings, module activations, onboarding                                                                                                                    | tenants, subscription-plans, tenant-settings, tenant-module-activations, tenant-onboarding                                                                                                                                                     |
| `04-users-roles-permissions`  | Users, roles (preset, tier, custom, portal), permission catalog, role-permission matrix, teams, memberships, seats, sessions, impersonation, IP rules                                                                                        | users, roles, permissions, role-permissions, teams, team-memberships, seat-allocations, user-sessions, impersonation-sessions, ip-access-rules                                                                                                 |
| `05-lead-management`          | Contacts (customer master), leads/projects, sources, collaborators, tags, routing, assignments, scores, duplicates, data-quality flags, activity timeline                                                                                    | contacts, leads, lead-sources, lead-collaborators, lead-tags, lead-tag-assignments, lead-routing-rules, lead-assignments, lead-scores, duplicate-lead-matches, data-quality-flags, lead-activities                                             |
| `06-mortgage-crm`             | Loan files, borrowers, co-borrowers, 7 milestones per loan, LO profiles, scenarios, post-close retention                                                                                                                                     | mortgage-loans, borrowers, co-borrowers, loan-milestones, loan-officer-profiles, loan-scenarios, retention-schedules                                                                                                                           |
| `07-loan-processing`          | Documents (versions, OCR), AI extractions, conditions (-> tasks), checklists and items                                                                                                                                                       | loan-documents, document-extractions, loan-conditions, processing-checklists, checklist-items                                                                                                                                                  |
| `08-underwriting`             | UW reviews, AUS findings, LOS decisions, VOE/VOI/VOA/VOD, fraud, OFAC, AML/KYC, risk flags, financial assessments                                                                                                                            | underwriting-reviews, aus-findings, los-decisions, verification-reports, fraud-reports, ofac-screenings, aml-kyc-checks, risk-flags, financial-assessments                                                                                     |
| `09-lender-management`        | Lenders, products with eligibility rules, matching results, submissions, performance, AE contacts, guidelines, saved filter presets                                                                                                          | lenders, lender-products, lender-matches, lender-submissions, lender-performance-scores, lender-ae-contacts, lender-guidelines, lender-filter-presets                                                                                          |
| `10-broker-referral-partners` | Partner profiles (fixed LO/Realtor), outbound referrals, referral fees, partner activity log                                                                                                                                                 | referral-partners, outbound-referrals, referral-fees, partner-activity-logs                                                                                                                                                                    |
| `11-realtor-crm`              | Agent profiles, buyers, sellers, co-buyers/co-sellers, vendors & referrals & lists, open houses + sign-ins                                                                                                                                   | agent-profiles, buyers, sellers, co-clients, vendors, vendor-referrals, vendor-lists, open-house-events, open-house-signins                                                                                                                    |
| `12-property-management`      | Properties, listings (computed performance), inquiries, showings, feedback, favorites, saved searches, behavioral tracking                                                                                                                   | properties, property-listings, property-inquiries, property-showings, showing-feedback, saved-properties, saved-searches, property-interactions                                                                                                |
| `13-offers-transactions`      | Offers (v1), counteroffers (v2+), transactions, deal-room milestones, buyer/seller financial estimates                                                                                                                                       | offers, counteroffers, transactions, transaction-milestones, financial-estimates                                                                                                                                                               |
| `14-customer-portals`         | Portal accounts and role-based grants, invitations, 4-tier partner loan access, e-signatures + signers, screen sharing, portal activity, messaging                                                                                           | portal-accounts, portal-access, portal-invitations, loan-partner-access, esignature-requests, esignature-signers, screen-share-sessions, portal-activities, portal-messages                                                                    |
| `15-pipeline-workflow`        | Pipelines & stages (probabilities, SLA), stage tasks, versions, stage history, automations, execution logs, escalations, custom fields                                                                                                       | pipelines, pipeline-stages, pipeline-stage-tasks, pipeline-versions, stage-history, workflow-automations, workflow-execution-logs, escalations, custom-field-definitions, custom-field-values                                                  |
| `16-task-management`          | Task types, tasks (all origins), assignments, comments, attachments, history, recurring schedules                                                                                                                                            | task-types, tasks, task-assignments, task-comments, task-attachments, task-history, recurring-task-schedules                                                                                                                                   |
| `17-communication`            | Templates, team inboxes, unified communications + email/SMS/call logs, sequences/steps/enrollments, appointments                                                                                                                             | communication-templates, team-inboxes, communications, email-logs, sms-logs, call-logs, follow-up-sequences, sequence-steps, sequence-enrollments, appointments                                                                                |
| `18-ai-features`              | Model registry, predictions, insights, suggestions, HITL drafts, AI voice schedules, portal assistant, memory, channel decisions, resurrection, guardrails, transparency logs                                                                | ai-models, ai-conversion-predictions, ai-insights, ai-suggestions, ai-drafts, ai-voice-call-schedules, ai-assistant-conversations, ai-conversation-memory, ai-channel-decisions, ai-lead-resurrections, ai-guardrail-events, ai-execution-logs |
| `19-compliance`               | Consent vault (+ disclosure versions, ask-permission requests), DNC entries / scrubs / release requests, compliance checks, access logs, audit logs                                                                                          | consent-records, consent-disclosure-versions, consent-requests, dnc-entries, dnc-scrub-jobs, dnc-release-requests, compliance-checks, access-logs, audit-logs                                                                                  |
| `20-integrations`             | Integration catalog, tenant connections, sync logs, LOS field mappings                                                                                                                                                                       | integrations, integration-configurations, integration-sync-logs, los-field-mappings                                                                                                                                                            |
| `21-marketing`                | Campaigns (computed metrics), SMS keywords, drip steps with conditions, recipients, activities, suppressions                                                                                                                                 | marketing-campaigns, sms-keywords, campaign-steps, campaign-recipients, campaign-activities, email-suppressions                                                                                                                                |
| `22-hr-team-communication`    | Attendance, corrections, leave, holidays, team chat channels/messages, announcements, meetings                                                                                                                                               | attendance-records, attendance-corrections, leave-records, holidays, team-chat-channels, team-chat-messages, team-announcements, team-meetings                                                                                                 |
| `23-billing-finance`          | Subscriptions, add-ons, invoices + items, payments/refunds, payment requests, adjustments, anomalies                                                                                                                                         | subscriptions, subscription-addons, invoices, invoice-items, payment-transactions, payment-requests, billing-adjustments, billing-anomalies                                                                                                    |
| `24-financial-governance`     | Credit packages, usage wallets, wallet ledger, usage records, credit risk alerts, hash-chained transaction ledger, commissions, processing fees, reseller revenue share                                                                      | credit-packages, usage-wallets, wallet-ledger, usage-records, credit-risk-alerts, transaction-ledger, commission-records, processing-fees, reseller-revenue-shares                                                                             |
| `25-dashboard-reporting`      | Dashboard layouts, widget visibility per role, goals, revenue projections, dashboard metrics, report definitions & results (all computed)                                                                                                    | dashboard-layouts, dashboard-widget-visibility, production-goals, revenue-projections, dashboard-metrics, report-definitions, report-results                                                                                                   |
| `26-notifications-support`    | Notifications (users and portal accounts), support tickets, ticket messages                                                                                                                                                                  | notifications, support-tickets, support-ticket-messages                                                                                                                                                                                        |
| `27-authentication`           | Credentials (mock hashes), auth policies, MFA factors & challenges, login attempts, portal sessions, refresh tokens, trusted devices, password resets, email verifications, SSO configs & identities (inferred), decoded access-token claims | auth-credentials, auth-policies, mfa-factors, mfa-challenges, login-attempts, portal-sessions, refresh-tokens, trusted-devices, password-reset-requests, email-verifications, sso-configurations, external-identities, access-token-claims     |

Exact counts, keys and dependencies per file: `MOCK_DATA_INDEX.json`.

## 3b. Hand-written Platform & Ecosystem Control data

`platform-control/` is **not** generated and is not covered by the validator. It holds typed data the generated package lacks, for the Super Admin pages: `global-rules.ts`, `rbac-matrix.ts` (the 19 roles and 234 permission keys of the RBAC PDF, with a scope per role), `rate-limits.ts` (policies and events), `call-routing.ts` (rules and events), `login-as-sessions.ts` (extra sessions on top of `impersonation-sessions.json`) and `by-crm.ts`. Each CRM has its own set; records refer to generated users, teams, tenants and support tickets by id. `platform-control.test.ts` checks the references and that each CRM's records stay in that CRM. Rate-limit resources are made-up labels, not real endpoints. Regenerating the JSON never touches this folder.

## 3c. Hand-written Commercial Management data

`commercial/` is **not** generated and is not covered by the validator. It holds the records of the nine Commercial Management pages: `plans.ts`, `billing.ts` (subscriptions, invoices and transactions, built from a few customer scenarios so they agree), `billing-automation.ts`, `licenses.ts`, `credit-risk.ts`, `costs.ts`, `gateways.ts` (common to both CRMs), `revenue-streams.ts` and `by-crm.ts`. Every record except a gateway carries its CRM and each CRM has its own ids; tenants, plans, seat allocations and credit-risk alerts refer to the generated data. A tenant that has both licenses is billed separately in each CRM. All figures are made up and no provider, credential or risk model is real. `commercial.test.ts` checks the relationships and the isolation between the CRMs. `revenue-streams.ts` holds the extra revenue entries behind the Revenue Overview's time-period cards (tenant payments, white-label partner fees, add-ons, optional modules and AI credits). A seeded generator makes them, so they are the same on every load; there are some for each of the last 30 days, about 7% are failed, and they are not ledger transactions. `revenue-streams.test.ts` checks them. The cost lines in `costs.ts` are copied into each CRM's store data (`costs`), where the Cost Overview's "Add cost" form appends to them; a cost added by hand also carries its day (`incurredOn`).

## 4. The story behind the data (useful test personas)

| Tenant                                  | Type / plan                            | What to look at                                                                                                                                                                                                                                |
| --------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tenant_001` BluePeak Mortgage Group    | Mortgage broker, Platinum, direct      | 7 loans across every milestone (processing, conditional approval, clear-to-close, HELOC pre-qual, closed + post-close refi lead, withdrawn for DTI, commercial scenario analysis); partners; AI voice trial; call-minute advance credit at 80% |
| `tenant_002` Keystone Realty Partners   | Brokerage, reseller_001 custom package | Buyers and sellers, 3 competing offers on one listing, counteroffer chains, a cancelled contract that went back on market, closed deals with referral fees, open houses, campaigns, custom Rental pipeline                                     |
| `tenant_003` Riverbend Home Lending     | Direct lender, Enterprise              | Internal underwriters, AUS / LOS decisions, VOE mismatch + fraud alerts (suspended file), OFAC false positive with block release, DTI denial, VA loan with 3 co-borrowers                                                                      |
| `tenant_004` Lakeshore Homes & Loans    | Hybrid (both CRMs), reseller_001       | Same customer as buyer _and_ borrower (two projects), transaction linked to its loan, overdue appraisal deadline escalated                                                                                                                     |
| `tenant_005` Cedar Grove Realty         | Trial, reseller_002                    | Trial subscription, open-house lead capture, failed DNC scrub                                                                                                                                                                                  |
| `tenant_006` Pinnacle Mortgage Advisors | Downgraded Gold -> Bronze              | Prorated refund, read-only features, SMS advance credit at 95%                                                                                                                                                                                 |
| `tenant_007` Granite State Lending      | Suspended                              | Failed payments, auto-locked wallets, past-due invoice                                                                                                                                                                                         |

Platform users: `user_001` / `user_002` (Super Admin), `user_003` (accounting), `user_007` (support). White Label Admins: `user_004` - `user_006`. Example tenant users: `user_012` (LO), `user_014` (processor), `user_015` (Assistant LO custom role), `user_022` (realtor), `user_033` (underwriter), `user_042` (realtor in the hybrid tenant).

## 5. IDs and relationships

- `id` is unique within each file: `<prefix>_<number>` (`lead_001`, `stage_history_0042`) or a stable slug for catalogs (`role_loan_officer`, `source_zillow`, `module_ai_voice`).
- `fooId` points at one record; `fooIds` holds an id array. Join files exist where the link has attributes (team memberships, lead collaborators, tag assignments, portal access grants).
- `tenantId` scopes data; `null` means a platform-level record (super-admin users, system templates, platform vendors, shared catalogs).
- Polymorphic links use `xxxType` + `xxxId` (e.g. `relatedEntityType: "MORTGAGE_LOAN", relatedEntityId: "loan_001"`). `MOCK_DATA_INDEX.json > typeMap` maps every type value to an entity.
- Append-only entities (audit logs, consent records, ledgers, activity logs, history tables) never have `updatedAt`; changes are new rows.

Every relationship (parent, child, keys, cardinality, required/optional, PDF vs inferred) is listed in `DATA_RELATIONSHIPS.md`, with diagrams in `ENTITY_RELATIONSHIP_DIAGRAM.md`.

## 6. Using the files in a frontend

The data lives in `src/mocks/` as plain JSON arrays (one entity per file), so any bundler can import it. Prefer the typed exports in section 6b; raw imports work too:

### React - raw JSON imports

```jsx
import loans from '@/mocks/06-mortgage-crm/mortgage-loans.json'
import borrowers from '@/mocks/06-mortgage-crm/borrowers.json'
import users from '@/mocks/04-users-roles-permissions/users.json'

const byId = (rows) => new Map(rows.map((r) => [r.id, r]))
const borrowerById = byId(borrowers)
const userById = byId(users)

export function LoanTable({ tenantId }) {
  const rows = loans.filter((l) => l.tenantId === tenantId)
  return (
    <table>
      <tbody>
        {rows.map((l) => (
          <tr key={l.id}>
            <td>{l.loanNumber}</td>
            <td>{borrowerById.get(l.primaryBorrowerId)?.fullName}</td>
            <td>{userById.get(l.loanOfficerId)?.fullName}</td>
            <td>{l.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

## 6b. Typed exports and API-shaped responses (Redux Toolkit / RTK Query)

The JSON stays the single source of truth. A thin TypeScript layer on top gives typed arrays and backend-style responses, so a mock can later be replaced by a real endpoint without touching the component that consumes it. Nothing here depends on Redux, RTK Query or the network.

```ts
// Typed arrays. Types are inferred from the JSON, so they cannot drift from the data.
import { leads, type Lead } from '@/mocks/modules/lead-management' // lean: only this module's JSON is bundled
import { leadManagement, toListResponse, forTenant } from '@/mocks' // namespaces: leadManagement.leads, leadManagement.Lead
```

| Helper                                                                                   | Returns                                                              | Use for                                                             |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `toListResponse(rows, { page, pageSize, sortBy, order, search, searchFields, filters })` | `{ data, meta: { pagination, sort, filters, search, generatedAt } }` | paginated tables (page-number pagination, `pageSize` max 100)       |
| `toCursorPage(rows, { cursor, limit })`                                                  | `{ items, nextCursor }`                                              | "Load more" lists; same shape as `Page<T>` in `src/types/common.ts` |
| `toItemResponse(row)`                                                                    | `{ data }`                                                           | detail pages                                                        |
| `toProblem(status, detail, { code, errors })`, `notFoundProblem(entity, id)`             | RFC 9457 problem+json                                                | error states; the shape `src/lib/api.ts` parses into `ApiError`     |
| `forTenant(rows, tenantId, { includePlatform })`, `findById`, `indexById`, `childrenOf`  | filtered rows / `Map`                                                | tenant isolation and foreign-key joins                              |

Responses are deterministic (no clocks, no randomness): `meta.generatedAt` is always the dataset snapshot time.

Plugging into RTK Query: return the mock from a `queryFn` today, and delete the `queryFn` for a `query` when the backend exists. The component and its hook do not change.

```ts
import { leadManagement, toListResponse, toItemResponse, notFoundProblem, findById } from '@/mocks'

// today (mock)
listLeads: build.query<ListResponse<Lead>, { tenantId: string; page?: number }>({
  queryFn: ({ tenantId, page }) => ({
    data: toListResponse(forTenant(leadManagement.leads, tenantId), { page, sortBy: 'priorityScore', order: 'desc' }),
  }),
}),
getLead: build.query<ItemResponse<Lead>, string>({
  queryFn: (id) => {
    const lead = findById(leadManagement.leads, id)
    return lead ? { data: toItemResponse(lead) } : { error: { status: 404, data: notFoundProblem('Lead', id) } }
  },
}),

// later (real API): same hooks, same response shapes
listLeads: build.query<ListResponse<Lead>, { tenantId: string; page?: number }>({
  query: ({ page }) => `/v1/leads?page=${page ?? 1}`,
}),
```

Notes:

- Importing `@/mocks` (the root index) pulls in every module's JSON (about 6,900 records). Import from `@/mocks/modules/<module>` where bundle size matters.
- `modules/` and `index.ts` are generated by `node src/mocks/scripts/generate-mock-data.mjs` from `MOCK_DATA_INDEX.json`; do not edit them.
- Enum-like fields are typed `string` (that is what JSON inference gives). The allowed values are in `schemas/entity-schemas.json`.
- The app's existing hand-written types (`src/types/lead.ts` and others) describe a different, older backend shape than this documented dataset (for example `ownerId` / `firstName` versus `primaryAgentUserId` / `contactId`). Use the mock types for new documented modules; reconcile the old ones before mixing the two.

## 6a. Mock authentication (demo logins)

> **Demo only.** Every account that has a password uses the same fictional demo password **`Demo@CRM2026!`**. The JSON stores only a salted SHA-256 "mock" hash (`mock-sha256$<salt>$<hash>`) - a deliberately weak scheme for fixtures - and the validator checks every hash against that password. Use argon2id/bcrypt, real OTP verification and signed JWTs in the real backend.

| Persona                   | Login email                                | Role / scope                                            | MFA       | Lands on              |
| ------------------------- | ------------------------------------------ | ------------------------------------------------------- | --------- | --------------------- |
| Platform owner            | `avery.lindqvist@crm-platform.example.com` | Super Admin (all tenants)                               | yes       | `/platform/overview`  |
| Reseller admin            | `priya.raman@reseller001.example.com`      | White Label Admin (reseller_001 tenants)                | yes       | `/reseller/overview`  |
| Mortgage account admin    | `emily.carter@bluepeak.example.com`        | Team Admin, tenant_001 (SSO also linked)                | yes       | `/admin/dashboard`    |
| Loan officer              | `sofia.martinez@bluepeak.example.com`      | Loan Officer, tenant_001                                | yes (SMS) | `/mortgage/dashboard` |
| Loan processor            | `grace.kim@bluepeak.example.com`           | Loan Processor, tenant_001                              | yes       | `/processing/queue`   |
| Restricted assistant      | `noah.patel@bluepeak.example.com`          | Assistant LO custom role (no credit report / loan file) | yes       | `/tasks/my`           |
| Realtor                   | `mia.thompson@keystonerealty.example.com`  | Realtor, tenant_002                                     | yes       | `/realtor/dashboard`  |
| Underwriter               | `irene.walsh@riverbend.example.com`        | Underwriter, tenant_003 (direct lender)                 | yes       | `/underwriting/queue` |
| Hybrid-tenant realtor     | `henry.adams@lakeshorehomes.example.com`   | Realtor, tenant_004 (cannot open loan files)            | yes       | `/realtor/dashboard`  |
| Borrower (portal)         | `michael.turner@example.com`               | Borrower on loan_001                                    | yes       | `/portal/loan`        |
| Borrower + buyer (portal) | `ryan.mitchell@example.com`                | Borrower and Buyer, tenant_004                          | yes       | `/portal/loan`        |
| Referral partner (portal) | `nadia.kerr@partners.example.com`          | Referral Partner, tenant_001                            | no        | `/partner/pipeline`   |

Edge cases to test your login screens with (the result is derived from the status and lockout fields in `auth-credentials.json`):

| Email                                                              | Result                                                                                                                   |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `grace.liu@example.com`                                            | `ACCOUNT_LOCKED` until 16:18 UTC (5 failed attempts at 15:40-15:48; reset link pending)                                  |
| `olivia.grant@bluepeak.example.com`                                | `ACCOUNT_NOT_ACTIVATED` (invited, no password set, verification pending)                                                 |
| `chloe.bennett@keystonerealty.example.com`                         | `ACCOUNT_DISABLED` (user deactivated)                                                                                    |
| `hannah.brooks@reseller003.example.com`                            | `ACCOUNT_DISABLED` (reseller suspended)                                                                                  |
| `frank.delgado@granitestate.example.com`                           | Signs in, but tenant is SUSPENDED: claims carry `restrictedMode: "BILLING_ONLY"` and land on `/billing/payment-required` |
| `zoe.park@lakeshorehomes.example.com`                              | Signs in with `mustChangePassword: true` (admin-initiated reset)                                                         |
| `kevin.alvarez@example.com` (portal borrower, `mfaEnabled: false`) | Password only, no OTP step                                                                                               |

How the auth files fit together:

- `auth-credentials.json` - one per internal user **and** per portal account (`subjectType` + `subjectId`), with status, lockout counters, `lastLoginAt` (kept equal to `users.lastLoginAt` / `portal-accounts.lastLoginAt`) and the policy that applies.
- `auth-policies.json` - platform default plus internal and portal policies per tenant (password rules, lockout 5 attempts, MFA, idle timeout, token TTLs), derived from `tenant-settings.json`.
- `login-attempts.json` -> `mfa-challenges.json` -> session (`04-users-roles-permissions/user-sessions.json` or `portal-sessions.json`) -> `refresh-tokens.json` (rotation chains, logout/admin revocation, expiry). Attempts that correspond to `19-compliance/access-logs.json` rows carry `accessLogId`.
- `trusted-devices.json` - device/IP tracking and 30-day remembered mobile devices, linked from sessions and attempts.
- `access-token-claims.json` - the decoded token payload per active credential (tenant, roles, teams, effective permission keys = ALLOW minus DENY, portal grants, `amr`, session, landing route). Feed it straight into a React auth context or Next.js middleware; `exampleBearerToken` is an unsigned mock string, not a real JWT.
- `password-reset-requests.json`, `email-verifications.json`, `sso-configurations.json` + `external-identities.json` (SSO is an inferred extension, not in the PDF).

## 7. Regenerating the data

The JSON is produced by a deterministic generator - re-running it gives byte-identical output.

```bash
node src/mocks/scripts/generate-mock-data.mjs      # data, schemas and docs, then the typed exports (modules/*.ts, index.ts)
node src/mocks/scripts/generate-typed-exports.mjs  # typed exports only
```

To change the story, edit `scripts/generator/scenario.mjs` (leads, loans, properties, offers, transactions) or the relevant module generator, then re-run the generator and the validator. Generated docs (`MOCK_DATA_INDEX.json`, `schemas/*`, `DATA_RELATIONSHIPS.md`, `ENTITY_RELATIONSHIP_DIAGRAM.md`) are rewritten from the schema registry so they never drift from the data. `README.md` and `PDF_REQUIREMENTS_COVERAGE.md` are hand-written.

## 8. Validation

```bash
node src/mocks/scripts/validate-mock-data.mjs             # run from the project root
node src/mocks/scripts/validate-mock-data.mjs --verbose   # also prints how many times each check ran
```

The validator exits non-zero on any error and prints a summary. It checks:

1. JSON syntax of every `.json` file, array shape, non-empty files, no orphan/unregistered files.
2. Index consistency (paths and record counts in `MOCK_DATA_INDEX.json`).
3. Unique IDs per entity and id format.
4. JSON Schema structure per entity: required fields, field types, enums, unexpected fields, canonical ISO timestamps.
5. Every foreign key (scalar and array) and every polymorphic reference resolves.
6. Tenant isolation on every reference (except documented platform-level parents).
7. Chronology (no created/occurred/completed timestamps after the snapshot; start <= end pairs) and append-only rules.
8. Privacy: example email domains, 555-01XX phones, documentation IPs, placeholder URLs, forbidden credential/PII keys.
9. Business rules: loan math (LTV, CLTV, P&I, DTI, cash to close), lead <-> loan/buyer/seller links, stage sync with stage history, partner fixed routing, lender assignment eligibility, milestones, commission math, offer versions, invoice math, revenue-share math, wallet balances & thresholds, ledger hash chain, task status vs due dates, condition <-> task mapping, consent before every delivered outreach, campaign metrics, role scope vs user type, license vs tenant vertical, dashboard metrics, revenue projections, checklist progress, seats, attendance minutes, AI prediction monotonicity, listing performance counts, partner full-access consent.

10. Authentication: one credential per user/portal account, status matches the subject, mock hashes verify against the demo password, pending accounts have no password, lockout counters and LOCKED state follow the policy, `lastLoginAt` equals the latest successful attempt (and the user/portal record), MFA factors match `mfaEnabled`, every MFA-enabled password login has a passed challenge, every session comes from exactly one successful attempt, refresh tokens match session status and rotation chains, token claims match roles and effective permissions.

Result at delivery: **207 data files, 6,881 records, ~322k checks, 0 errors, 0 warnings.** Negative tests (corrupting a copy: bad LTV, unknown user, cross-tenant loan, real email domain, duplicate id, broken JSON, tampered ledger; then a tampered password hash, wrong failed-attempt count, wrong lastLoginAt, extra permission in claims, revoked token on an active session) were also run and every fault was reported with exit code 1.

## 9. Known assumptions and limitations

- The PDF defines features, not schemas: field names, enums, prices, credit allocations, fee amounts, revenue-share %, guideline maxima, stage probabilities, consent validity (12 months) and LO compensation (1% of loan amount) are documented assumptions. `MOCK_DATA_INDEX.json > sourceType` and `role-permissions.json > basis` flag what is PDF-direct vs inferred.
- Mortgage rates are illustrative only (`rateIsIllustrativeOnly: true`); AI records never quote rates or make underwriting decisions.
- Wallet usage is itemized from 2026-10-16; earlier usage in the October period is a single aggregate ledger row. Listing "syndicated views" are reported values; all other dashboard numbers are computed from the records.
- Some supporting entities have only 3-4 records where the scenario naturally produces that many (e.g. 3 resellers, 4 referral fees on 4 closed partner deals).
- Auth values (password rules, lockout thresholds, timeouts, token TTLs), refresh-token rotation, password reset, email verification and SSO are inferred designs - the PDF only specifies MFA, session logging, IP restrictions, impersonation, device/IP tracking and session management.
- Layer 10 (mobile app) and the two referenced workflow documents were not provided, so they are not modeled beyond device/channel attributes. See `PDF_REQUIREMENTS_COVERAGE.md` for the full list of ambiguities (A1-A16).
- Enforcement (RBAC middleware, rate limiting, append-only storage, live integrations, AI inference, cron jobs) needs a backend; the data provides the records those features would read and write.

## 3d. Hand-written Pipeline Builder data

`pipeline-builder/` is **not** generated and is not covered by the validator. It holds the templates and the pipelines of the two Pipeline Builder pages, kept apart for each CRM: `mortgage-templates.ts`, `mortgage-pipelines.ts`, `realtor-templates.ts`, `realtor-pipelines.ts`, with `types.ts`, `stages.ts` and `by-crm.ts`. A template has a scope (system or reseller), a status (active, inactive, draft), a version and ordered stages; a pipeline belongs to one tenant, was made from one template of the **same** CRM (`templateId`) and has its own copy of the stages. Stage names, chances to close, SLAs and required fields come from `15-pipeline-workflow/pipeline-stages.json` (features PDF 1.7 and 2.2); the Refinance, HELOC and Commercial default templates reuse the default mortgage stages, and the draft, retired and inactive records are sample additions. Every record and every stage has an id of its own, and the two CRMs share none. `pipeline-builder.test.ts` checks the relationships.

## 3e. Hand-written tenant management data

`tenant-management/` is **not** generated and is not covered by the validator. It holds the tenants and the tenant applications of the two Tenants pages, kept apart for each CRM: `mortgage-tenants.ts`, `realtor-tenants.ts`, `mortgage-applications.ts`, `realtor-applications.ts`, with `types.ts`, `generated.ts` and `by-crm.ts`. A tenant belongs to one CRM (`crm`), is on a plan of that CRM (`planId`, the Plans page's `<crm>_plan_*` ids) and has one of the documented statuses (active, trial, suspended, cancelled). An application asks for a plan of its own CRM; an approved one points at the tenant it created (`tenantId`) and that tenant points back (`applicationId`). Tenants of the generated data (`03-tenant-management/tenants.json`) are read for each CRM they have, with their status, plan, seats, onboarding and reseller as generated and the account admin as the contact; the one that has both products (`tenant_004`) is two separate records. The sample tenants and all applications are made up, and the application workflow is a minimal assumption (the documentation does not define one). `tenant-management.test.ts` checks the relationships.

## 3f. Hand-written white-label partner data

`white-label/` is **not** generated and is not covered by the validator. It holds the partners, partner applications, sub-tenants, plans and revenue records of the five White Label Partners pages, kept apart for each CRM: `partners.ts`, `applications.ts`, `sub-tenants.ts`, `plans.ts`, `revenue.ts`, with `types.ts` and `by-crm.ts`. A partner belongs to one CRM and has one of the documented statuses (active, pending, suspended), a platform share (the application fee the platform deducts at transaction time: 20 or 25 percent for the generated partners) and a plan package. A sub-tenant belongs to a partner of the same CRM and is on a plan of the same CRM that the partner may offer. An application asks for a platform plan of its own CRM; an approved one points at the partner it created (`partnerId`) and that partner points back (`applicationId`). A revenue record is one sub-tenant payment split exactly into `platformAmount` and `partnerAmount` (they add up to `grossAmount`), with a payout status (settled, pending, failed). The generated partners (`02-white-label-reseller/resellers.json`) are read once for each CRM they work in, as two separate records with the same id; the plans start as a copy of the CRM's Commercial Management plans; the sample partners, sub-tenants and applications are made up, and so is the application workflow (the documentation does not define one). `white-label.test.ts` checks the relationships.

## 3g. Hand-written communication data

`communication/` is **not** generated and is not covered by the validator. It holds the contacts, team inboxes, conversations and messages, calls, templates, sequences, campaigns, post-closing playbooks and follow-ups, consent history and requests, do-not-call and email-suppression entries, activity, delivery logs and settings of the thirteen Communication & Conversations pages, kept apart for each CRM: `mortgage.ts` and `realtor.ts`, built with the helpers in `build.ts` and `seed-helpers.ts`, with `types.ts`, `block-reasons.ts` and `by-crm.ts`. Every id starts with `mtg_` or `rlt_` and a record only points at records of its own CRM. Staff ids are the generated users of the tenants that have the CRM (a hybrid tenant has separate contacts in each CRM). Value sets follow `17-communication`, `19-compliance` and `21-marketing`; the few additions (`STATE_DNC`, `EMAIL_SUPPRESSED`) are marked in `types.ts`. The consent history is built so that no delivered text, email or placed call lacks consent for its channel at that time (`communication.test.ts` checks it, with the relationships, the separation, the campaign numbers and the staff). The Redux slice `src/redux/communication/communication-slice.ts` keeps the data per CRM (`byCrm`), every action names the CRM, and the consent and block rules are in `src/redux/communication/rules.ts`. All messages, calls and delivery events are mock events; none was sent.

## 3h. Hand-written add-on, AI, compliance, support and infrastructure data

`admin-ops/` is **not** generated and is not covered by the validator. It turns the generated data (`01-platform-administration`, `03-tenant-management`, `18-ai-features`, `19-compliance`, `20-integrations`, `23-billing-finance`, `26-notifications-support`) into the rows of the pages of the last five sidebar sections, and adds the few things the documentation does not define: `modules.ts` (the module catalogue with tenants and prices), `ai.ts` (AI events, models, call flows and runs, and the behavioral, mortgage and realtor data sets), `compliance.ts` (consent vault, audit trail, findings, DNC and overrides), `support.ts` (tickets, messages, escalations), `infra.ts` (services, incidents, jobs, integrations, webhooks and deliveries) and `settings.ts` (the 14 platform settings). The data is common to both CRMs; only the Mortgage and Realtor data sets are separate, with their own ids and sources. `admin-ops.test.ts` checks the relationships, the separation and that no credential is stored. The Redux slice `src/redux/admin-ops/admin-ops-slice.ts` keeps the changes made in the tab; the sample rows are never edited.

## 3i. Hand-written internal staff data

`internal-staff/` is **not** generated and is not covered by the validator. It holds the internal staff of the Super Admin organisation for the Users and Team Management page, common to both CRMs: `staffRoles` (11 job roles, each with one department, a level and its responsibilities), `staffTeams` (the internal teams, each with a department and a head) and `staffUsers` (17 people, each in one team with one role and an account status). It contains no CRM role (Loan Officer, Realtor, Team Admin, White Label Admin): those belong to tenants and partners. The four platform staff of the generated data keep their ids (`user_001`, `user_002`, `user_003`, `user_007`) so the support, audit and acting-user data agree; the other people, the Executive Office and Support teams and the inactive Partnerships Sales Team are made up. A user's role belongs to the same department as their team, a team head is an active member of the team, and at least one active Super Admin exists; `staff-rules.test.ts` checks this and the rules the page enforces. The changes made in the tab are kept by the admin-ops Redux slice (collections `staff-users`, `staff-teams`); the sample rows are never edited.

## 3j. Tenant details page: derived sample figures

The tenant details page (`features/super-admin/tenant-management/tenants/tenant-profile.ts`) works its figures out from the data above instead of storing them. The plan period starts at the subscription start (or the tenant creation date) and ends at the trial end, the cancellation date, or the next renewal counted in billing cycles from the start, against the sample moment. Credits come from the plan limits; email credits (5 per text credit) and voicemail credits (1 per 5 call minutes) are assumptions, since the documentation gives a plan no such allowance. The amount used is a stable made-up share per tenant and credit, smaller on a trial. Add-ons and optional modules come from `03-tenant-management/tenant-module-activations.json` joined with the module catalogue; a tenant with no activation records gets a stable pick of its `activeModules` count. Teams and leads count the generated records of the tenant in the CRM, and follow the users for a sample tenant. A Login As session started from a tenant carries `targetName` when the target has no user record.

## 3k. Partner details page: derived sample figures

The partner details page (`features/super-admin/white-label/partners/partner-profile.ts`) works its figures out from the white-label data instead of storing them. Sub-tenants, plans and revenue are the records of `white-label/`; teams of a sub-tenant that is also a generated tenant come from `04-users-roles-permissions/teams.json`, and otherwise follow its users (one team for every five); a partner's own staff are its generated users, or its contact person. `Partner.activatedAt` is the day the partner went live: the day its payment gateway was first connected when the generated data has one, otherwise a week after it was created, set again when a pending partner is activated. The Super Admin commission is the sum of `platformAmount` of the partner's revenue records (its platform share of each payment). Credits are the limits of the partner's own plan package (text credits, call minutes, AI tokens); email credits (5 per text credit) and voicemail credits (1 per 5 call minutes) are assumptions, the amount used is a stable made-up share per partner and credit (barely any for a partner with no sub-tenants, none while pending), and the six-month history ends with the amount used now. Add-ons and optional modules are those of the partner's sub-tenants (`tenant-module-activations.json` for a generated tenant, a stable pick otherwise), each listing the sub-tenants that have it.
