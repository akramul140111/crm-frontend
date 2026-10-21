// Modules 01 (platform administration), 02 (white-label reseller), 03 (tenant management)
import { table, at, addDays, phone, ip } from '../lib/ctx.mjs';

export const MODULES = [
  ['module_mortgage_crm', 'Mortgage CRM', 'CORE', 'ACTIVE', ['MORTGAGE'], 'Phase 1 intro; 1.2 Tier A'],
  ['module_realtor_crm', 'Realtor CRM', 'CORE', 'ACTIVE', ['REALTOR'], 'Phase 1 intro; 1.2 Tier A'],
  ['module_direct_lender_layer', 'Enterprise Extension - Bank / Direct Lender Layer', 'ADD_ON', 'ACTIVE', ['MORTGAGE'], '5.1 Enterprise Extension'],
  ['module_esignature', 'E-Signature', 'ADD_ON', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '1.2 Tier A; 6.1; 6.3'],
  ['module_marketing_tools', 'Marketing & Social Media', 'ADD_ON', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '9.1'],
  ['module_email_marketing', 'Email Marketing & Newsletter', 'ADD_ON', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '9.2'],
  ['module_outbound_dialing', 'Outbound Dialing', 'OPTIONAL', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '1.2 Tier A'],
  ['module_live_transfer', 'Live Transfer', 'OPTIONAL', 'TRIAL', ['MORTGAGE', 'REALTOR'], '1.2 Tier A'],
  ['module_ai_voice', 'AI Voice', 'OPTIONAL', 'TRIAL', ['MORTGAGE', 'REALTOR'], '1.2 Tier A; 4.9'],
  ['module_ai_drafting', 'AI Drafting & Recommendations', 'ADD_ON', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '1.3 AI Safety; 4.2'],
  ['module_ai_nurture_bot', 'AI Nurture Bot', 'ADD_ON', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '4.2'],
  ['module_dnc_scrubber', 'Bulk DNC Scrubber', 'ADD_ON', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '8.4'],
  ['module_hr_tracking', 'Task Management & HR Tracking', 'CORE', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '8.2'],
  ['module_team_communication', 'Team Communication', 'CORE', 'ACTIVE', ['MORTGAGE', 'REALTOR'], '8.3'],
  ['module_vendor_marketplace', 'Vendor & Service Marketplace', 'ADD_ON', 'ACTIVE', ['REALTOR', 'MORTGAGE'], '3.4'],
  ['module_screen_share', 'Customer Screen Sharing / Control', 'OPTIONAL', 'TRIAL', ['MORTGAGE', 'REALTOR'], '2.5; 6.1; 6.3 4.1'],
  ['module_customer_portals', 'Customer & Partner Portals', 'CORE', 'ACTIVE', ['MORTGAGE', 'REALTOR'], 'Layer 6'],
];

export function run() {
  // ---------------- 01 PLATFORM ----------------
  table({
    path: '01-platform-administration/modules.json', module: 'Platform Administration', entity: 'Module',
    description: 'Global module catalog with platform-wide status (Super Admin toggles Mortgage vs Realtor CRM, add-ons and optional modules).',
    fk: { updatedByUserId: 'User' }, enums: { category: ['CORE', 'ADD_ON', 'OPTIONAL'], globalStatus: ['ACTIVE', 'TRIAL', 'SUSPENDED'] },
    sourceType: 'PDF', pdfRefs: ['1.2 Tier A - Platform & Ecosystem Control', '1.3 No-Code Module Manager', 'Layer 9'],
  }, MODULES.map(([id, name, category, globalStatus, verticals, pdfRef], i) => ({
    id, key: id.replace('module_', '').toUpperCase(), name, category, globalStatus, verticals,
    pdfReference: pdfRef, defaultUsageCap: category === 'CORE' ? null : { unit: 'ACTIONS_PER_MONTH', value: 5000 },
    updatedByUserId: 'user_001', updatedAt: at(addDays('2026-01-05', i), '15:00'),
  })));

  const settings = [
    ['SECURITY', 'mfa.requiredForAdmins', true, 'MFA mandatory for Super Admin, White Label Admin and Team Admin accounts', 'PDF'],
    ['SECURITY', 'session.idleTimeoutMinutes', 30, 'Idle session timeout before forced logout', 'ASSUMPTION'],
    ['SECURITY', 'impersonation.requireReason', true, 'Login-As sessions must capture a reason and are written to the immutable audit trail', 'PDF'],
    ['DATA_ISOLATION', 'queries.requireTenantScope', true, 'Zero-Leakage Policy: every DB query scoped by tenant_id', 'PDF'],
    ['API', 'rateLimiter.defaultRequestsPerMinute', 600, 'Platform default API rate limit per tenant (overridable per plan)', 'PDF'],
    ['API', 'uploads.maxFileSizeMb', 25, 'Maximum single file upload size', 'ASSUMPTION'],
    ['AUDIT', 'auditLog.appendOnly', true, 'Audit and financial tables are append-only (no UPDATE/DELETE)', 'PDF'],
    ['COMPLIANCE', 'consent.mandatoryCheckBeforeOutreach', true, 'Mandatory consent check platform-wide; user-level overrides not permitted', 'PDF'],
    ['COMPLIANCE', 'callWindow.defaultLocalHours', { start: '08:00', end: '21:00' }, 'Default permissible outreach window in the lead local time zone', 'ASSUMPTION'],
    ['AI_GOVERNANCE', 'ai.guardrails.blockRateQuotes', true, 'AI may not quote rates', 'PDF'],
    ['AI_GOVERNANCE', 'ai.guardrails.blockUnderwritingDecisions', true, 'AI may not make underwriting decisions', 'PDF'],
    ['AI_GOVERNANCE', 'ai.guardrails.blockLegalAdvice', true, 'AI may not provide legal advice', 'PDF'],
    ['BILLING', 'billing.downgradeMode', 'READ_ONLY_FOR_REMOVED_FEATURES', 'On downgrade, features from the previous package become read-only', 'PDF'],
    ['BILLING', 'advanceCredit.alertThresholdsPercent', [80, 95, 100], 'Risk alert thresholds for advance credit', 'PDF'],
  ];
  table({
    path: '01-platform-administration/platform-settings.json', module: 'Platform Administration', entity: 'PlatformSetting',
    description: 'Platform-wide (Super Admin) configuration values. Every change is mirrored in the audit log with previous values.',
    fk: { updatedByUserId: 'User' },
    enums: { category: ['SECURITY', 'DATA_ISOLATION', 'API', 'AUDIT', 'COMPLIANCE', 'AI_GOVERNANCE', 'BILLING'], basis: ['PDF', 'ASSUMPTION'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.1', '1.2 Tier A', '1.3', '1.6'],
  }, settings.map(([category, key, value, description, basis], i) => ({
    id: `platform_setting_${String(i + 1).padStart(3, '0')}`, category, key, value, description, basis,
    scope: 'PLATFORM', updatedByUserId: i % 3 === 0 ? 'user_002' : 'user_001', updatedAt: at(addDays('2026-02-01', i * 9), '16:30'),
  })));

  table({
    path: '01-platform-administration/system-jobs.json', module: 'Platform Administration', entity: 'SystemJob',
    description: 'Scheduled platform jobs (billing activation/expiration cron, SLA scanner, DNC refresh, AI lead resurrection, usage alerts).',
    enums: { lastRunStatus: ['SUCCESS', 'FAILED', 'RUNNING'] }, sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.5 Automated Billing Lifecycle', '1.3 SLA Timers', '4.10', '8.4'],
  }, [
    ['Billing activation / expiration cron', 'BILLING_ACCOUNT_STATUS', '0 * * * *', 'SUCCESS'],
    ['Payment reminder dispatcher (SMS + email)', 'PAYMENT_REMINDERS', '0 13 * * *', 'SUCCESS'],
    ['Advance credit threshold monitor', 'CREDIT_THRESHOLD_ALERTS', '*/15 * * * *', 'SUCCESS'],
    ['SLA timer & stuck-file scanner', 'SLA_ESCALATION_SCAN', '*/30 * * * *', 'SUCCESS'],
    ['Federal & State DNC list refresh', 'DNC_LIST_REFRESH', '0 6 * * 1', 'FAILED'],
    ['AI lead resurrection candidate scan (6-24 months)', 'AI_LEAD_RESURRECTION', '0 9 * * 2', 'SUCCESS'],
    ['Consent expiry & renewal scan', 'CONSENT_RENEWAL_SCAN', '0 7 * * *', 'SUCCESS'],
    ['Scheduled / recurring task release', 'TASK_SCHEDULER', '*/5 * * * *', 'RUNNING'],
  ].map(([name, jobKey, cron, st], i) => ({
    id: `system_job_${String(i + 1).padStart(3, '0')}`, name, jobKey, cronExpression: cron, timezone: 'UTC', isEnabled: true,
    lastRunStatus: st, lastRunAt: at('2026-10-20', ['15:00', '13:00', '15:45', '15:30', '06:00', '09:00', '07:00', '15:55'][i]),
    lastError: st === 'FAILED' ? 'Upstream DNC registry file download timed out after 3 retries (mock error)' : null,
  })));

  table({
    path: '01-platform-administration/webhooks.json', module: 'Platform Administration', entity: 'Webhook',
    description: 'Incoming and outgoing webhooks for external system triggers (managed by Super Admin).',
    fk: { tenantId: 'Tenant?', createdByUserId: 'User' }, enums: { direction: ['INCOMING', 'OUTGOING'], status: ['ACTIVE', 'DISABLED', 'FAILING'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.2 Tier A - Manage incoming and outgoing webhooks'],
  }, [
    [null, 'OUTGOING', 'Platform billing events to finance warehouse', ['invoice.paid', 'invoice.payment_failed', 'subscription.updated'], 'ACTIVE'],
    [null, 'INCOMING', 'Gateway payment status callbacks', ['payment.succeeded', 'payment.failed', 'refund.created'], 'ACTIVE'],
    ['tenant_001', 'OUTGOING', 'Loan milestone changes to partner reporting', ['loan.milestone_changed'], 'ACTIVE'],
    ['tenant_002', 'INCOMING', 'Website lead form capture', ['lead.created'], 'ACTIVE'],
    ['tenant_003', 'OUTGOING', 'Underwriting decision feed', ['underwriting.decision_recorded'], 'FAILING'],
    ['tenant_004', 'INCOMING', 'IDX saved-search events', ['idx.search_saved', 'idx.listing_favorited'], 'DISABLED'],
  ].map(([tenantId, direction, name, events, status], i) => ({
    id: `webhook_${String(i + 1).padStart(3, '0')}`, tenantId, direction, name, events,
    url: direction === 'OUTGOING' ? `https://hooks.example.com/mock/${i + 1}` : `https://api.example.com/mock/webhooks/in/${i + 1}`,
    signingSecretRef: `vault://mock/webhooks/${i + 1}`, status,
    lastDeliveryAt: at(addDays('2026-10-19', -i), '12:00'),
    consecutiveFailures: status === 'FAILING' ? 7 : 0, createdByUserId: 'user_001', createdAt: at(addDays('2026-03-01', i * 11), '10:00'),
  })));

  table({
    path: '01-platform-administration/call-routing-rules.json', module: 'Platform Administration', entity: 'CallRoutingRule',
    description: 'Call routing, escalation rules and queue limits (platform defaults by Super Admin, team-level overrides).',
    fk: { tenantId: 'Tenant?', teamId: 'Team?', escalateToUserId: 'User?', updatedByUserId: 'User' },
    enums: { strategy: ['ROUND_ROBIN', 'LONGEST_IDLE', 'SKILL_BASED', 'FIXED_ASSIGNEE'], scope: ['PLATFORM', 'TENANT', 'TEAM'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.2 Tier A - call routing, escalation rules, queue limits', '1.2 Tier C - team call window rules'],
  }, [
    [null, null, 'PLATFORM', 'Platform default inbound queue', 'LONGEST_IDLE', 20, 90, null, 'user_001'],
    ['tenant_001', 'team_002', 'TEAM', 'BluePeak lending inbound', 'ROUND_ROBIN', 8, 45, 'user_011', 'user_010'],
    ['tenant_001', 'team_003', 'TEAM', 'BluePeak processing desk line', 'FIXED_ASSIGNEE', 4, 120, 'user_011', 'user_010'],
    ['tenant_002', 'team_004', 'TEAM', 'Keystone buyer hotline', 'ROUND_ROBIN', 6, 60, 'user_020', 'user_020'],
    ['tenant_003', 'team_006', 'TEAM', 'Riverbend retail lending', 'SKILL_BASED', 10, 60, 'user_035', 'user_030'],
    ['tenant_004', null, 'TENANT', 'Lakeshore main line', 'LONGEST_IDLE', 5, 75, 'user_040', 'user_040'],
  ].map(([tenantId, teamId, scope, name, strategy, maxQueue, maxWait, escalateToUserId, updatedByUserId], i) => ({
    id: `call_routing_rule_${String(i + 1).padStart(3, '0')}`, tenantId, teamId, scope, name, strategy,
    queueLimit: maxQueue, maxWaitSeconds: maxWait, escalateAfterSeconds: maxWait, escalateToUserId,
    afterHoursAction: i === 0 ? 'VOICEMAIL' : 'VOICEMAIL_AND_TASK', updatedByUserId, updatedAt: at(addDays('2026-05-01', i * 13), '18:00'),
  })));

  // ---------------- 02 WHITE LABEL ----------------
  table({
    path: '02-white-label-reseller/resellers.json', module: 'White Label / Reseller', entity: 'Reseller',
    description: 'White-Label partner (reseller) accounts provisioned by the Super Admin.',
    fk: { provisionedByUserId: 'User' }, enums: { status: ['ACTIVE', 'SUSPENDED', 'PENDING'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.2 Tier A - Provision, suspend, and manage White-Label partner accounts', '1.2 Tier B'],
  }, [
    ['reseller_001', 'Summit Lending Tech Partners', 'ACTIVE', 20, '2025-11-03'],
    ['reseller_002', 'HarborView CRM Solutions', 'ACTIVE', 25, '2026-01-14'],
    ['reseller_003', 'Prairie Digital Realty Systems', 'SUSPENDED', 20, '2026-02-20'],
  ].map(([id, name, status, share, created]) => ({
    id, name, legalName: `${name} LLC (Mock)`, status, platformRevenueSharePercent: share,
    billingEmail: `billing@${id.replace('_', '')}.example.com`, supportEmail: `support@${id.replace('_', '')}.example.com`,
    maxSubTenants: id === 'reseller_001' ? 25 : 10, provisionedByUserId: 'user_001', createdAt: at(created, '14:00'),
    suspendedAt: status === 'SUSPENDED' ? at('2026-09-02', '12:00') : null,
    suspensionReason: status === 'SUSPENDED' ? 'Unpaid platform application fees for 60+ days (mock scenario)' : null,
  })));

  table({
    path: '02-white-label-reseller/white-label-configurations.json', module: 'White Label / Reseller', entity: 'WhiteLabelConfiguration',
    description: 'Branding engine: logos, portal CSS theme, portal layout and welcome content per reseller (and optional tenant override).',
    fk: { resellerId: 'Reseller', tenantId: 'Tenant?', updatedByUserId: 'User' }, enums: { portalLayout: ['SIDEBAR', 'TOP_NAV', 'MINIMAL'] },
    sourceType: 'PDF', pdfRefs: ['1.2 Tier B - Branding Engine'],
  }, [
    ['reseller_001', null, 'Summit CRM', '#0B4F6C', '#F2A541', 'SIDEBAR', 'user_004'],
    ['reseller_002', null, 'HarborView Pro', '#1D3557', '#E63946', 'TOP_NAV', 'user_005'],
    ['reseller_003', null, 'Prairie Realty Cloud', '#3A5A40', '#DAD7CD', 'MINIMAL', 'user_006'],
    ['reseller_001', 'tenant_002', 'Keystone Client Hub', '#2B2D42', '#EF8354', 'TOP_NAV', 'user_004'],
    ['reseller_002', 'tenant_005', 'Cedar Grove Client Portal', '#344E41', '#A3B18A', 'MINIMAL', 'user_005'],
  ].map(([resellerId, tenantId, brand, primary, accent, layout, by], i) => ({
    id: `wl_config_${String(i + 1).padStart(3, '0')}`, resellerId, tenantId, brandName: brand,
    logoUrl: `https://cdn.example.com/mock/brand/${i + 1}/logo.svg`, faviconUrl: `https://cdn.example.com/mock/brand/${i + 1}/favicon.png`,
    portalCssThemeUrl: `https://cdn.example.com/mock/brand/${i + 1}/portal-theme.css`,
    theme: { primaryColor: primary, accentColor: accent, fontFamily: i % 2 ? 'Inter' : 'Source Sans 3' },
    portalLayout: layout, welcomeContent: `Welcome to ${brand}. Track your progress, upload documents and message your team in one place.`,
    updatedByUserId: by, updatedAt: at(addDays('2026-04-02', i * 17), '17:20'),
  })));

  table({
    path: '02-white-label-reseller/domain-settings.json', module: 'White Label / Reseller', entity: 'DomainSetting',
    description: 'CNAME / custom domains for CRM app and customer portals.',
    fk: { resellerId: 'Reseller', tenantId: 'Tenant?' }, enums: { purpose: ['CRM_APP', 'CUSTOMER_PORTAL', 'PARTNER_PORTAL'], status: ['VERIFIED', 'PENDING_DNS', 'FAILED'] },
    sourceType: 'PDF', pdfRefs: ['1.2 Tier B - CNAME/custom domains'],
  }, [
    ['reseller_001', null, 'crm.summitlending.example.com', 'CRM_APP', 'VERIFIED'],
    ['reseller_001', 'tenant_002', 'portal.keystonerealty.example.com', 'CUSTOMER_PORTAL', 'VERIFIED'],
    ['reseller_001', 'tenant_004', 'clients.lakeshorehomes.example.com', 'CUSTOMER_PORTAL', 'PENDING_DNS'],
    ['reseller_002', null, 'app.harborviewcrm.example.com', 'CRM_APP', 'VERIFIED'],
    ['reseller_002', 'tenant_006', 'partners.pinnaclemortgage.example.com', 'PARTNER_PORTAL', 'FAILED'],
    ['reseller_003', null, 'crm.prairierealty.example.com', 'CRM_APP', 'VERIFIED'],
  ].map(([resellerId, tenantId, domain, purpose, status], i) => ({
    id: `domain_${String(i + 1).padStart(3, '0')}`, resellerId, tenantId, domain, purpose,
    cnameTarget: 'tenants.crm-platform.example.net', status, sslStatus: status === 'VERIFIED' ? 'ISSUED' : 'PENDING',
    verifiedAt: status === 'VERIFIED' ? at(addDays('2026-04-10', i * 5), '09:00') : null,
    lastCheckedAt: at('2026-10-20', '06:00'), lastError: status === 'FAILED' ? 'CNAME record points to an unexpected target (mock)' : null,
  })));

  table({
    path: '02-white-label-reseller/sender-identities.json', module: 'White Label / Reseller', entity: 'SenderIdentity',
    description: 'Email sender identity (display name / from address) and SMS caller ID customization.',
    fk: { resellerId: 'Reseller?', tenantId: 'Tenant?' }, enums: { channel: ['EMAIL', 'SMS'], status: ['VERIFIED', 'PENDING', 'REJECTED'] },
    sourceType: 'PDF', pdfRefs: ['1.2 Tier B - Email sender identity; SMS Caller ID customization'],
  }, [
    ['reseller_001', null, 'EMAIL', 'Summit CRM', 'no-reply@summitlending.example.com', 'VERIFIED'],
    ['reseller_001', 'tenant_002', 'EMAIL', 'Keystone Realty Partners', 'team@keystonerealty.example.com', 'VERIFIED'],
    ['reseller_001', 'tenant_002', 'SMS', 'KEYSTONE', phone(), 'VERIFIED'],
    ['reseller_002', 'tenant_005', 'EMAIL', 'Cedar Grove Realty', 'hello@cedargrove.example.com', 'PENDING'],
    [null, 'tenant_001', 'EMAIL', 'BluePeak Mortgage', 'loans@bluepeak.example.com', 'VERIFIED'],
    [null, 'tenant_001', 'SMS', 'BLUEPEAK', phone(), 'VERIFIED'],
    [null, 'tenant_003', 'SMS', 'RIVERBEND', phone(), 'REJECTED'],
  ].map(([resellerId, tenantId, channel, displayName, address, status], i) => ({
    id: `sender_identity_${String(i + 1).padStart(3, '0')}`, resellerId, tenantId, channel, displayName,
    fromAddress: channel === 'EMAIL' ? address : null, callerIdNumber: channel === 'SMS' ? address : null, status,
    createdAt: at(addDays('2026-03-15', i * 12), '15:00'),
  })));

  table({
    path: '02-white-label-reseller/reseller-payment-gateways.json', module: 'White Label / Reseller', entity: 'ResellerPaymentGateway',
    description: 'Reseller-owned Stripe / Chargebee connections using a platform application-fee model (Super Admin share deducted at transaction time).',
    fk: { resellerId: 'Reseller' }, enums: { gateway: ['STRIPE', 'CHARGEBEE'], status: ['CONNECTED', 'DISCONNECTED', 'RESTRICTED'] },
    sourceType: 'PDF', pdfRefs: ['1.2 Tier B - Integrated Payment Gateway Revenue Share'],
  }, [
    ['reseller_001', 'STRIPE', 'CONNECTED', 20], ['reseller_001', 'CHARGEBEE', 'CONNECTED', 20],
    ['reseller_002', 'STRIPE', 'CONNECTED', 25], ['reseller_003', 'STRIPE', 'RESTRICTED', 20],
  ].map(([resellerId, gateway, status, fee], i) => ({
    id: `reseller_gateway_${String(i + 1).padStart(3, '0')}`, resellerId, gateway, status,
    connectedAccountRef: `acct_mock_${resellerId}_${gateway.toLowerCase()}`, applicationFeePercent: fee,
    feeDeductionTiming: 'AT_TRANSACTION', connectedAt: at(addDays('2025-12-01', i * 30), '12:00'),
  })));

  // ---------------- 03 TENANTS ----------------
  const plans = [
    ['plan_bronze', 'Bronze', 'BRONZE', null, 149, 1490, 3, 5, 1000, 300, 200000, false],
    ['plan_gold', 'Gold', 'GOLD', null, 349, 3490, 8, 15, 3000, 1000, 600000, false],
    ['plan_platinum', 'Platinum', 'PLATINUM', null, 699, 6990, 15, 30, 7500, 2500, 1500000, false],
    ['plan_enterprise', 'Enterprise', 'ENTERPRISE', null, 1499, 14990, 40, 100, 20000, 8000, 5000000, false],
    ['plan_summit_gold_plus', 'Summit Gold Plus (custom package)', 'GOLD', 'reseller_001', 399, 3990, 10, 15, 4000, 1200, 800000, true],
    ['plan_harbor_starter', 'HarborView Starter (custom package)', 'BRONZE', 'reseller_002', 129, 1290, 2, 4, 800, 250, 150000, true],
  ];
  const planModules = {
    BRONZE: ['module_customer_portals', 'module_hr_tracking', 'module_team_communication'],
    GOLD: ['module_customer_portals', 'module_hr_tracking', 'module_team_communication', 'module_esignature', 'module_ai_drafting'],
    PLATINUM: ['module_customer_portals', 'module_hr_tracking', 'module_team_communication', 'module_esignature', 'module_ai_drafting', 'module_ai_nurture_bot', 'module_email_marketing', 'module_dnc_scrubber'],
    ENTERPRISE: ['module_customer_portals', 'module_hr_tracking', 'module_team_communication', 'module_esignature', 'module_ai_drafting', 'module_ai_nurture_bot', 'module_email_marketing', 'module_dnc_scrubber', 'module_direct_lender_layer', 'module_outbound_dialing'],
  };
  table({
    path: '03-tenant-management/subscription-plans.json', module: 'Tenant Management', entity: 'SubscriptionPlan',
    description: 'Platform pricing tiers (Bronze, Gold, Platinum, Enterprise) and reseller-defined custom packages.',
    fk: { resellerId: 'Reseller?', includedModuleIds: '[Module]' }, enums: { tier: ['BRONZE', 'GOLD', 'PLATINUM', 'ENTERPRISE'], status: ['ACTIVE', 'RETIRED'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.2 Tier B - pricing tiers Bronze, Gold, Platinum, Enterprise; custom plan packages'],
    notes: 'Prices, seat counts and included credit allocations are fictional assumptions.',
  }, plans.map(([id, name, tier, resellerId, m, a, seats, maxUsers, sms, minutes, tokens, custom]) => ({
    id, name, tier, resellerId, isCustomPackage: custom, status: 'ACTIVE', currency: 'USD', priceMonthly: m, priceAnnual: a,
    includedSeats: seats, maxUsers, pricePerExtraSeatMonthly: tier === 'BRONZE' ? 29 : 39,
    includedAllocations: { SMS_CREDITS: sms, CALL_MINUTES: minutes, AI_TOKENS: tokens },
    includedModuleIds: planModules[tier], verticalsAllowed: ['MORTGAGE', 'REALTOR'],
    apiRateLimitPerMinute: { BRONZE: 120, GOLD: 300, PLATINUM: 600, ENTERPRISE: 1200 }[tier],
  })));

  const tenants = [
    ['tenant_001', 'BluePeak Mortgage Group', 'bluepeak', null, 'plan_platinum', ['MORTGAGE'], 'MORTGAGE_BROKER', 'ACTIVE', 'America/Denver', 'Denver', 'CO', '2025-10-01', 'user_001'],
    ['tenant_002', 'Keystone Realty Partners', 'keystonerealty', 'reseller_001', 'plan_summit_gold_plus', ['REALTOR'], 'REALTOR_BROKERAGE', 'ACTIVE', 'America/Denver', 'Aurora', 'CO', '2025-12-05', 'user_004'],
    ['tenant_003', 'Riverbend Home Lending', 'riverbend', null, 'plan_enterprise', ['MORTGAGE'], 'DIRECT_LENDER', 'ACTIVE', 'America/New_York', 'Columbus', 'OH', '2025-11-17', 'user_001'],
    ['tenant_004', 'Lakeshore Homes & Loans', 'lakeshorehomes', 'reseller_001', 'plan_gold', ['MORTGAGE', 'REALTOR'], 'HYBRID', 'ACTIVE', 'America/Chicago', 'Evanston', 'IL', '2026-02-09', 'user_004'],
    ['tenant_005', 'Cedar Grove Realty', 'cedargrove', 'reseller_002', 'plan_harbor_starter', ['REALTOR'], 'REALTOR_BROKERAGE', 'TRIAL', 'America/Chicago', 'Austin', 'TX', '2026-10-01', 'user_005'],
    ['tenant_006', 'Pinnacle Mortgage Advisors', 'pinnaclemortgage', 'reseller_002', 'plan_bronze', ['MORTGAGE'], 'MORTGAGE_BROKER', 'ACTIVE', 'America/Phoenix', 'Phoenix', 'AZ', '2026-03-03', 'user_005'],
    ['tenant_007', 'Granite State Lending', 'granitestate', null, 'plan_bronze', ['MORTGAGE'], 'MORTGAGE_BROKER', 'SUSPENDED', 'America/New_York', 'Manchester', 'NH', '2026-04-21', 'user_001'],
  ];
  table({
    path: '03-tenant-management/tenants.json', module: 'Tenant Management', entity: 'Tenant',
    description: 'Customer accounts (tenants). Directly owned by the platform or provisioned under a White-Label reseller.',
    fk: { resellerId: 'Reseller?^', currentPlanId: 'SubscriptionPlan^', downgradedFromPlanId: 'SubscriptionPlan?', provisionedByUserId: 'User' },
    enums: { status: ['ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED'], businessType: ['MORTGAGE_BROKER', 'DIRECT_LENDER', 'REALTOR_BROKERAGE', 'HYBRID'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.1 Data Scoping - The Wall', '1.2 Tier B - Sub-Tenant & Tier Management'],
  }, tenants.map(([id, name, slugName, resellerId, planId, verticals, type, status, tz, city, state, created, by]) => ({
    id, name, slug: slugName, resellerId, currentPlanId: planId, verticals, businessType: type, status,
    isDirectLender: type === 'DIRECT_LENDER', timezone: tz, headquarters: { city, state, country: 'US' },
    primaryDomain: `${slugName}.example.com`, seatLimit: null, activeUserCount: null,
    downgradedFromPlanId: id === 'tenant_006' ? 'plan_gold' : null,
    readOnlyFeatures: id === 'tenant_006' ? ['module_esignature', 'module_ai_drafting'] : [],
    suspendedAt: status === 'SUSPENDED' ? at('2026-10-08', '04:00') : null,
    suspensionReason: status === 'SUSPENDED' ? 'PAYMENT_FAILED_ADVANCE_CREDIT_EXHAUSTED' : null,
    trialEndsAt: status === 'TRIAL' ? at('2026-10-31', '23:59') : null,
    provisionedByUserId: by, createdAt: at(created, '15:00'), isMockData: true,
  })));

  table({
    path: '03-tenant-management/tenant-settings.json', module: 'Tenant Management', entity: 'TenantSetting',
    description: 'Per-tenant configuration: call windows, frequency caps, AI toggles, HITL review, rate limits, SLA defaults, task status labels.',
    fk: { tenantId: 'Tenant1^', updatedByUserId: 'User' }, sourceType: 'PDF_AND_INFERRED',
    pdfRefs: ['1.3 Compliance & Communication Guardrails', '1.3 AI Safety Protocols', '1.3 System Rate Limiting', '8.2.1.3 status names configurable'],
  }, tenants.map(([tid], i) => {
    const admin = ['user_010', 'user_020', 'user_030', 'user_040', 'user_050', 'user_060', 'user_070'][i];
    return {
      id: `tenant_setting_${String(i + 1).padStart(3, '0')}`, tenantId: tid,
      callWindow: { start: i === 2 ? '09:00' : '08:00', end: '20:00', basis: 'LEAD_LOCAL_TIME_ZONE', weekendsAllowed: i !== 2 },
      frequencyCaps: { smsPerContactPerWeek: i === 2 ? 3 : 5, emailPerContactPerWeek: 4, aiVoiceCallsPerContactPerMonth: 2, period: 'ROLLING_7_DAYS' },
      aiToggles: { drafting: i !== 6, recommendations: true, nurtureBot: [0, 2].includes(i), communicationSummarization: i !== 5, aiVoice: i === 0 },
      hitlRequired: { smsDrafts: true, emailDrafts: true, voicemailScripts: true },
      rateLimits: { apiRequestsPerMinute: [600, 400, 1200, 300, 120, 120, 120][i], fileUploadsPerHour: [500, 300, 1000, 300, 100, 100, 50][i] },
      slaDefaults: { untouchedFileEscalationDays: 2, overdueTaskEscalationHours: 24 },
      taskStatusLabels: i === 1 ? { WAITING: 'Waiting on Client' } : {},
      security: { mfaRequired: i !== 4, sessionTimeoutMinutes: i === 2 ? 15 : 30, ipRestrictionEnabled: i === 2 },
      leadRouting: { defaultMethod: ['ROUND_ROBIN', 'PERFORMANCE_BASED', 'SPEED_TO_LEAD', 'ROUND_ROBIN', 'ROUND_ROBIN', 'ROUND_ROBIN', 'ROUND_ROBIN'][i], speedToLeadMinutes: 5 },
      updatedByUserId: admin, updatedAt: at(addDays('2026-09-01', i * 3), '14:10'),
    };
  }));

  const activations = [];
  const addAct = (tenantId, moduleId, status, source, cap = null) => activations.push({ tenantId, moduleId, status, source, cap });
  const tenantModules = {
    tenant_001: [['module_mortgage_crm', 'ACTIVE'], ...planModules.PLATINUM.map((m) => [m, 'ACTIVE']), ['module_ai_voice', 'TRIAL', 'ADD_ON'], ['module_screen_share', 'ACTIVE', 'ADD_ON']],
    tenant_002: [['module_realtor_crm', 'ACTIVE'], ...planModules.GOLD.map((m) => [m, 'ACTIVE']), ['module_marketing_tools', 'ACTIVE', 'ADD_ON'], ['module_vendor_marketplace', 'ACTIVE', 'ADD_ON'], ['module_email_marketing', 'ACTIVE', 'ADD_ON']],
    tenant_003: [['module_mortgage_crm', 'ACTIVE'], ...planModules.ENTERPRISE.map((m) => [m, 'ACTIVE'])],
    tenant_004: [['module_mortgage_crm', 'ACTIVE'], ['module_realtor_crm', 'ACTIVE'], ...planModules.GOLD.map((m) => [m, 'ACTIVE']), ['module_live_transfer', 'TRIAL', 'ADD_ON']],
    tenant_005: [['module_realtor_crm', 'TRIAL'], ...planModules.BRONZE.map((m) => [m, 'TRIAL'])],
    tenant_006: [['module_mortgage_crm', 'ACTIVE'], ...planModules.BRONZE.map((m) => [m, 'ACTIVE']), ['module_esignature', 'READ_ONLY'], ['module_ai_drafting', 'READ_ONLY']],
    tenant_007: [['module_mortgage_crm', 'SUSPENDED'], ...planModules.BRONZE.map((m) => [m, 'SUSPENDED'])],
  };
  for (const [t, mods] of Object.entries(tenantModules)) for (const [m, st, src] of mods) addAct(t, m, st, src || 'PLAN', src === 'ADD_ON' ? 2500 : null);
  table({
    path: '03-tenant-management/tenant-module-activations.json', module: 'Tenant Management', entity: 'TenantModuleActivation',
    description: 'Per-tenant module/add-on activation with status (active, trial, suspended, read-only after downgrade) and usage caps.',
    fk: { tenantId: 'Tenant^', moduleId: 'Module^', activatedByUserId: 'User' },
    enums: { status: ['ACTIVE', 'TRIAL', 'SUSPENDED', 'READ_ONLY', 'INACTIVE'], source: ['PLAN', 'ADD_ON'] },
    sourceType: 'PDF', pdfRefs: ['1.2 Tier A - module status (active, trial, suspended)', '1.2 Tier A - downgrade read-only', '1.3 No-Code Module Manager'],
  }, activations.map((a, i) => ({
    id: `module_activation_${String(i + 1).padStart(3, '0')}`, tenantId: a.tenantId, moduleId: a.moduleId, status: a.status, source: a.source,
    usageCap: a.cap ? { unit: 'ACTIONS_PER_MONTH', value: a.cap } : null,
    activatedByUserId: ['tenant_002', 'tenant_004', 'tenant_005', 'tenant_006'].includes(a.tenantId) ? (['tenant_005', 'tenant_006'].includes(a.tenantId) ? 'user_005' : 'user_004') : 'user_001',
    activatedAt: at(addDays('2026-01-10', i * 3), '12:00'),
    readOnlySince: a.status === 'READ_ONLY' ? at('2026-09-01', '00:00') : null,
  })));

  const steps = ['ACCOUNT_CREATED', 'BRANDING', 'USERS_INVITED', 'PIPELINES_CONFIGURED', 'TAGS_AND_ROUTING', 'TEMPLATES_IMPORTED', 'INTEGRATIONS_CONNECTED', 'PLATFORM_TOUR_COMPLETED'];
  table({
    path: '03-tenant-management/tenant-onboarding.json', module: 'Tenant Management', entity: 'TenantOnboarding',
    description: 'Onboarding & tenant provisioning flow / setup wizard progress and platform tour status.',
    fk: { tenantId: 'Tenant1^', ownerUserId: 'User' }, enums: { status: ['COMPLETED', 'IN_PROGRESS', 'NOT_STARTED', 'BLOCKED'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.8 Onboarding & Tenant Provisioning Flow / Platform tour guide', '2.2 Simple onboarding/setup wizard'],
  }, tenants.map(([tid, , , , , , , status, , , , created], i) => {
    const done = [8, 8, 8, 7, 3, 8, 6][i];
    return {
      id: `onboarding_${String(i + 1).padStart(3, '0')}`, tenantId: tid,
      ownerUserId: ['user_010', 'user_020', 'user_030', 'user_040', 'user_050', 'user_060', 'user_070'][i],
      steps: steps.map((s, j) => ({ step: s, completed: j < done, completedAt: j < done ? at(addDays(created, j * 2), '16:00') : null })),
      completedSteps: done, totalSteps: steps.length, percentComplete: Math.round((done / steps.length) * 100),
      status: done === steps.length ? 'COMPLETED' : status === 'SUSPENDED' ? 'BLOCKED' : 'IN_PROGRESS',
      platformTourCompleted: done === steps.length,
    };
  }));

  table({
    path: '04-users-roles-permissions/ip-access-rules.json', module: 'Users, Roles & Permissions', entity: 'IpAccessRule',
    description: 'IP-based access restrictions (enterprise security).',
    fk: { tenantId: 'Tenant?', createdByUserId: 'User' }, enums: { ruleType: ['ALLOW', 'DENY'], appliesTo: ['ALL_USERS', 'ADMINS_ONLY', 'PLATFORM_STAFF'] },
    sourceType: 'PDF_AND_INFERRED', pdfRefs: ['1.1 Enterprise Security - IP-based access restrictions'],
  }, [
    [null, 'ALLOW', '192.0.2.0/24', 'PLATFORM_STAFF', 'Platform operations VPN', 'user_001'],
    ['tenant_003', 'ALLOW', '198.51.100.0/24', 'ALL_USERS', 'Riverbend branch network', 'user_030'],
    ['tenant_003', 'ALLOW', '203.0.113.64/27', 'ADMINS_ONLY', 'Riverbend admin VPN', 'user_030'],
    ['tenant_001', 'DENY', '203.0.113.200/32', 'ALL_USERS', 'Blocked after repeated failed logins', 'user_010'],
  ].map(([tenantId, ruleType, cidr, appliesTo, description, by], i) => ({
    id: `ip_rule_${String(i + 1).padStart(3, '0')}`, tenantId, ruleType, cidr, appliesTo, description, isActive: true,
    createdByUserId: by, createdAt: at(addDays('2026-05-05', i * 20), '13:00'),
  })));
  void ip;
}
