// Module 19 (part A): consent vault - disclosure versions, ask-permission requests, append-only consent records
import { table, all, at, addDays, addMinutes, ip, sha256, SNAPSHOT } from '../lib/ctx.mjs'

const API_SOURCES = [
  'source_zillow',
  'source_lendingtree',
  'source_bankrate',
  'source_nerdwallet',
  'source_redfin',
  'source_homes_com',
  'source_realtor_com',
  'source_credit_karma',
  'source_real_geeks',
]

export function run() {
  const leads = all('Lead')
  const versions = table(
    {
      path: '19-compliance/consent-disclosure-versions.json',
      module: 'Compliance',
      entity: 'ConsentDisclosureVersion',
      description:
        'Versioned consent disclosure texts; every consent event records which version the contact agreed to.',
      fk: { tenantId: 'Tenant?', publishedByUserId: 'User' },
      enums: { status: ['ACTIVE', 'RETIRED'] },
      sourceType: 'PDF',
      pdfRefs: ['1.3 The Consent Vault - Consent versioning'],
    },
    [
      [
        'consent_version_001',
        null,
        'v2025.2',
        ['SMS', 'CALL', 'EMAIL'],
        '2025-06-01',
        '2025-12-31',
        'RETIRED',
      ],
      [
        'consent_version_002',
        null,
        'v2026.1',
        ['SMS', 'CALL', 'EMAIL', 'RECORDING', 'AI_VOICE', 'DOC_SHARING', 'SCREEN_CONTROL'],
        '2026-01-01',
        null,
        'ACTIVE',
      ],
      [
        'consent_version_003',
        'tenant_003',
        'RB-2026.1',
        ['SMS', 'CALL', 'EMAIL', 'RECORDING'],
        '2026-02-01',
        null,
        'ACTIVE',
      ],
    ].map(([id, tenantId, version, channels, from, to, status]) => ({
      id,
      tenantId,
      version,
      channels,
      summary: `Mock disclosure ${version}: consent to be contacted via ${channels.join(', ')}; message/data rates may apply; reply STOP to opt out.`,
      effectiveFrom: from,
      effectiveTo: to,
      status,
      validityMonths: 12,
      publishedByUserId: tenantId ? 'user_030' : 'user_001',
    })),
  )
  const versionFor = (tenantId, date) =>
    tenantId === 'tenant_003' && date >= '2026-02-01'
      ? 'consent_version_003'
      : date >= '2026-01-01'
        ? 'consent_version_002'
        : 'consent_version_001'

  const reqs = []
  const recs = []
  const done = new Set()
  const addRec = (l, contactId, channel, source, capturedAt, extra = {}) => {
    const date = capturedAt.slice(0, 10)
    const validUntil =
      channel === 'DOC_SHARING' || channel === 'SCREEN_CONTROL' ? null : addDays(capturedAt, 365)
    const r = {
      id: `consent_${String(recs.length + 1).padStart(3, '0')}`,
      tenantId: l.tenantId,
      contactId,
      leadId: l.id,
      channel,
      status: extra.status || 'GRANTED',
      source,
      consentRequestId: extra.requestId || null,
      sourceReference: extra.ref || null,
      ipAddress: ['WEB_FORM', 'CONSENT_PAGE', 'PORTAL', 'API_LEAD_PROVIDER'].includes(source)
        ? ip(recs.length * 3)
        : null,
      userAgent: ['WEB_FORM', 'CONSENT_PAGE', 'PORTAL'].includes(source) ? 'Mozilla/5.0 (mock)' : null,
      disclosureVersionId: versionFor(l.tenantId, date),
      capturedAt,
      validUntil,
      renewalRequiredAt: validUntil ? addDays(validUntil, -30) : null,
      supersedesConsentId: extra.supersedes || null,
      grantedToPartnerId: extra.partnerId || null,
      recordedByUserId: extra.by || null,
    }
    r.recordHash = sha256(
      JSON.stringify([r.contactId, r.channel, r.status, r.capturedAt, r.disclosureVersionId]),
    )
    recs.push(r)
    return r
  }
  const addReq = (l, channels, via, sentAt, status, by) => {
    const r = {
      id: `consent_request_${String(reqs.length + 1).padStart(3, '0')}`,
      tenantId: l.tenantId,
      contactId: l.contactId,
      leadId: l.id,
      channelsRequested: channels,
      sentVia: via,
      linkUrl: `https://consent.example.com/mock/r/${reqs.length + 1}`,
      status,
      sentByType: by ? 'USER' : 'SYSTEM',
      sentByUserId: by || null,
      sentAt,
      completedAt: status === 'COMPLETED' ? addMinutes(sentAt, 95) : null,
      expiresAt: addDays(sentAt, 7),
    }
    reqs.push(r)
    return r
  }

  for (const l of leads) {
    if (l.status === 'MERGED' || done.has(l.contactId)) continue
    done.add(l.contactId)
    const t0 = l.createdAt
    if (API_SOURCES.includes(l.sourceId)) {
      addRec(l, l.contactId, 'EMAIL', 'API_LEAD_PROVIDER', addMinutes(t0, 1), { ref: l.sourceId })
      const pending = l.id === 'lead_008'
      const q = addReq(
        l,
        ['SMS', 'CALL', 'RECORDING'],
        'EMAIL',
        addMinutes(t0, 10),
        pending ? 'SENT' : 'COMPLETED',
        null,
      )
      if (!pending)
        for (const ch of ['SMS', 'CALL', 'RECORDING'])
          addRec(l, l.contactId, ch, 'CONSENT_PAGE', q.completedAt, { requestId: q.id })
    } else if (l.sourceId === 'source_sms_keyword') {
      addRec(l, l.contactId, 'SMS', 'SMS_KEYWORD', addMinutes(t0, 0), {
        ref: l.tenantId === 'tenant_002' ? 'Keyword HOME' : 'Keyword RATES',
      })
      const q = addReq(l, ['EMAIL', 'CALL'], 'SMS', addMinutes(t0, 5), 'COMPLETED', null)
      for (const ch of ['EMAIL', 'CALL'])
        addRec(l, l.contactId, ch, 'CONSENT_PAGE', q.completedAt, { requestId: q.id })
    } else if (l.sourceId === 'source_csv_import') {
      for (const ch of ['EMAIL', 'SMS', 'CALL'])
        addRec(l, l.contactId, ch, 'IMPORT', addMinutes(t0, 0), { ref: 'Import batch MOCK-IMP-0920' })
    } else if (l.sourceId === 'source_open_house') {
      for (const ch of ['EMAIL', 'SMS'])
        addRec(l, l.contactId, ch, 'OPEN_HOUSE_SIGNIN', addMinutes(t0, 0), { ref: 'open_house_002' })
    } else if (
      ['source_referral_partner', 'source_broker_referral', 'source_agent_referral'].includes(l.sourceId)
    ) {
      const q = addReq(
        l,
        ['EMAIL', 'SMS', 'CALL'],
        'EMAIL',
        addMinutes(t0, 3),
        'COMPLETED',
        l.primaryAgentUserId,
      )
      for (const ch of ['EMAIL', 'SMS', 'CALL'])
        addRec(l, l.contactId, ch, 'CONSENT_PAGE', q.completedAt, { requestId: q.id })
    } else {
      for (const ch of ['EMAIL', 'SMS', 'CALL'])
        addRec(l, l.contactId, ch, 'WEB_FORM', addMinutes(t0, 0), {
          ref: 'https://forms.example.com/mock/lead-capture',
        })
    }
    if (
      l.outcome !== 'LOST' &&
      (l.convertedLoanId || l.convertedBuyerId || l.convertedSellerId) &&
      !recs.find((r) => r.contactId === l.contactId && r.channel === 'RECORDING')
    )
      addRec(l, l.contactId, 'RECORDING', 'CONSENT_PAGE', l.convertedAt)
    for (const cc of l.coContactIds)
      if (!done.has(cc)) {
        done.add(cc)
        addRec(l, cc, 'EMAIL', 'PORTAL', addDays(l.convertedAt || l.createdAt, 1))
      }
  }
  const L = (id) => leads.find((l) => l.id === id)
  // AI voice consents (tenant_001 has the AI Voice trial)
  for (const lid of ['lead_009', 'lead_015', 'lead_013']) {
    const l = L(lid)
    addRec(l, l.contactId, 'AI_VOICE', 'CONSENT_PAGE', addDays(l.createdAt, 1))
  }
  // revocation: Greg Sanders replied STOP
  const greg = L('lead_014')
  const gSms = recs.find((r) => r.contactId === greg.contactId && r.channel === 'SMS')
  addRec(greg, greg.contactId, 'SMS', 'SMS_KEYWORD', at('2026-09-25', '17:42'), {
    status: 'REVOKED',
    supersedes: gSms.id,
    ref: 'Reply STOP',
  })
  // expired consents (older than 12 months) get a system EXPIRED record
  for (const r of [...recs].filter(
    (x) => x.validUntil && x.validUntil < SNAPSHOT && x.status === 'GRANTED',
  )) {
    addRec(L(r.leadId), r.contactId, r.channel, 'SYSTEM_EXPIRY', r.validUntil, {
      status: 'EXPIRED',
      supersedes: r.id,
    })
  }
  // docs sharing consent for realtor partner access (4-layer)
  const docShare = [
    ['lead_003', 'partner_001'],
    ['lead_005', 'partner_002'],
    ['lead_016', 'partner_007'],
  ]
  for (const [lid, pid] of docShare) {
    const l = L(lid)
    addRec(l, l.contactId, 'DOC_SHARING', 'PORTAL', addDays(l.convertedAt, 2), { partnerId: pid })
  }
  for (const lid of ['lead_003', 'lead_025']) {
    const l = L(lid)
    addRec(
      l,
      l.contactId,
      'SCREEN_CONTROL',
      'PORTAL',
      at(lid === 'lead_003' ? '2026-10-14' : '2026-10-13', '15:55'),
    )
  }
  // pending ask-permission requests sent by users to existing contacts
  addReq(L('lead_032'), ['SMS', 'CALL'], 'EMAIL', at('2026-10-14', '15:00'), 'EXPIRED', 'user_022')
  addReq(L('lead_011'), ['SMS', 'CALL', 'AI_VOICE'], 'EMAIL', at('2026-10-15', '14:00'), 'SENT', null)
  reqs.find((r) => r.leadId === 'lead_032').expiresAt = addDays(at('2026-10-14', '15:00'), 5)
  reqs.find((r) => r.leadId === 'lead_032').status = 'EXPIRED'

  table(
    {
      path: '19-compliance/consent-requests.json',
      module: 'Compliance',
      entity: 'ConsentRequest',
      description:
        'Ask-Permission message links / dedicated consent collection page sends (SMS, call, email, recording, AI voice).',
      fk: { tenantId: 'Tenant^', contactId: 'Contact^', leadId: 'Lead?', sentByUserId: 'User?' },
      enums: {
        sentVia: ['SMS', 'EMAIL'],
        status: ['SENT', 'COMPLETED', 'EXPIRED', 'DECLINED'],
        sentByType: ['USER', 'SYSTEM'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.3 Ask Permission Message Flows',
        '1.3 Dedicated Consent Collection Page',
        '2.1 Ask Permission message link',
        '2.4 Consent collection',
      ],
    },
    reqs,
  )
  table(
    {
      path: '19-compliance/consent-records.json',
      module: 'Compliance',
      entity: 'ConsentRecord',
      description:
        'The Consent Vault: append-only, unalterable consent events (timestamp + IP + source + disclosure version + validity). Revocations/expirations are new records that supersede earlier ones.',
      fk: {
        tenantId: 'Tenant^',
        contactId: 'Contact^',
        leadId: 'Lead?',
        consentRequestId: 'ConsentRequest?^',
        disclosureVersionId: 'ConsentDisclosureVersion^',
        supersedesConsentId: 'ConsentRecord?',
        grantedToPartnerId: 'ReferralPartner?',
        recordedByUserId: 'User?',
      },
      enums: {
        channel: ['SMS', 'CALL', 'EMAIL', 'RECORDING', 'AI_VOICE', 'DOC_SHARING', 'SCREEN_CONTROL'],
        status: ['GRANTED', 'REVOKED', 'EXPIRED'],
        source: [
          'WEB_FORM',
          'SMS_KEYWORD',
          'IMPORT',
          'CONSENT_PAGE',
          'PORTAL',
          'API_LEAD_PROVIDER',
          'OPEN_HOUSE_SIGNIN',
          'SYSTEM_EXPIRY',
          'VERBAL_RECORDED',
        ],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '1.3 The Consent Vault - Unalterable Consent Records',
        '6.1 Docs sharing consent logic for Realtor',
      ],
    },
    recs,
  )
  void versions
}

/** Effective consent for a contact/channel at a time (latest record wins). */
export function effectiveConsent(contactId, channel, when) {
  const recs = all('ConsentRecord')
    .filter((r) => r.contactId === contactId && r.channel === channel && r.capturedAt <= when)
    .sort((a, b) => (a.capturedAt < b.capturedAt ? -1 : 1))
  const last = recs[recs.length - 1]
  if (!last || last.status !== 'GRANTED') return null
  if (last.validUntil && last.validUntil < when) return null
  return last
}
