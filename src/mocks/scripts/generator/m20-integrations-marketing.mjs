// Modules 20 (integrations) and 21 (marketing)
import { table, all, at, addDays, addMinutes, addHours, SNAPSHOT } from '../lib/ctx.mjs'
import { effectiveConsent } from './m19a-consent.mjs'

const CATALOG = [
  ['stripe', 'Stripe', 'PAYMENT'],
  ['chargebee', 'Chargebee', 'PAYMENT'],
  ['google_calendar', 'Google Calendar', 'CALENDAR'],
  ['outlook_calendar', 'Microsoft Outlook Calendar', 'CALENDAR'],
  ['gmail_api', 'Gmail (API)', 'EMAIL'],
  ['imap_email', 'IMAP Email', 'EMAIL'],
  ['voip_telephony', 'VoIP / Click-to-call Provider (mock)', 'TELEPHONY'],
  ['sms_gateway', 'SMS Gateway (mock)', 'SMS'],
  ['zoom', 'Zoom', 'MEETING'],
  ['google_meet', 'Google Meet', 'MEETING'],
  ['encompass', 'Encompass', 'LOS'],
  ['calyx', 'Calyx', 'LOS'],
  ['lendingpad', 'LendingPad', 'LOS'],
  ['byte', 'Byte', 'LOS'],
  ['blend', 'Blend', 'LOS'],
  ['lending_box', 'Lending Box', 'LOS'],
  ['arive', 'ARIVE', 'LOS'],
  ['blue_sage', 'Blue Sage', 'LOS'],
  ['zillow', 'Zillow', 'LEAD_SOURCE'],
  ['lendingtree', 'LendingTree', 'LEAD_SOURCE'],
  ['realtor_com', 'Realtor.com', 'LEAD_SOURCE'],
  ['homes_com', 'Homes.com', 'LEAD_SOURCE'],
  ['bankrate', 'Bankrate', 'LEAD_SOURCE'],
  ['credit_karma', 'Credit Karma', 'LEAD_SOURCE'],
  ['nerdwallet', 'NerdWallet', 'LEAD_SOURCE'],
  ['redfin', 'Redfin', 'LEAD_SOURCE'],
  ['idx_mls', 'IDX / MLS Feed', 'IDX_MLS'],
  ['sierra', 'Sierra Interactive', 'LEAD_SOURCE'],
  ['real_geeks', 'Real Geeks', 'LEAD_SOURCE'],
  ['lead_aggregator_api', 'Generic Lead Aggregator API', 'LEAD_SOURCE'],
  ['facebook_ads', 'Facebook Ads', 'ADS'],
  ['google_ads', 'Google Ads', 'ADS'],
  ['tiktok_ads', 'TikTok Ads', 'ADS'],
  ['linkedin', 'LinkedIn Lead Gen', 'ADS'],
  ['work_number', 'The Work Number', 'VERIFICATION'],
  ['plaid', 'Plaid', 'VERIFICATION'],
  ['finicity', 'Finicity', 'VERIFICATION'],
  ['mx', 'MX', 'VERIFICATION'],
  ['accountchek', 'AccountChek', 'VERIFICATION'],
  ['fraud_guard', 'Fraud Guard', 'FRAUD'],
  ['dataverify', 'DataVerify', 'FRAUD'],
  ['esignature', 'E-Signature Provider (mock)', 'ESIGNATURE'],
]

export function run() {
  table(
    {
      path: '20-integrations/integrations.json',
      module: 'Integrations',
      entity: 'Integration',
      description:
        'Integration catalog named in the PDF (payments, calendar, email, telephony, LOS, lead sources, IDX, ads, verification, fraud, e-signature, meetings). Phase-1 verification/fraud/AUS data is entered manually.',
      enums: {
        category: [
          'PAYMENT',
          'CALENDAR',
          'EMAIL',
          'TELEPHONY',
          'SMS',
          'MEETING',
          'LOS',
          'LEAD_SOURCE',
          'IDX_MLS',
          'ADS',
          'VERIFICATION',
          'FRAUD',
          'ESIGNATURE',
        ],
        phase1Mode: ['API', 'MANUAL_IMPORT', 'EXPORT_IMPORT'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '2.5 Integrations & Ecosystem',
        '3.1-3.3 lead intake',
        '3.2 LOS integration/export-import',
        '5.1 Verification / Fraud tools',
        '8.3 Zoom/Meet',
      ],
    },
    CATALOG.map(([key, name, category]) => ({
      id: `integration_${key}`,
      key: key.toUpperCase(),
      name,
      category,
      phase1Mode: ['VERIFICATION', 'FRAUD'].includes(category)
        ? 'MANUAL_IMPORT'
        : category === 'LOS'
          ? 'EXPORT_IMPORT'
          : 'API',
      isAvailable: true,
    })),
  )

  const cfg = [
    [null, 'stripe', 'CONNECTED', 'user_001'],
    [null, 'chargebee', 'CONNECTED', 'user_001'],
    ['tenant_001', 'arive', 'CONNECTED', 'user_010'],
    ['tenant_001', 'zillow', 'CONNECTED', 'user_010'],
    ['tenant_001', 'lendingtree', 'CONNECTED', 'user_010'],
    ['tenant_001', 'google_calendar', 'CONNECTED', 'user_012'],
    ['tenant_001', 'facebook_ads', 'ERROR', 'user_010'],
    ['tenant_001', 'voip_telephony', 'CONNECTED', 'user_010'],
    ['tenant_001', 'bankrate', 'CONNECTED', 'user_010'],
    ['tenant_002', 'idx_mls', 'CONNECTED', 'user_020'],
    ['tenant_002', 'redfin', 'CONNECTED', 'user_020'],
    ['tenant_002', 'outlook_calendar', 'CONNECTED', 'user_021'],
    ['tenant_002', 'real_geeks', 'DISCONNECTED', 'user_020'],
    ['tenant_002', 'zoom', 'CONNECTED', 'user_020'],
    ['tenant_003', 'encompass', 'CONNECTED', 'user_030'],
    ['tenant_003', 'gmail_api', 'CONNECTED', 'user_030'],
    ['tenant_003', 'google_meet', 'CONNECTED', 'user_030'],
    ['tenant_004', 'lendingpad', 'PENDING_AUTH', 'user_040'],
    ['tenant_004', 'idx_mls', 'CONNECTED', 'user_040'],
    ['tenant_006', 'imap_email', 'CONNECTED', 'user_060'],
  ]
  const configs = table(
    {
      path: '20-integrations/integration-configurations.json',
      module: 'Integrations',
      entity: 'IntegrationConfiguration',
      description:
        'Tenant (or platform) connections to integrations. Credentials are never stored here - only a vault reference placeholder.',
      fk: { tenantId: 'Tenant?', integrationId: 'Integration^', connectedByUserId: 'User' },
      enums: { status: ['CONNECTED', 'ERROR', 'DISCONNECTED', 'PENDING_AUTH'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['2.5 Calendar sync; Secure email integration (API / IMAP)', '1.2 Tier A Stripe + Chargebee'],
    },
    cfg.map(([tenantId, key, status, by], i) => ({
      id: `integration_config_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      integrationId: `integration_${key}`,
      status,
      credentialRef: `vault://mock/${tenantId || 'platform'}/${key}`,
      settings:
        key === 'idx_mls'
          ? { mlsBoard: 'MOCK-MLS-BOARD', refreshMinutes: 15 }
          : key.includes('calendar')
            ? { twoWaySync: true }
            : {},
      connectedByUserId: by,
      connectedAt: at(addDays('2026-01-10', i * 9), '15:00'),
      lastSyncAt:
        status === 'CONNECTED'
          ? at('2026-10-20', `${String(10 + (i % 6)).padStart(2, '0')}:00`)
          : status === 'ERROR'
            ? at('2026-10-18', '09:00')
            : null,
      lastError: status === 'ERROR' ? 'OAuth token expired - reconnect required (mock)' : null,
    })),
  )
  const logs = []
  configs.forEach((c, i) => {
    if (c.status === 'PENDING_AUTH' || c.status === 'DISCONNECTED') return
    const ok = c.status !== 'ERROR'
    logs.push({
      configurationId: c.id,
      tenantId: c.tenantId,
      direction:
        c.integrationId.includes('arive') || c.integrationId.includes('encompass')
          ? 'BIDIRECTIONAL'
          : 'INBOUND',
      status: ok ? (i % 7 === 3 ? 'PARTIAL' : 'SUCCESS') : 'FAILED',
      recordsProcessed: ok ? 5 + ((i * 3) % 40) : 0,
      recordsFailed: ok ? (i % 7 === 3 ? 2 : 0) : 0,
      errorMessage: ok
        ? i % 7 === 3
          ? '2 records skipped: duplicate lead detected'
          : null
        : 'HTTP 401 from provider (mock)',
      startedAt: c.lastSyncAt || at('2026-10-18', '09:00'),
    })
    if (ok && i % 2 === 0)
      logs.push({
        configurationId: c.id,
        tenantId: c.tenantId,
        direction: 'INBOUND',
        status: 'SUCCESS',
        recordsProcessed: 3 + i,
        recordsFailed: 0,
        errorMessage: null,
        startedAt: addHours(c.lastSyncAt, -24),
      })
  })
  table(
    {
      path: '20-integrations/integration-sync-logs.json',
      module: 'Integrations',
      entity: 'IntegrationSyncLog',
      description: 'Integration sync runs (success / partial / failed) per connection.',
      fk: { configurationId: 'IntegrationConfiguration^', tenantId: 'Tenant?' },
      enums: {
        direction: ['INBOUND', 'OUTBOUND', 'BIDIRECTIONAL'],
        status: ['SUCCESS', 'PARTIAL', 'FAILED'],
      },
      appendOnly: true,
      sourceType: 'INFERRED',
      pdfRefs: ['2.5 Integrations'],
    },
    logs
      .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
      .map((l, i) => ({
        id: `integration_sync_${String(i + 1).padStart(3, '0')}`,
        ...l,
        finishedAt: addMinutes(l.startedAt, 2),
      })),
  )
  const losCfg = (key) => configs.find((c) => c.integrationId === `integration_${key}`).id
  table(
    {
      path: '20-integrations/los-field-mappings.json',
      module: 'Integrations',
      entity: 'LosFieldMapping',
      description: 'LOS sync mapping wizard entries with conflict resolution rules.',
      fk: { configurationId: 'IntegrationConfiguration^', tenantId: 'Tenant', updatedByUserId: 'User' },
      enums: { conflictResolution: ['CRM_WINS', 'LOS_WINS', 'MANUAL_REVIEW'] },
      sourceType: 'PDF',
      pdfRefs: ['5.1 Deeper LOS sync mapping wizard + conflict resolution'],
    },
    [
      ['arive', 'tenant_001', 'mortgageLoan.loanAmount', 'Loan.BaseLoanAmount', 'LOS_WINS', null],
      ['arive', 'tenant_001', 'mortgageLoan.status', 'Loan.Milestone', 'MANUAL_REVIEW', '2026-10-16'],
      ['arive', 'tenant_001', 'borrower.monthlyIncome', 'Borrower.TotalMonthlyIncome', 'CRM_WINS', null],
      ['arive', 'tenant_001', 'contact.email', 'Borrower.Email', 'CRM_WINS', null],
      ['encompass', 'tenant_003', 'mortgageLoan.losLoanNumber', 'Loan.LoanNumber', 'LOS_WINS', null],
      ['encompass', 'tenant_003', 'underwritingReview.decision', 'Loan.UWDecision', 'LOS_WINS', '2026-10-08'],
      ['encompass', 'tenant_003', 'mortgageLoan.interestRatePercent', 'Loan.NoteRate', 'LOS_WINS', null],
      [
        'encompass',
        'tenant_003',
        'mortgageLoan.expectedClosingDate',
        'Loan.EstClosingDate',
        'MANUAL_REVIEW',
        '2026-10-12',
      ],
    ].map(([key, tenantId, crm, los, rule, conflict], i) => ({
      id: `los_mapping_${String(i + 1).padStart(3, '0')}`,
      configurationId: losCfg(key),
      tenantId,
      crmField: crm,
      losField: los,
      conflictResolution: rule,
      lastConflictAt: conflict ? at(conflict, '15:00') : null,
      openConflicts: conflict && rule === 'MANUAL_REVIEW' ? 1 : 0,
      updatedByUserId: tenantId === 'tenant_001' ? 'user_014' : 'user_032',
    })),
  )

  // ---------------- MARKETING ----------------
  const leads = all('Lead')
  const contacts = all('Contact')
  const camps = [
    [
      'tenant_002',
      'SMS_KEYWORD',
      'SMS',
      'Text HOME to 55501 - home value alerts',
      'ACTIVE',
      'user_021',
      '2026-09-01',
    ],
    [
      'tenant_001',
      'SMS_KEYWORD',
      'SMS',
      'Text RATES to 55502 - rate watch',
      'ACTIVE',
      'user_012',
      '2026-08-15',
    ],
    [
      'tenant_002',
      'MARKET_UPDATE',
      'EMAIL',
      'October market update - Aurora & Centennial',
      'COMPLETED',
      'user_020',
      '2026-10-01',
    ],
    [
      'tenant_002',
      'OPEN_HOUSE_INVITE',
      'EMAIL',
      'Open house: 77 Juniper Ridge Court (10/25)',
      'SCHEDULED',
      'user_021',
      '2026-10-22',
    ],
    [
      'tenant_002',
      'NEW_LISTING',
      'EMAIL',
      'Coming soon: 2930 Willow Bend Way',
      'DRAFT',
      'user_021',
      '2026-10-26',
    ],
    [
      'tenant_001',
      'EMAIL_DRIP',
      'EMAIL',
      'Rate-watch drip (conditional)',
      'ACTIVE',
      'user_012',
      '2026-09-15',
    ],
    [
      'tenant_003',
      'EMAIL_DRIP',
      'EMAIL',
      'First-time buyer education series',
      'COMPLETED',
      'user_031',
      '2026-08-01',
    ],
    ['tenant_004', 'RE_ENGAGEMENT', 'EMAIL', 'Past client check-in', 'PAUSED', 'user_040', '2026-10-05'],
    [
      'tenant_002',
      'SOCIAL',
      'SOCIAL',
      'Listing carousel - social media assets',
      'ACTIVE',
      'user_021',
      '2026-10-10',
    ],
  ]
  const campaigns = table(
    {
      path: '21-marketing/marketing-campaigns.json',
      module: 'Marketing',
      entity: 'MarketingCampaign',
      description:
        'Campaigns: SMS keyword, market update newsletters, open house invites, new listing alerts, drip (time + trigger based with conditional logic), re-engagement and social assets. Metrics are computed from campaign-recipients.json.',
      fk: { tenantId: 'Tenant^', createdByUserId: 'User^', propertyId: 'Property?' },
      enums: {
        campaignType: [
          'SMS_KEYWORD',
          'MARKET_UPDATE',
          'OPEN_HOUSE_INVITE',
          'NEW_LISTING',
          'EMAIL_DRIP',
          'RE_ENGAGEMENT',
          'SOCIAL',
        ],
        channel: ['SMS', 'EMAIL', 'SOCIAL'],
        status: ['DRAFT', 'SCHEDULED', 'ACTIVE', 'COMPLETED', 'PAUSED'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '8.1 Realtor Marketing Toolkit',
        '9.1 Marketing & Social Media Module',
        '9.2 Email Marketing & Newsletter Module',
        '3.1 SMS keyword campaigns',
      ],
    },
    camps.map(([tenantId, type, channel, name, status, by, start], i) => ({
      id: `campaign_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      campaignType: type,
      channel,
      name,
      status,
      createdByUserId: by,
      propertyId: { 3: 'property_002', 4: 'property_004' }[i] || null,
      area: type === 'MARKET_UPDATE' ? ['Aurora', 'Centennial'] : null,
      startAt: at(start, '15:00'),
      endAt: status === 'COMPLETED' ? at(addDays(start, 21), '15:00') : null,
      aiEnhancements:
        channel === 'EMAIL'
          ? { subjectSuggestions: true, sendTimeOptimization: i % 2 === 0, draftingAssist: true }
          : null,
      digitalAssets:
        type === 'SOCIAL'
          ? [
              'https://cdn.example.com/mock/social/carousel-1.png',
              'https://cdn.example.com/mock/social/carousel-2.png',
            ]
          : [],
      metrics: null,
      createdAt:
        at(addDays(start, -3), '15:00') > SNAPSHOT
          ? at('2026-10-15', '15:00')
          : at(addDays(start, -3), '15:00'),
    })),
  )
  // link leads to keyword campaigns, open houses to invite campaign
  leads.find((l) => l.id === 'lead_030').campaignId = 'campaign_001'
  leads.find((l) => l.id === 'lead_013').campaignId = 'campaign_002'
  all('OpenHouseEvent').find((o) => o.id === 'open_house_004').marketingCampaignId = 'campaign_004'

  table(
    {
      path: '21-marketing/sms-keywords.json',
      module: 'Marketing',
      entity: 'SmsKeyword',
      description:
        'Keyword-based lead capture (e.g., Text HOME to XXXX) linked to campaigns and the SMS keyword lead source.',
      fk: { tenantId: 'Tenant^', campaignId: 'MarketingCampaign?', leadSourceId: 'LeadSource' },
      enums: { status: ['ACTIVE', 'INACTIVE'] },
      sourceType: 'PDF',
      pdfRefs: [
        '3.3 Keyword-based lead capture (Text HOME to XXXX)',
        '3.2 SMS keyword permission-based follow-up',
      ],
    },
    [
      ['tenant_002', 'HOME', '55501', 'campaign_001', 'ACTIVE'],
      ['tenant_001', 'RATES', '55502', 'campaign_002', 'ACTIVE'],
      ['tenant_002', 'OPENHOUSE', '55501', 'campaign_004', 'ACTIVE'],
      ['tenant_005', 'LISTINGS', '55503', null, 'INACTIVE'],
    ].map(([tenantId, kw, code, cid, status], i) => ({
      id: `sms_keyword_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      keyword: kw,
      shortCode: code,
      campaignId: cid,
      leadSourceId: 'source_sms_keyword',
      autoReplyTemplate:
        'Thanks! Reply YES to receive updates. Msg & data rates may apply. Reply STOP to opt out.',
      status,
      leadsCapturedCount: leads.filter((l) => l.campaignId === cid).length,
    })),
  )
  const tpl = all('CommunicationTemplate')
  table(
    {
      path: '21-marketing/campaign-steps.json',
      module: 'Marketing',
      entity: 'CampaignStep',
      description: 'Drip campaign steps (time-based and trigger-based) with if/then conditional logic.',
      fk: { campaignId: 'MarketingCampaign^', tenantId: 'Tenant', templateId: 'CommunicationTemplate?' },
      enums: { triggerType: ['TIME_DELAY', 'EVENT'] },
      sourceType: 'PDF',
      pdfRefs: ['9.2 Drip campaigns (time-based + trigger-based); Conditional logic (if/then)'],
    },
    [
      ['campaign_006', 1, 'TIME_DELAY', 0, null, 'comm_template_005'],
      [
        'campaign_006',
        2,
        'EVENT',
        72,
        { if: 'OPENED_PREVIOUS', then: 'SEND', else: 'RESEND_NEW_SUBJECT' },
        'comm_template_005',
      ],
      [
        'campaign_006',
        3,
        'EVENT',
        168,
        { if: 'CLICKED_ANY', then: 'CREATE_TASK_CALL', else: 'CONTINUE' },
        null,
      ],
      ['campaign_006', 4, 'TIME_DELAY', 336, null, 'comm_template_011'],
      ['campaign_007', 1, 'TIME_DELAY', 0, null, 'comm_template_018'],
      ['campaign_007', 2, 'TIME_DELAY', 168, null, 'comm_template_018'],
      [
        'campaign_007',
        3,
        'EVENT',
        336,
        { if: 'REPLIED', then: 'STOP', else: 'CONTINUE' },
        'comm_template_018',
      ],
      ['campaign_008', 1, 'TIME_DELAY', 0, null, 'comm_template_019'],
      ['campaign_008', 2, 'EVENT', 96, { if: 'NOT_OPENED', then: 'SMS_NUDGE', else: 'STOP' }, null],
    ].map(([cid, order, trig, delay, cond, t], i) => ({
      id: `campaign_step_${String(i + 1).padStart(3, '0')}`,
      campaignId: cid,
      tenantId: campaigns.find((c) => c.id === cid).tenantId,
      stepOrder: order,
      triggerType: trig,
      delayHours: delay,
      condition: cond,
      templateId: t && tpl.find((x) => x.id === t) ? t : null,
    })),
  )

  // recipients
  const rec = []
  const pickContacts = (tenantId, filter = () => true) =>
    contacts.filter((c) => c.tenantId === tenantId && !c.mergedIntoContactId && filter(c))
  const STATUSES = [
    'DELIVERED',
    'OPENED',
    'CLICKED',
    'OPENED',
    'REPLIED',
    'DELIVERED',
    'OPENED',
    'BOUNCED',
    'UNSUBSCRIBED',
    'CLICKED',
  ]
  const add = (cid, contact, i, forcePending = false) => {
    const camp = campaigns.find((c) => c.id === cid)
    const ch = camp.channel
    const consent = effectiveConsent(
      contact.id,
      ch === 'SMS' ? 'SMS' : 'EMAIL',
      camp.startAt < SNAPSHOT ? camp.startAt : SNAPSHOT,
    )
    let status = forcePending ? 'PENDING' : STATUSES[(i + cid.length) % STATUSES.length]
    if (!consent || (ch === 'EMAIL' && !contact.email)) status = 'SUPPRESSED'
    else if (contact.emailBounced) status = 'BOUNCED'
    rec.push({
      campaignId: cid,
      tenantId: camp.tenantId,
      contactId: contact.id,
      emailUsed:
        ch === 'EMAIL' ? (contact.secondaryEmail && i % 2 ? contact.secondaryEmail : contact.email) : null,
      phoneUsed: ch === 'SMS' ? contact.phone : null,
      status,
      suppressionReason: status === 'SUPPRESSED' ? (!consent ? 'NO_VALID_CONSENT' : 'NO_EMAIL') : null,
      consentRecordId: consent ? consent.id : null,
      engagementScore: {
        REPLIED: 90,
        CLICKED: 70,
        OPENED: 45,
        DELIVERED: 15,
        PENDING: 0,
        BOUNCED: 0,
        UNSUBSCRIBED: 0,
        SUPPRESSED: 0,
      }[status],
      sentAt: ['PENDING', 'SUPPRESSED'].includes(status) ? null : addMinutes(camp.startAt, i * 3),
    })
  }
  ;['Raymond'].forEach(() =>
    add(
      'campaign_001',
      contacts.find((c) => c.firstName === 'Raymond' && c.lastName === 'Cho'),
      4,
    ),
  )
  add(
    'campaign_002',
    contacts.find((c) => c.firstName === 'Diane'),
    4,
  )
  pickContacts('tenant_002').forEach((c, i) => add('campaign_003', c, i))
  pickContacts('tenant_002', (c) => c.contactRoles.includes('BUYER')).forEach((c, i) =>
    add('campaign_004', c, i, true),
  )
  leads
    .filter(
      (l) =>
        l.tenantId === 'tenant_001' && ['REFINANCE', 'RATE_SHOP'].includes(l.intent) && l.status !== 'MERGED',
    )
    .forEach((l, i) =>
      add(
        'campaign_006',
        contacts.find((c) => c.id === l.contactId),
        i,
      ),
    )
  pickContacts('tenant_003').forEach((c, i) => add('campaign_007', c, i))
  pickContacts('tenant_004').forEach((c, i) => add('campaign_008', c, i))
  const uniq = new Map()
  for (const r of rec) uniq.set(`${r.campaignId}|${r.contactId}`, r)
  const recRows = table(
    {
      path: '21-marketing/campaign-recipients.json',
      module: 'Marketing',
      entity: 'CampaignRecipient',
      description:
        'Campaign recipients with furthest engagement status, consent used, suppression reason and engagement score (supports multiple emails per contact).',
      fk: {
        campaignId: 'MarketingCampaign^',
        tenantId: 'Tenant',
        contactId: 'Contact^',
        consentRecordId: 'ConsentRecord?',
      },
      enums: {
        status: [
          'PENDING',
          'DELIVERED',
          'OPENED',
          'CLICKED',
          'REPLIED',
          'BOUNCED',
          'UNSUBSCRIBED',
          'SUPPRESSED',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: ['9.2 Email engagement scoring; Multiple emails per contact; Bounce & suppression management'],
    },
    [...uniq.values()].map((r, i) => ({ id: `campaign_recipient_${String(i + 1).padStart(3, '0')}`, ...r })),
  )
  const ladder = {
    DELIVERED: ['SENT', 'DELIVERED'],
    OPENED: ['SENT', 'DELIVERED', 'OPEN'],
    CLICKED: ['SENT', 'DELIVERED', 'OPEN', 'CLICK'],
    REPLIED: ['SENT', 'DELIVERED', 'OPEN', 'REPLY'],
    BOUNCED: ['SENT', 'BOUNCE'],
    UNSUBSCRIBED: ['SENT', 'DELIVERED', 'OPEN', 'UNSUBSCRIBE'],
  }
  const acts = []
  for (const r of recRows)
    (ladder[r.status] || []).forEach((ev, k) =>
      acts.push({
        recipientId: r.id,
        campaignId: r.campaignId,
        tenantId: r.tenantId,
        eventType: ev,
        url: ev === 'CLICK' ? 'https://www.example.com/mock/listing' : null,
        occurredAt: addMinutes(r.sentAt, k * 37),
      }),
    )
  table(
    {
      path: '21-marketing/campaign-activities.json',
      module: 'Marketing',
      entity: 'CampaignActivity',
      description:
        'Per-recipient campaign events (sent, delivered, open, click, reply, bounce, unsubscribe).',
      fk: { recipientId: 'CampaignRecipient^', campaignId: 'MarketingCampaign', tenantId: 'Tenant' },
      enums: { eventType: ['SENT', 'DELIVERED', 'OPEN', 'CLICK', 'REPLY', 'BOUNCE', 'UNSUBSCRIBE'] },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['9.2 Open / click / reply tracking; Reporting: open/click, campaign performance'],
    },
    acts
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
      .map((a, i) => ({ id: `campaign_activity_${String(i + 1).padStart(3, '0')}`, ...a })),
  )
  for (const c of campaigns) {
    const rs = recRows.filter((r) => r.campaignId === c.id)
    const n = (s) => rs.filter((r) => s.includes(r.status)).length
    c.metrics = {
      recipients: rs.length,
      sent: rs.filter((r) => r.sentAt).length,
      delivered: n(['DELIVERED', 'OPENED', 'CLICKED', 'REPLIED', 'UNSUBSCRIBED']),
      opened: n(['OPENED', 'CLICKED', 'REPLIED', 'UNSUBSCRIBED']),
      clicked: n(['CLICKED']),
      replied: n(['REPLIED']),
      bounced: n(['BOUNCED']),
      unsubscribed: n(['UNSUBSCRIBED']),
      suppressed: n(['SUPPRESSED']),
      leadsGenerated: leads.filter((l) => l.campaignId === c.id).length,
    }
  }
  const sup = recRows.filter((r) => ['BOUNCED', 'UNSUBSCRIBED'].includes(r.status))
  const supRows = sup.map((r) => [
    r.tenantId,
    r.emailUsed || contacts.find((c) => c.id === r.contactId).email,
    r.status === 'BOUNCED' ? 'HARD_BOUNCE' : 'UNSUBSCRIBE',
    r.contactId,
    r.sentAt,
  ])
  supRows.push([
    'tenant_002',
    'complaint.sender@example.test',
    'SPAM_COMPLAINT',
    null,
    at('2026-09-12', '15:00'),
  ])
  supRows.push(['tenant_001', 'old.address@example.test', 'MANUAL', null, at('2026-05-20', '15:00')])
  const g = contacts.find((c) => c.firstName === 'Greg' && c.lastName === 'Sanders')
  if (!supRows.find((s) => s[3] === g.id))
    supRows.push(['tenant_001', g.email, 'HARD_BOUNCE', g.id, at('2026-09-20', '17:12')])
  table(
    {
      path: '21-marketing/email-suppressions.json',
      module: 'Marketing',
      entity: 'EmailSuppression',
      description: 'Bounce & suppression list (hard bounces, unsubscribes, complaints, manual).',
      fk: { tenantId: 'Tenant^', contactId: 'Contact?' },
      enums: { reason: ['HARD_BOUNCE', 'UNSUBSCRIBE', 'SPAM_COMPLAINT', 'MANUAL'] },
      sourceType: 'PDF',
      pdfRefs: ['9.2 Bounce & suppression management'],
    },
    supRows.map(([tenantId, email, reason, contactId, when], i) => ({
      id: `email_suppression_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      email,
      reason,
      contactId,
      addedAt: when,
    })),
  )
}
