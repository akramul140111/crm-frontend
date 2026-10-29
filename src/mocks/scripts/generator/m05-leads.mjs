// Module 05 (lead management) + 10 (referral partner profiles, needed by leads)
import { table, all, at, addDays, phone, mail, daysBetween, SNAPSHOT, r2 } from '../lib/ctx.mjs'
import { LEADS, LOANS, BUYERS, SELLERS, PROPERTIES, TRANSACTIONS, LO_COMP_PERCENT } from './scenario.mjs'
import { pipelineFor, stageId, stageDefs } from './m15a-pipelines.mjs'
import { USERS } from './m04-iam.mjs'

export const TZ_BY_STATE = {
  CO: 'America/Denver',
  TX: 'America/Chicago',
  GA: 'America/New_York',
  OH: 'America/New_York',
  IL: 'America/Chicago',
  AZ: 'America/Phoenix',
  NH: 'America/New_York',
}
const TENANT_STATE = {
  tenant_001: 'CO',
  tenant_002: 'CO',
  tenant_003: 'OH',
  tenant_004: 'IL',
  tenant_005: 'TX',
  tenant_006: 'AZ',
  tenant_007: 'NH',
}

export const PARTNERS = [
  // id, tenant, first, last, company, type, assignedUserId, status, feeEnabled, feeType, feeValue, portal
  [
    'partner_001',
    'tenant_001',
    'Nadia',
    'Kerr',
    'Kerr Home Advisors (Mock)',
    'REALTOR_PARTNER',
    'user_013',
    'ACTIVE',
    false,
    null,
    null,
    'ACTIVE',
  ],
  [
    'partner_002',
    'tenant_001',
    'Owen',
    'Blake',
    'Blake Mortgage Brokerage (Mock)',
    'MORTGAGE_BROKER',
    'user_012',
    'ACTIVE',
    true,
    'PERCENTAGE',
    0.25,
    'ACTIVE',
  ],
  [
    'partner_003',
    'tenant_001',
    'Tessa',
    'Monroe',
    'Monroe Financial Planning (Mock)',
    'REFERRAL_PARTNER',
    'user_012',
    'ACTIVE',
    true,
    'FLAT',
    250,
    'ACTIVE',
  ],
  [
    'partner_004',
    'tenant_001',
    'Gary',
    'Huang',
    'Huang Insurance Agency (Mock)',
    'REFERRAL_PARTNER',
    'user_013',
    'SUSPENDED',
    false,
    null,
    null,
    'REVOKED',
  ],
  [
    'partner_005',
    'tenant_002',
    'Lena',
    'Fischer',
    'Fischer Relocation Services (Mock)',
    'REFERRAL_PARTNER',
    'user_022',
    'ACTIVE',
    true,
    'FLAT',
    500,
    'ACTIVE',
  ],
  [
    'partner_006',
    'tenant_002',
    'Victor',
    'Santos',
    'Santos Realty Group - Out of Area (Mock)',
    'REALTOR_PARTNER',
    'user_021',
    'ACTIVE',
    true,
    'PERCENTAGE',
    25,
    'ACTIVE',
  ],
  [
    'partner_007',
    'tenant_003',
    'Brenda',
    'Ashford',
    'Ashford & Co Realtors (Mock)',
    'REALTOR_PARTNER',
    'user_031',
    'ACTIVE',
    true,
    'FLAT',
    300,
    'ACTIVE',
  ],
  [
    'partner_008',
    'tenant_004',
    'Ian',
    'Doyle',
    'Doyle Property Management (Mock)',
    'REFERRAL_PARTNER',
    'user_042',
    'INACTIVE',
    false,
    null,
    null,
    'NOT_ACTIVATED',
  ],
]

const SOURCES = [
  ['source_website', 'Website Form', 'ORGANIC', ['MORTGAGE', 'REALTOR'], null],
  ['source_facebook_ads', 'Facebook Ads', 'PAID_ADS', ['MORTGAGE', 'REALTOR'], 'integration_facebook_ads'],
  ['source_google_ads', 'Google Ads', 'PAID_ADS', ['MORTGAGE', 'REALTOR'], 'integration_google_ads'],
  ['source_tiktok_ads', 'TikTok Ads', 'PAID_ADS', ['MORTGAGE', 'REALTOR'], 'integration_tiktok_ads'],
  ['source_linkedin', 'LinkedIn Lead Gen', 'PAID_ADS', ['MORTGAGE', 'REALTOR'], 'integration_linkedin'],
  ['source_sms_keyword', 'SMS Keyword Campaign', 'SMS', ['MORTGAGE', 'REALTOR'], null],
  ['source_zillow', 'Zillow', 'API_INTAKE', ['MORTGAGE', 'REALTOR'], 'integration_zillow'],
  ['source_lendingtree', 'LendingTree', 'API_INTAKE', ['MORTGAGE'], 'integration_lendingtree'],
  ['source_realtor_com', 'Realtor.com', 'API_INTAKE', ['MORTGAGE', 'REALTOR'], 'integration_realtor_com'],
  ['source_homes_com', 'Homes.com', 'API_INTAKE', ['MORTGAGE', 'REALTOR'], 'integration_homes_com'],
  ['source_bankrate', 'Bankrate', 'API_INTAKE', ['MORTGAGE'], 'integration_bankrate'],
  ['source_credit_karma', 'Credit Karma', 'API_INTAKE', ['MORTGAGE'], 'integration_credit_karma'],
  ['source_nerdwallet', 'NerdWallet', 'API_INTAKE', ['MORTGAGE'], 'integration_nerdwallet'],
  ['source_redfin', 'Redfin', 'API_INTAKE', ['REALTOR'], 'integration_redfin'],
  [
    'source_idx_website',
    'IDX / MLS Property Search',
    'WIDGET',
    ['REALTOR', 'MORTGAGE'],
    'integration_idx_mls',
  ],
  ['source_sierra', 'Sierra Interactive', 'API_INTAKE', ['REALTOR'], 'integration_sierra'],
  ['source_real_geeks', 'Real Geeks', 'API_INTAKE', ['REALTOR'], 'integration_real_geeks'],
  [
    'source_los_import',
    'LOS Import (Encompass, Calyx, LendingPad, Byte, Blend, Lending Box, ARIVE, Blue Sage)',
    'IMPORT',
    ['MORTGAGE'],
    'integration_encompass',
  ],
  ['source_property_inquiry_widget', 'Property Inquiry Widget', 'WIDGET', ['MORTGAGE', 'REALTOR'], null],
  ['source_schedule_showing_widget', 'Schedule Showing Widget', 'WIDGET', ['REALTOR'], null],
  ['source_broker_referral', 'Broker Referral (Partner Portal)', 'REFERRAL', ['MORTGAGE'], null],
  ['source_referral_partner', 'Referral Partner (Partner Portal)', 'REFERRAL', ['MORTGAGE', 'REALTOR'], null],
  ['source_agent_referral', 'Agent-to-Agent Referral', 'REFERRAL', ['REALTOR'], null],
  ['source_client_referral', 'Client-Initiated Referral', 'REFERRAL', ['MORTGAGE', 'REALTOR'], null],
  ['source_open_house', 'Open House Sign-In (Tablet Mode)', 'EVENT', ['REALTOR'], null],
  ['source_past_client', 'Past Client / Retention Playbook', 'RETENTION', ['MORTGAGE', 'REALTOR'], null],
  ['source_csv_import', 'Bulk CSV Import', 'IMPORT', ['MORTGAGE', 'REALTOR'], null],
  [
    'source_api_aggregator',
    'API Lead Intake (External Aggregator)',
    'API_INTAKE',
    ['MORTGAGE', 'REALTOR'],
    'integration_lead_aggregator_api',
  ],
]

export const contactByLead = new Map()
export const coContactsByLead = new Map()

export function run() {
  const users = all('User')
  const teamOf = (uid) => users.find((u) => u.id === uid).primaryTeamId

  table(
    {
      path: '10-broker-referral-partners/referral-partners.json',
      module: 'Broker & Referral Partners',
      entity: 'ReferralPartner',
      description:
        'External single-person broker / referral partner accounts, each with a fixed assigned Loan Officer or Realtor that receives all of their inbound leads.',
      fk: { tenantId: 'Tenant^', assignedUserId: 'User^', createdByUserId: 'User' },
      enums: {
        partnerType: ['MORTGAGE_BROKER', 'REFERRAL_PARTNER', 'REALTOR_PARTNER'],
        status: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
        referralFeeType: ['FLAT', 'PERCENTAGE', null],
        portalAccessStatus: ['ACTIVE', 'REVOKED', 'NOT_ACTIVATED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['1.4 Partner Account Management'],
    },
    PARTNERS.map(
      (
        [
          id,
          tenantId,
          first,
          last,
          company,
          partnerType,
          assignedUserId,
          status,
          feeEnabled,
          feeType,
          feeValue,
          portal,
        ],
        i,
      ) => ({
        id,
        tenantId,
        firstName: first,
        lastName: last,
        fullName: `${first} ${last}`,
        companyName: company,
        email: mail(first, last, 'partners.example.com'),
        phone: phone(),
        licenseNumber: `MOCK-LIC-${4100 + i}`,
        partnerType,
        status,
        assignedUserId,
        referralFeeEnabled: feeEnabled,
        referralFeeType: feeType,
        referralFeeValue: feeValue,
        referralFeeBasis:
          feeType === 'PERCENTAGE'
            ? partnerType === 'REALTOR_PARTNER' && tenantId === 'tenant_002'
              ? 'PERCENT_OF_GROSS_COMMISSION'
              : 'PERCENT_OF_LOAN_AMOUNT'
            : feeType === 'FLAT'
              ? 'PER_CLOSING'
              : null,
        portalAccessStatus: portal,
        internalNotes:
          i === 3
            ? 'Suspended pending review of duplicate submissions (mock).'
            : 'Prefers SMS updates on stage changes.',
        lastLoginAt: portal === 'ACTIVE' ? at(addDays('2026-10-20', -(i * 2 + 1)), '17:30') : null,
        createdByUserId: [
          'user_010',
          'user_010',
          'user_010',
          'user_010',
          'user_020',
          'user_020',
          'user_030',
          'user_040',
        ][i],
        createdAt: at(addDays('2026-01-15', i * 14), '14:00'),
      }),
    ),
  )

  table(
    {
      path: '05-lead-management/lead-sources.json',
      module: 'Lead Management',
      entity: 'LeadSource',
      description:
        'Lead source catalog: shared intake mechanisms (ads, SMS keyword, API), Mortgage built-in sources and Realtor built-in sources.',
      fk: { integrationId: 'Integration?' },
      enums: {
        category: [
          'ORGANIC',
          'PAID_ADS',
          'SMS',
          'API_INTAKE',
          'WIDGET',
          'REFERRAL',
          'EVENT',
          'RETENTION',
          'IMPORT',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '3.1 Shared Lead Intake',
        '3.2 Mortgage CRM Built-In Lead Sources',
        '3.3 Realtor CRM Built-In Lead Sources',
        '2.1 Accurate lead source tracking',
      ],
    },
    SOURCES.map(([id, name, category, verticals, integrationId]) => ({
      id,
      name,
      category,
      verticals,
      integrationId,
      isSystem: true,
      isActive: id !== 'source_tiktok_ads',
    })),
  )

  // ---------- contacts ----------
  const contacts = []
  let cn = 0
  const loanOf = (lead) => LOANS.find((l) => l.lead === lead.id)
  const addContact = (tenantId, first, last, opts = {}) => {
    cn++
    const st = opts.state || TENANT_STATE[tenantId]
    const c = {
      id: `contact_${String(cn).padStart(3, '0')}`,
      tenantId,
      firstName: first,
      lastName: last,
      fullName: `${first} ${last}`,
      email: opts.noEmail ? null : mail(first, last, opts.domain || 'example.com'),
      secondaryEmail: opts.secondaryEmail || null,
      phone: opts.phone || phone(),
      phoneValid: !opts.badPhone,
      emailBounced: !!opts.bounced,
      preferredChannel: ['SMS', 'EMAIL', 'CALL'][cn % 3],
      timezone: TZ_BY_STATE[st],
      city: opts.city || null,
      state: st,
      dncStatus: 'NONE',
      contactRoles: opts.roles || [],
      mergedIntoContactId: opts.mergedInto || null,
      createdAt: at(opts.created, '13:00'),
    }
    contacts.push(c)
    return c
  }
  for (const L of LEADS) {
    if (L.reuse) {
      contactByLead.set(L.id, contactByLead.get(L.reuse))
      coContactsByLead.set(L.id, L.coReuse ? coContactsByLead.get(L.reuse) : [])
      continue
    }
    const loan = loanOf(L)
    const st = loan?.addr ? loan.addr[2] : TENANT_STATE[L.t]
    const samePhone = L.samePhoneAs
      ? contacts.find((c) => c.id === contactByLead.get(L.samePhoneAs)).phone
      : null
    const c = addContact(L.t, L.p[0], L.p[1], {
      created: L.created,
      state: st,
      noEmail: L.noEmail,
      badPhone: L.badPhone,
      bounced: L.bounced,
      phone: samePhone,
      domain: L.samePhoneAs ? 'example.test' : 'example.com',
      mergedInto: L.mergedInto ? contactByLead.get(L.mergedInto) : null,
      roles: [L.type],
      secondaryEmail: L.id === 'lead_025' ? 'elena.p.work@example.test' : null,
    })
    if (L.badPhone) c.phone = '+1-000-555-0100'
    contactByLead.set(L.id, c.id)
    coContactsByLead.set(
      L.id,
      (L.co || []).map(([f, l, rel]) => {
        const role = L.type === 'BORROWER' ? 'CO_BORROWER' : L.type === 'SELLER' ? 'CO_SELLER' : 'CO_BUYER'
        const cc = addContact(L.t, f, l, { created: L.created, state: st, roles: [role] })
        cc.relationshipToPrimary = rel
        return cc.id
      }),
    )
  }
  // hybrid tenant: Mitchell & Hendricks are both buyers and borrowers
  for (const L of LEADS.filter((x) => x.reuse)) {
    const c = contacts.find((x) => x.id === contactByLead.get(L.id))
    if (!c.contactRoles.includes(L.type)) c.contactRoles.push(L.type)
    for (const cid of coContactsByLead.get(L.id)) {
      const cc = contacts.find((x) => x.id === cid)
      if (!cc.contactRoles.includes('CO_BORROWER')) cc.contactRoles.push('CO_BORROWER')
    }
  }
  // edge cases on contacts
  const byName = (f, l) => contacts.find((c) => c.firstName === f && c.lastName === l)
  byName('Frank', 'Morrison').dncStatus = 'FEDERAL_DNC'
  byName('Greg', 'Sanders').dncStatus = 'INTERNAL_DNC'
  for (const c of contacts) if (!c.relationshipToPrimary) c.relationshipToPrimary = null
  // extra standalone contacts (open-house sign-ins without a lead, vendor-shared contacts)
  addContact('tenant_005', 'Marcus', 'Lee', { created: '2026-10-11', roles: ['OPEN_HOUSE_VISITOR'] })
  addContact('tenant_004', 'Rosa', 'Whitman', { created: '2026-10-18', roles: ['OPEN_HOUSE_VISITOR'] })
  for (const c of contacts) if (c.relationshipToPrimary === undefined) c.relationshipToPrimary = null
  table(
    {
      path: '05-lead-management/contacts.json',
      module: 'Lead Management',
      entity: 'Contact',
      description:
        'Customer master records (people). A contact can own multiple projects/leads (e.g., purchase now, refinance later; buyer and borrower in a hybrid tenant).',
      fk: { tenantId: 'Tenant^', mergedIntoContactId: 'Contact?' },
      enums: {
        preferredChannel: ['SMS', 'EMAIL', 'CALL'],
        dncStatus: ['NONE', 'INTERNAL_DNC', 'FEDERAL_DNC', 'STATE_DNC'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '2.1 Customer can have multiple project under their name',
        '2.1 Duplicate lead detection + merge',
        '8.4 DNC',
      ],
    },
    contacts,
  )

  // ---------- leads ----------
  const txByLead = (lid) => TRANSACTIONS.find((t) => t[13] === lid)
  const leads = LEADS.map((L) => {
    const pid = pipelineFor(L.t, L.pt)
    const sid = stageId(pid, L.stage)
    const loan = L.loan ? LOANS.find((x) => x.id === L.loan) : null
    const buyer = L.buyer ? BUYERS.find((b) => b[0] === L.buyer) : null
    const seller = L.seller ? SELLERS.find((s) => s[0] === L.seller) : null
    const tx = txByLead(L.id)
    let value = L.value ?? null
    let revenue = null
    if (loan) {
      value = loan.amount
      revenue = r2((loan.amount * LO_COMP_PERCENT) / 100)
    } else if (tx) {
      value = tx[8]
      revenue = r2((tx[8] * tx[12]) / 100)
    } else if (seller) {
      const p = PROPERTIES.find((x) => x[0] === seller[3])
      value = p[13]
      revenue = r2((value * 2.75) / 100)
    } else if (buyer) {
      value = buyer[4]
      revenue = r2((value * 2.5) / 100)
    } else if (L.type === 'RENTER') {
      revenue = value
    } else if (L.type === 'BORROWER') revenue = r2((value * LO_COMP_PERCENT) / 100)
    else revenue = r2((value * 2.5) / 100)
    // stage entered
    const order = stageDefs(pid).findIndex((s) => s[0] === L.stage)
    const span = daysBetween(at(L.created), SNAPSHOT)
    let entered =
      order === 0
        ? at(L.created, '13:00')
        : at(addDays(L.created, Math.max(1, Math.round(span * 0.75))), '15:00')
    if (loan?.closedAt) entered = at(addDays(loan.closedAt, 1), '09:00')
    if (tx && L.stage === 'Under Contract') entered = at(tx[9], '18:00')
    if (tx && L.stage === 'Past Client Nurture') entered = at(addDays(tx[10], 1), '09:00')
    if (L.id === 'lead_010') entered = at('2026-07-22', '15:00')
    if (L.id === 'lead_025') entered = at('2026-09-18', '20:00')
    const outcome =
      L.outcome ||
      (L.status === 'MERGED' ? 'MERGED' : loan?.closedAt || tx?.[11] === 'CLOSED' ? 'WON' : 'OPEN')
    return {
      id: L.id,
      tenantId: L.t,
      contactId: contactByLead.get(L.id),
      coContactIds: coContactsByLead.get(L.id),
      leadType: L.type,
      vertical: ['BORROWER'].includes(L.type) ? 'MORTGAGE' : 'REALTOR',
      intent: L.intent,
      temperature: L.temp,
      status: L.status,
      outcome,
      sourceId: L.src,
      referralPartnerId: L.partner || null,
      campaignId: null,
      primaryAgentUserId: L.agent,
      teamId: teamOf(L.agent),
      pipelineId: pid,
      stageId: sid,
      stageEnteredAt: entered,
      daysInStage: daysBetween(entered, SNAPSHOT),
      priorityScore: null,
      estimatedValue: value,
      estimatedRevenue: revenue,
      currency: 'USD',
      convertedLoanId: L.loan || null,
      convertedBuyerId: L.buyer || null,
      convertedSellerId: L.seller || null,
      mergedIntoLeadId: L.mergedInto || null,
      lastContactedAt: null,
      nextFollowUpAt: null,
      firstResponseMinutes: null,
      isStuck: false,
      createdAt: at(L.created, '13:00'),
      updatedAt: null,
    }
  })
  // stuck detection = daysInStage > stage.stuckAfterDays for open leads
  const stages = all('PipelineStage')
  for (const l of leads) {
    const st = stages.find((s) => s.id === l.stageId)
    l.isStuck =
      l.outcome === 'OPEN' &&
      !!st.stuckAfterDays &&
      l.daysInStage > st.stuckAfterDays &&
      !['DEAD', 'NURTURE'].includes(l.status)
    l.convertedAt =
      l.convertedLoanId || l.convertedBuyerId || l.convertedSellerId
        ? at(addDays(l.createdAt.slice(0, 10), 4), '16:00')
        : null
  }
  table(
    {
      path: '05-lead-management/leads.json',
      module: 'Lead Management',
      entity: 'Lead',
      description:
        'Leads / projects (the deal record that moves through a pipeline). Converted leads link to the mortgage loan, buyer or seller record they produced.',
      fk: {
        tenantId: 'Tenant^',
        contactId: 'Contact^',
        coContactIds: '[Contact]',
        sourceId: 'LeadSource^',
        referralPartnerId: 'ReferralPartner?^',
        campaignId: 'MarketingCampaign?',
        primaryAgentUserId: 'User^',
        teamId: 'Team^',
        pipelineId: 'Pipeline^',
        stageId: 'PipelineStage^',
        convertedLoanId: 'MortgageLoan?',
        convertedBuyerId: 'Buyer?',
        convertedSellerId: 'Seller?',
        mergedIntoLeadId: 'Lead?^',
      },
      enums: {
        leadType: ['BORROWER', 'BUYER', 'SELLER', 'RENTER'],
        vertical: ['MORTGAGE', 'REALTOR'],
        intent: ['PURCHASE', 'REFINANCE', 'RATE_SHOP', 'COLD', 'SELL', 'RENT', 'UNKNOWN'],
        temperature: ['HOT', 'WARM', 'COLD', 'DEAD'],
        status: [
          'NEW',
          'CONTACTED',
          'APPOINTMENT_SET',
          'QUALIFIED',
          'NURTURE',
          'CONVERTED',
          'DEAD',
          'MERGED',
        ],
        outcome: ['OPEN', 'WON', 'LOST', 'MERGED'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '2.1 Lead Management',
        '2.1 Intent detection',
        '2.1 Stage aging + stuck worklist',
        '1.4 Lead Flow',
      ],
    },
    leads,
  )

  const collabs = []
  for (const L of LEADS) {
    collabs.push({ leadId: L.id, userId: L.agent, role: 'PRIMARY', tenantId: L.t, addedByUserId: L.agent })
    for (const u of L.collab || [])
      collabs.push({ leadId: L.id, userId: u, role: 'COLLABORATOR', tenantId: L.t, addedByUserId: L.agent })
  }
  table(
    {
      path: '05-lead-management/lead-collaborators.json',
      module: 'Lead Management',
      entity: 'LeadCollaborator',
      description:
        'A lead has exactly one primary agent and can have multiple collaborators (lead-user many-to-many).',
      fk: { leadId: 'Lead^', userId: 'User^', tenantId: 'Tenant', addedByUserId: 'User' },
      enums: { role: ['PRIMARY', 'COLLABORATOR'] },
      sourceType: 'PDF',
      pdfRefs: ['2.1 Lead assign to one primary agent, and can have multiple collaborator'],
    },
    collabs.map((c, i) => ({
      id: `lead_collab_${String(i + 1).padStart(3, '0')}`,
      ...c,
      addedAt: leads.find((l) => l.id === c.leadId).createdAt,
    })),
  )

  // ---------- tags ----------
  const sysTags = [
    ['Buyer', 'LEAD_TYPE'],
    ['Co-Buyer', 'LEAD_TYPE'],
    ['Seller', 'LEAD_TYPE'],
    ['Co-Seller', 'LEAD_TYPE'],
    ['Mortgage Broker (LO)', 'LEAD_TYPE'],
    ['Hot', 'TEMPERATURE'],
    ['Warm', 'TEMPERATURE'],
    ['Cold', 'TEMPERATURE'],
    ['Dead', 'TEMPERATURE'],
    ['Borrower', 'LEAD_TYPE'],
    ['Renter', 'LEAD_TYPE'],
  ]
  const custom = [
    ['tenant_001', 'First-Time Buyer'],
    ['tenant_001', 'Self-Employed'],
    ['tenant_001', 'Rate Watch'],
    ['tenant_002', 'Relocation'],
    ['tenant_002', 'Investor'],
    ['tenant_003', 'VA Eligible'],
    ['tenant_004', 'Buy + Finance Bundle'],
  ]
  const tags = [
    ...sysTags.map(([name, cat], i) => ({
      id: `tag_${String(i + 1).padStart(3, '0')}`,
      tenantId: null,
      name,
      category: cat,
      isSystem: true,
      color: [
        '#2563EB',
        '#60A5FA',
        '#16A34A',
        '#4ADE80',
        '#7C3AED',
        '#DC2626',
        '#F59E0B',
        '#0EA5E9',
        '#6B7280',
        '#9333EA',
        '#0D9488',
      ][i],
    })),
    ...custom.map(([tenantId, name], i) => ({
      id: `tag_${String(sysTags.length + i + 1).padStart(3, '0')}`,
      tenantId,
      name,
      category: 'CUSTOM',
      isSystem: false,
      color: '#64748B',
    })),
  ]
  table(
    {
      path: '05-lead-management/lead-tags.json',
      module: 'Lead Management',
      entity: 'LeadTag',
      description:
        'Tag catalog: system tags from the PDF (Buyer/Co-Buyer/Seller/Co-Seller/Mortgage Broker (LO), Hot/Warm/Cold/Dead) plus tenant custom tags.',
      fk: { tenantId: 'Tenant?' },
      enums: { category: ['LEAD_TYPE', 'TEMPERATURE', 'CUSTOM'] },
      sourceType: 'PDF',
      pdfRefs: ['2.1 Lead tagging & segmentation'],
    },
    tags,
  )
  const tagId = (name, tenantId = null) =>
    tags.find((t) => t.name === name && (t.tenantId === tenantId || t.tenantId === null)).id
  const ta = []
  const typeTag = { BORROWER: 'Borrower', BUYER: 'Buyer', SELLER: 'Seller', RENTER: 'Renter' }
  for (const l of leads) {
    ta.push([l.id, tagId(typeTag[l.leadType]), l.tenantId])
    ta.push([l.id, tagId(l.temperature[0] + l.temperature.slice(1).toLowerCase()), l.tenantId])
    if (l.coContactIds.length)
      ta.push([l.id, tagId(l.leadType === 'SELLER' ? 'Co-Seller' : 'Co-Buyer'), l.tenantId])
    if (l.referralPartnerId && l.sourceId === 'source_broker_referral')
      ta.push([l.id, tagId('Mortgage Broker (LO)'), l.tenantId])
  }
  ;[
    ['lead_001', 'First-Time Buyer'],
    ['lead_007', 'Self-Employed'],
    ['lead_009', 'Rate Watch'],
    ['lead_015', 'Rate Watch'],
    ['lead_026', 'Relocation'],
    ['lead_031', 'Relocation'],
    ['lead_027', 'Investor'],
    ['lead_019', 'VA Eligible'],
    ['lead_021', 'Buy + Finance Bundle'],
    ['lead_042', 'Buy + Finance Bundle'],
  ].forEach(([lid, name]) => {
    const l = leads.find((x) => x.id === lid)
    ta.push([lid, tagId(name, l.tenantId), l.tenantId])
  })
  table(
    {
      path: '05-lead-management/lead-tag-assignments.json',
      module: 'Lead Management',
      entity: 'LeadTagAssignment',
      description: 'Lead-to-tag assignments (many-to-many). Supports bulk tagging and segmentation filters.',
      fk: { leadId: 'Lead^', tagId: 'LeadTag^', tenantId: 'Tenant' },
      sourceType: 'PDF',
      pdfRefs: ['2.1 Bulk actions: bulk tag'],
    },
    ta.map(([leadId, tid, tenantId], i) => ({
      id: `lead_tag_assign_${String(i + 1).padStart(3, '0')}`,
      leadId,
      tagId: tid,
      tenantId,
      appliedBy: i % 5 === 0 ? 'BULK_ACTION' : 'USER',
      appliedAt: leads.find((l) => l.id === leadId).createdAt,
    })),
  )

  // ---------- routing ----------
  const rules = [
    [
      'tenant_001',
      'Mortgage round robin - Lending Team East',
      'ROUND_ROBIN',
      'team_002',
      ['user_012', 'user_013'],
      1,
      'user_010',
    ],
    [
      'tenant_001',
      'Speed-to-lead: API leads call within 5 min',
      'SPEED_TO_LEAD',
      'team_002',
      ['user_012', 'user_013'],
      0,
      'user_010',
    ],
    [
      'tenant_001',
      'Overflow to Branch Manager when LO at capacity',
      'OVERFLOW',
      'team_002',
      ['user_011'],
      9,
      'user_010',
    ],
    ['tenant_001', 'Partner leads to fixed LO', 'PARTNER_FIXED', null, [], 0, 'user_010'],
    [
      'tenant_002',
      'Buyer leads performance-based',
      'PERFORMANCE_BASED',
      'team_004',
      ['user_022', 'user_021'],
      1,
      'user_020',
    ],
    ['tenant_002', 'Seller leads to listing team', 'ROUND_ROBIN', 'team_005', ['user_021'], 2, 'user_020'],
    ['tenant_002', 'Partner leads to fixed agent', 'PARTNER_FIXED', null, [], 0, 'user_020'],
    [
      'tenant_003',
      'Retail lending performance routing',
      'PERFORMANCE_BASED',
      'team_006',
      ['user_031'],
      1,
      'user_030',
    ],
    [
      'tenant_004',
      'Hybrid: buyer lead to realtor + LO collaborator',
      'ROUND_ROBIN',
      null,
      ['user_042', 'user_041'],
      1,
      'user_040',
    ],
  ]
  const routing = table(
    {
      path: '05-lead-management/lead-routing-rules.json',
      module: 'Lead Management',
      entity: 'LeadRoutingRule',
      description:
        'Lead routing logic: round robin, performance-based, speed-to-lead, overflow and fixed partner assignment.',
      fk: { tenantId: 'Tenant^', teamId: 'Team?', memberUserIds: '[User]', createdByUserId: 'User' },
      enums: { method: ['ROUND_ROBIN', 'PERFORMANCE_BASED', 'SPEED_TO_LEAD', 'OVERFLOW', 'PARTNER_FIXED'] },
      sourceType: 'PDF',
      pdfRefs: [
        '2.1 Lead Routing Logic',
        '1.2 Tier C Round-Robin and performance-based routing',
        '1.4 fixed assignment',
      ],
    },
    rules.map(([tenantId, name, method, teamId, members, priority, by], i) => ({
      id: `routing_rule_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      name,
      method,
      teamId,
      memberUserIds: members,
      priority,
      conditions:
        method === 'SPEED_TO_LEAD'
          ? { sourceCategories: ['API_INTAKE', 'PAID_ADS'], callWithinMinutes: 5 }
          : method === 'OVERFLOW'
            ? { maxOpenLeadsPerUser: 40 }
            : method === 'PARTNER_FIXED'
              ? { referralPartnerPresent: true }
              : {},
      isActive: true,
      createdByUserId: by,
      createdAt: at(addDays('2026-01-20', i * 9), '15:00'),
    })),
  )

  const assigns = []
  for (const L of LEADS) {
    const rule = L.partner
      ? routing.find((r) => r.tenantId === L.t && r.method === 'PARTNER_FIXED')
      : [
            'source_lendingtree',
            'source_bankrate',
            'source_zillow',
            'source_nerdwallet',
            'source_facebook_ads',
            'source_google_ads',
          ].includes(L.src)
        ? routing.find((r) => r.tenantId === L.t && r.method === 'SPEED_TO_LEAD') ||
          routing.find((r) => r.tenantId === L.t)
        : routing.find(
            (r) => r.tenantId === L.t && (L.type === 'SELLER' ? r.name.includes('Seller') : true),
          ) || null
    const first = L.prevAgent || L.agent
    assigns.push({
      leadId: L.id,
      tenantId: L.t,
      fromUserId: null,
      toUserId: first,
      method: rule ? rule.method : 'MANUAL',
      routingRuleId: rule ? rule.id : null,
      assignedByUserId: rule ? null : USERS.find((u) => u[1] === L.t && u[3] === 'role_team_admin')[0],
      assignedAt: at(L.created, '13:02'),
      reason: 'Initial assignment',
    })
    if (L.prevAgent)
      assigns.push({
        leadId: L.id,
        tenantId: L.t,
        fromUserId: L.prevAgent,
        toUserId: L.agent,
        method: 'MANUAL',
        routingRuleId: null,
        assignedByUserId: 'user_020',
        assignedAt: at('2026-07-31', '22:30'),
        reason: 'Previous agent deactivated - reassigned by Team Admin',
      })
  }
  assigns.push({
    leadId: 'lead_009',
    tenantId: 'tenant_001',
    fromUserId: 'user_013',
    toUserId: 'user_012',
    method: 'OVERFLOW',
    routingRuleId: 'routing_rule_003',
    assignedByUserId: null,
    assignedAt: at('2026-10-10', '13:20'),
    reason: 'Speed-to-lead SLA missed; overflow re-route',
  })
  // fix lead_009 initial so history is consistent: initially to user_013 then overflow to user_012
  assigns.find((a) => a.leadId === 'lead_009' && !a.fromUserId).toUserId = 'user_013'
  table(
    {
      path: '05-lead-management/lead-assignments.json',
      module: 'Lead Management',
      entity: 'LeadAssignment',
      description:
        'Lead assignment history (initial routing and reassignments, including bulk/overflow/partner-fixed routing).',
      fk: {
        leadId: 'Lead^',
        tenantId: 'Tenant',
        fromUserId: 'User?',
        toUserId: 'User^',
        routingRuleId: 'LeadRoutingRule?',
        assignedByUserId: 'User?',
      },
      enums: {
        method: [
          'ROUND_ROBIN',
          'PERFORMANCE_BASED',
          'SPEED_TO_LEAD',
          'OVERFLOW',
          'PARTNER_FIXED',
          'MANUAL',
          'BULK_ASSIGN',
        ],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['2.1 Lead Routing Logic', '2.1 Bulk actions: bulk assign'],
    },
    assigns
      .sort((a, b) => (a.assignedAt < b.assignedAt ? -1 : 1))
      .map((a, i) => ({ id: `lead_assignment_${String(i + 1).padStart(3, '0')}`, ...a })),
  )

  // ---------- rule-based engagement scores ----------
  const tempScore = { HOT: 85, WARM: 60, COLD: 30, DEAD: 5 }
  table(
    {
      path: '05-lead-management/lead-scores.json',
      module: 'Lead Management',
      entity: 'LeadScore',
      description:
        'Rule/engagement-based lead scores mapped to Hot/Warm/Cold/Dead. AI conversion predictions live in 18-ai-features.',
      fk: { leadId: 'Lead1^', tenantId: 'Tenant' },
      enums: { temperature: ['HOT', 'WARM', 'COLD', 'DEAD'], method: ['RULE_BASED', 'ENGAGEMENT_SCORING'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['4.4 Engagement scoring (hot, warm, cold)', '2.1 Hot / Warm / Cold / Dead'],
    },
    leads
      .filter((l) => l.status !== 'MERGED')
      .map((l, i) => {
        const base = tempScore[l.temperature] + ((i * 7) % 11) - 5
        const score = Math.max(0, Math.min(100, base))
        l.priorityScore = score
        return {
          id: `lead_score_${String(i + 1).padStart(3, '0')}`,
          leadId: l.id,
          tenantId: l.tenantId,
          score,
          temperature: l.temperature,
          method: l.vertical === 'REALTOR' ? 'ENGAGEMENT_SCORING' : 'RULE_BASED',
          breakdown: {
            recency: Math.round(score * 0.4),
            engagement: Math.round(score * 0.35),
            fit: score - Math.round(score * 0.4) - Math.round(score * 0.35),
          },
          scoredAt: at('2026-10-20', '06:00'),
        }
      }),
  )
  leads.find((l) => l.id === 'lead_012').priorityScore = 0

  table(
    {
      path: '05-lead-management/duplicate-lead-matches.json',
      module: 'Lead Management',
      entity: 'DuplicateLeadMatch',
      description: 'Duplicate detection results (phone/email matching) and merge decisions.',
      fk: {
        tenantId: 'Tenant',
        leadId: 'Lead^',
        matchedLeadId: 'Lead^',
        survivingLeadId: 'Lead?',
        resolvedByUserId: 'User?',
      },
      enums: {
        matchType: ['PHONE', 'EMAIL', 'PHONE_AND_EMAIL', 'NAME_AND_ADDRESS'],
        status: ['MERGED', 'DISMISSED', 'PENDING_REVIEW'],
      },
      sourceType: 'PDF',
      pdfRefs: ['2.1 Duplicate lead detection + merge (phone/email matching)'],
    },
    [
      [
        'tenant_001',
        'lead_012',
        'lead_008',
        'PHONE',
        0.97,
        'MERGED',
        'lead_008',
        'user_013',
        '2026-10-19T15:10:00Z',
        'Same phone; name typo (Jasmin vs Jasmine). Merged into lead_008.',
      ],
      [
        'tenant_001',
        'lead_015',
        'lead_005',
        'PHONE_AND_EMAIL',
        0.99,
        'DISMISSED',
        null,
        'user_012',
        '2026-10-15T16:00:00Z',
        'Same customer, separate project (post-close refinance) - kept both.',
      ],
      [
        'tenant_004',
        'lead_042',
        'lead_021',
        'PHONE_AND_EMAIL',
        0.99,
        'DISMISSED',
        null,
        'user_040',
        '2026-09-23T14:00:00Z',
        'Buyer project and mortgage project for the same customer.',
      ],
      [
        'tenant_004',
        'lead_043',
        'lead_022',
        'PHONE_AND_EMAIL',
        0.99,
        'PENDING_REVIEW',
        null,
        null,
        null,
        'Awaiting confirmation that these are separate buyer / borrower projects.',
      ],
    ].map(
      (
        [
          tenantId,
          leadId,
          matchedLeadId,
          matchType,
          confidence,
          status,
          survivingLeadId,
          by,
          resolvedAt,
          note,
        ],
        i,
      ) => ({
        id: `dup_match_${String(i + 1).padStart(3, '0')}`,
        tenantId,
        leadId,
        matchedLeadId,
        matchType,
        confidence,
        status,
        survivingLeadId,
        resolvedByUserId: by,
        resolvedAt,
        note,
        detectedAt: leads.find((l) => l.id === leadId).createdAt,
      }),
    ),
  )

  table(
    {
      path: '05-lead-management/data-quality-flags.json',
      module: 'Lead Management',
      entity: 'DataQualityFlag',
      description: 'Data quality checks: missing phone/email, invalid numbers, bounced email flags.',
      fk: { tenantId: 'Tenant', leadId: 'Lead^', contactId: 'Contact^', resolvedByUserId: 'User?' },
      enums: {
        flagType: [
          'MISSING_EMAIL',
          'MISSING_PHONE',
          'INVALID_PHONE',
          'BOUNCED_EMAIL',
          'DUPLICATE_SUSPECTED',
          'DNC_LISTED',
        ],
        status: ['OPEN', 'RESOLVED', 'IGNORED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['2.1 Data quality checks'],
    },
    [
      ['lead_013', 'MISSING_EMAIL', 'OPEN', null],
      ['lead_014', 'INVALID_PHONE', 'OPEN', null],
      ['lead_014', 'BOUNCED_EMAIL', 'OPEN', null],
      ['lead_012', 'DUPLICATE_SUSPECTED', 'RESOLVED', 'user_013'],
      ['lead_032', 'DNC_LISTED', 'OPEN', null],
      ['lead_014', 'DNC_LISTED', 'OPEN', null],
      ['lead_043', 'DUPLICATE_SUSPECTED', 'OPEN', null],
    ].map(([leadId, flagType, status, by], i) => {
      const l = leads.find((x) => x.id === leadId)
      return {
        id: `dq_flag_${String(i + 1).padStart(3, '0')}`,
        tenantId: l.tenantId,
        leadId,
        contactId: l.contactId,
        flagType,
        status,
        detectedAt: addDays(l.createdAt, 0),
        resolvedByUserId: by,
        resolvedAt: by ? at('2026-10-19', '15:10') : null,
      }
    }),
  )
}
