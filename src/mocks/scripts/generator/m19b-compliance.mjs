// Module 19 (part B): DNC tooling, compliance checks, access logs (audit logs are emitted last in m26)
import { table, all, collect, nextId, at, addDays, addMinutes, ip } from '../lib/ctx.mjs'
import { notify } from '../lib/collectors.mjs'
import { portalAccountByPartner, portalAccountByContact } from './m14-portals.mjs'

export function run() {
  const contacts = all('Contact')
  const leads = all('Lead')
  const c = (f, l) => contacts.find((x) => x.firstName === f && x.lastName === l)
  const frank = c('Frank', 'Morrison')
  const greg = c('Greg', 'Sanders')
  const dnc = table(
    {
      path: '19-compliance/dnc-entries.json',
      module: 'Compliance',
      entity: 'DncEntry',
      description: 'Federal / State / Internal DNC list entries with visual status indicators.',
      fk: { tenantId: 'Tenant?', contactId: 'Contact?', addedByUserId: 'User?', scrubJobId: 'DncScrubJob?' },
      enums: {
        listType: ['FEDERAL', 'STATE', 'INTERNAL'],
        status: ['ACTIVE', 'RELEASED'],
        indicatorColor: ['RED', 'AMBER', 'GREY'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '8.4 Bulk DNC Scrubber - Federal & State DNC screening, internal DNC list, visual indicators',
      ],
    },
    [
      ['tenant_002', frank.id, frank.phone, 'FEDERAL', 'ACTIVE', null, 'dnc_scrub_002', '2026-10-01'],
      ['tenant_001', greg.id, greg.phone, 'INTERNAL', 'ACTIVE', null, null, '2026-09-25'],
      ['tenant_001', null, '+1-720-555-0188', 'INTERNAL', 'ACTIVE', 'user_010', null, '2026-06-02'],
      ['tenant_002', null, '+1-303-555-0177', 'STATE', 'ACTIVE', null, 'dnc_scrub_002', '2026-10-01'],
      ['tenant_003', null, '+1-614-555-0166', 'FEDERAL', 'ACTIVE', null, 'dnc_scrub_003', '2026-10-05'],
      ['tenant_001', null, '+1-720-555-0155', 'INTERNAL', 'RELEASED', 'user_010', null, '2026-03-10'],
    ].map(([tenantId, contactId, ph, listType, status, by, job, date], i) => ({
      id: `dnc_entry_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      contactId,
      phone: ph,
      listType,
      status,
      indicatorColor: status === 'RELEASED' ? 'GREY' : listType === 'INTERNAL' ? 'AMBER' : 'RED',
      source: job ? 'BULK_SCRUB' : contactId ? 'SMS_STOP_KEYWORD' : 'MANUAL',
      addedByUserId: by,
      scrubJobId: job,
      addedAt: at(date, '15:00'),
      releasedAt: status === 'RELEASED' ? at('2026-05-01', '15:00') : null,
    })),
  )
  table(
    {
      path: '19-compliance/dnc-scrub-jobs.json',
      module: 'Compliance',
      entity: 'DncScrubJob',
      description: 'Bulk DNC scrub jobs against Federal & State lists and the internal list.',
      fk: { tenantId: 'Tenant^', requestedByUserId: 'User' },
      enums: { status: ['COMPLETED', 'FAILED', 'RUNNING'] },
      sourceType: 'PDF',
      pdfRefs: ['8.4 Bulk DNC Scrubber'],
    },
    [
      ['tenant_001', 'user_010', 'COMPLETED', 120, 1, '2026-09-20'],
      ['tenant_002', 'user_020', 'COMPLETED', 340, 2, '2026-10-01'],
      ['tenant_003', 'user_030', 'COMPLETED', 210, 1, '2026-10-05'],
      ['tenant_005', 'user_050', 'FAILED', 60, 0, '2026-10-19'],
    ].map(([tenantId, by, status, total, flagged, date], i) => ({
      id: `dnc_scrub_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      requestedByUserId: by,
      listsChecked: ['FEDERAL', 'STATE', 'INTERNAL'],
      totalRecords: total,
      flaggedCount: flagged,
      status,
      errorMessage: status === 'FAILED' ? 'Federal registry download timed out (mock)' : null,
      startedAt: at(date, '06:00'),
      completedAt: status === 'COMPLETED' ? at(date, '06:12') : null,
    })),
  )
  table(
    {
      path: '19-compliance/dnc-release-requests.json',
      module: 'Compliance',
      entity: 'DncReleaseRequest',
      description:
        'DNC release / consent override requests reviewed by the Super Admin (Compliance & Audit Workspace).',
      fk: {
        tenantId: 'Tenant^',
        dncEntryId: 'DncEntry^',
        requestedByUserId: 'User^',
        reviewedByUserId: 'User?',
      },
      enums: { status: ['PENDING', 'APPROVED', 'REJECTED'] },
      sourceType: 'PDF',
      pdfRefs: ['1.2 Tier A - Manage consent overrides, DNC release requests, blocked outreach attempts'],
    },
    [
      [
        'tenant_001',
        dnc[1].id,
        'user_012',
        'user_001',
        'REJECTED',
        'Client emailed asking for calls again',
        'Requires fresh written consent via consent page - user-level overrides not permitted',
        '2026-10-02',
      ],
      [
        'tenant_002',
        dnc[0].id,
        'user_022',
        null,
        'PENDING',
        'Client re-engaged by email',
        null,
        '2026-10-16',
      ],
      [
        'tenant_001',
        dnc[5].id,
        'user_010',
        'user_002',
        'APPROVED',
        'Number reassigned to a new owner',
        'Verified via carrier lookup (mock)',
        '2026-04-28',
      ],
    ].map(([tenantId, entry, by, rev, status, reason, decision, date], i) => ({
      id: `dnc_release_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      dncEntryId: entry,
      requestedByUserId: by,
      reviewedByUserId: rev,
      status,
      reason,
      decisionNote: decision,
      requestedAt: at(date, '15:00'),
      reviewedAt: rev ? at(addDays(date, 2), '15:00') : null,
    })),
  )

  // extra compliance checks
  const extra = [
    [
      'tenant_003',
      'OFAC_RECHECK',
      'MORTGAGE_LOAN',
      'loan_011',
      'PASS',
      'Mandatory pre-final-approval OFAC re-check completed',
      '2026-06-25T15:05:00Z',
    ],
    [
      'tenant_003',
      'OFAC_RECHECK',
      'MORTGAGE_LOAN',
      'loan_008',
      'WARNING',
      'Re-check required before final approval - not yet performed',
      '2026-10-20T06:00:00Z',
    ],
    [
      'tenant_002',
      'CALL_WINDOW',
      'TRANSACTION',
      'transaction_001',
      'BLOCKED',
      'Automation deferred: outside lead local call window',
      '2026-10-07T04:30:00Z',
    ],
    [
      'tenant_003',
      'FREQUENCY_CAP',
      'LEAD',
      'lead_016',
      'BLOCKED',
      'SMS frequency cap (3/week) reached',
      '2026-10-17T15:00:00Z',
    ],
    [
      'tenant_001',
      'RECORDING_DISCLOSURE',
      'MORTGAGE_LOAN',
      'loan_001',
      'PASS',
      'Recording disclosure played before recorded call',
      '2026-09-08T18:00:00Z',
    ],
    [
      'tenant_001',
      'CONSENT_CHECK',
      'AI_VOICE_CALL',
      'ai_voice_call_002',
      'BLOCKED',
      'AI voice call blocked: CALL consent expired',
      '2026-10-16T17:00:00Z',
    ],
  ]
  for (const [tenantId, type, et, eid, result, details, when] of extra)
    collect('ComplianceCheck', {
      id: nextId('compliance_check'),
      tenantId,
      checkType: type,
      entityType: et,
      entityId: eid,
      result,
      details,
      checkedAt: when,
      overriddenByUserId: null,
    })
  table({
    path: '19-compliance/compliance-checks.json',
    module: 'Compliance',
    entity: 'ComplianceCheck',
    description:
      'Mandatory compliance checks and blocked outreach attempts (consent, DNC, call window, frequency caps, risky language, recording disclosure, OFAC re-check). User-level overrides are not permitted (overriddenByUserId always null).',
    fk: { tenantId: 'Tenant^', overriddenByUserId: 'User?' },
    poly: [{ type: 'entityType', id: 'entityId' }],
    enums: {
      checkType: [
        'CONSENT_CHECK',
        'DNC_CHECK',
        'CALL_WINDOW',
        'FREQUENCY_CAP',
        'RISKY_LANGUAGE',
        'RECORDING_DISCLOSURE',
        'OFAC_RECHECK',
        'DATA_QUALITY',
      ],
      result: ['PASS', 'WARNING', 'BLOCKED'],
    },
    appendOnly: true,
    sourceType: 'PDF',
    pdfRefs: [
      '1.3 Compliance & Communication Guardrails',
      '1.2 Tier A blocked outreach attempts',
      '4.5 D',
      '4.9',
    ],
  })

  // access logs
  const users = all('User')
  const evts = [
    ['user_001', null, 'LOGIN_SUCCESS', '2026-10-20T12:58:00Z', 1],
    ['user_012', 'tenant_001', 'LOGIN_SUCCESS', '2026-10-20T13:02:00Z', 3],
    ['user_012', 'tenant_001', 'MFA_CHALLENGE_PASSED', '2026-10-20T13:02:30Z', 3],
    ['user_042', 'tenant_004', 'LOGIN_SUCCESS', '2026-10-20T14:10:00Z', 3],
    ['user_042', 'tenant_004', 'PERMISSION_DENIED', '2026-10-20T14:20:00Z', 3],
    ['user_015', 'tenant_001', 'PERMISSION_DENIED', '2026-10-19T16:00:00Z', 3],
    ['user_031', 'tenant_003', 'LOGIN_FAILED', '2026-10-20T12:40:00Z', 3],
    ['user_031', 'tenant_003', 'IP_BLOCKED', '2026-10-20T12:41:00Z', 3],
    ['user_031', 'tenant_003', 'LOGIN_SUCCESS', '2026-10-20T12:45:00Z', 2],
    ['user_024', 'tenant_002', 'LOGIN_FAILED', '2026-08-02T15:00:00Z', 3],
    ['user_006', null, 'LOGIN_FAILED', '2026-09-03T15:00:00Z', 3],
    ['user_022', 'tenant_002', 'SESSION_TIMEOUT', '2026-10-19T19:00:00Z', 3],
    ['user_014', 'tenant_001', 'FORCED_LOGOUT', '2026-10-18T22:00:00Z', 3],
    ['user_004', null, 'LOGIN_SUCCESS', '2026-10-20T13:30:00Z', 2],
    ['user_070', 'tenant_007', 'LOGIN_SUCCESS', '2026-10-15T14:00:00Z', 3],
    ['user_070', 'tenant_007', 'PERMISSION_DENIED', '2026-10-15T14:02:00Z', 3],
  ]
  const details = {
    PERMISSION_DENIED: {
      user_042: 'Realtor attempted to open loan file loan_012 (Realtors cannot view loan files)',
      user_015: 'Assistant LO attempted to view credit report on loan_001',
      user_070: 'Outgoing SMS blocked - account suspended / auto-locked',
    },
    IP_BLOCKED: 'Login from IP outside tenant allowlist',
    LOGIN_FAILED: 'Invalid credentials',
    SESSION_TIMEOUT: 'Idle timeout',
    FORCED_LOGOUT: 'Admin forced logout',
  }
  const rows = evts.map(([uid, tenantId, type, when, net], i) => ({
    id: `access_log_${String(i + 1).padStart(3, '0')}`,
    actorType: 'USER',
    userId: uid,
    portalAccountId: null,
    tenantId,
    eventType: type,
    ipAddress: type === 'IP_BLOCKED' ? '203.0.113.201' : ip(i * 13, net),
    userAgent: 'Mozilla/5.0 (mock)',
    detail: typeof details[type] === 'object' ? details[type][uid] : details[type] || null,
    occurredAt: when,
  }))
  const pa = [
    [
      portalAccountByPartner.get('partner_004'),
      'tenant_001',
      'LOGIN_BLOCKED_REVOKED',
      '2026-09-14T15:00:00Z',
    ],
    [
      portalAccountByContact.get(leads.find((l) => l.id === 'lead_001').contactId),
      'tenant_001',
      'LOGIN_SUCCESS',
      '2026-10-19T22:10:00Z',
    ],
    [portalAccountByPartner.get('partner_001'), 'tenant_001', 'LOGIN_SUCCESS', '2026-10-17T17:58:00Z'],
  ]
  pa.forEach(([acc, tenantId, type, when], k) =>
    rows.push({
      id: `access_log_${String(rows.length + 1).padStart(3, '0')}`,
      actorType: 'PORTAL_ACCOUNT',
      userId: null,
      portalAccountId: acc,
      tenantId,
      eventType: type,
      ipAddress: ip(k * 7, 2),
      userAgent: 'CRM Portal (mock)',
      detail: type === 'LOGIN_BLOCKED_REVOKED' ? 'Partner portal access revoked by admin' : null,
      occurredAt: when,
    }),
  )
  table(
    {
      path: '19-compliance/access-logs.json',
      module: 'Compliance',
      entity: 'AccessLog',
      description:
        'Security access log: logins, MFA, failures, IP blocks, permission denials (RBAC enforced at API + UI), timeouts and forced logouts for users and portal accounts.',
      fk: { userId: 'User?', portalAccountId: 'PortalAccount?', tenantId: 'Tenant?' },
      enums: {
        actorType: ['USER', 'PORTAL_ACCOUNT'],
        eventType: [
          'LOGIN_SUCCESS',
          'LOGIN_FAILED',
          'MFA_CHALLENGE_PASSED',
          'IP_BLOCKED',
          'PERMISSION_DENIED',
          'SESSION_TIMEOUT',
          'FORCED_LOGOUT',
          'LOGIN_BLOCKED_REVOKED',
        ],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '1.1 Enterprise Security - session logging, IP restrictions',
        '1.1 RBAC enforced at API + UI',
      ],
    },
    rows.sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1)),
  )
  notify({
    tenantId: 'tenant_003',
    recipientId: 'user_030',
    priority: 'HIGH',
    type: 'SECURITY_ALERT',
    title: 'Blocked login from unrecognized IP',
    body: 'A login for Natalie Ford was blocked by the IP allowlist.',
    sourceEntityType: 'USER',
    sourceEntityId: 'user_031',
    createdAt: at('2026-10-20', '12:41'),
    readAt: at('2026-10-20', '13:00'),
  })
  void users
  void addMinutes
}
