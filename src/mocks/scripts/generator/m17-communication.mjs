// Module 17: communication templates, inboxes, unified communications + channel logs, sequences, appointments, lead activities
import {
  table,
  all,
  collect,
  nextId,
  at,
  addDays,
  addMinutes,
  addHours,
  phone,
  SNAPSHOT,
  dateOf,
} from '../lib/ctx.mjs'
import { aiLog, task } from '../lib/collectors.mjs'
import { effectiveConsent } from './m19a-consent.mjs'

export function run() {
  const leads = all('Lead')
  const contacts = all('Contact')
  const users = all('User')
  const loans = all('MortgageLoan')
  const txs = all('Transaction')
  const userById = (id) => users.find((u) => u.id === id)

  const tpls = [
    [
      null,
      'SMS',
      'CONSENT',
      'Ask permission link',
      null,
      'Hi {{firstName}}, may we text/call you about your request? Confirm here: {{consentLink}}',
    ],
    [
      null,
      'EMAIL',
      'BILLING',
      'Payment due reminder',
      'Your invoice {{invoiceNumber}} is due',
      'Your payment of {{amount}} is due on {{dueDate}}.',
    ],
    [
      null,
      'EMAIL',
      'BILLING',
      'Payment confirmation',
      'Payment received - thank you',
      'We received {{amount}} for invoice {{invoiceNumber}}.',
    ],
    [
      'tenant_001',
      'SMS',
      'SPEED_TO_LEAD',
      'Mortgage welcome text',
      null,
      'Hi {{firstName}}, this is {{agentName}} with BluePeak. Got your request - is now a good time for a quick call?',
    ],
    [
      'tenant_001',
      'EMAIL',
      'SPEED_TO_LEAD',
      'Mortgage welcome email',
      'Next steps for your home loan',
      'Thanks for reaching out, {{firstName}}. Here is what happens next...',
    ],
    [
      'tenant_001',
      'SMS',
      'MILESTONE',
      'Borrower milestone update',
      null,
      'Good news {{firstName}}: your loan moved to {{milestone}}.',
    ],
    [
      'tenant_001',
      'EMAIL',
      'CONDITION',
      'Condition request',
      'Action needed: {{conditionTitle}}',
      'Please upload {{conditionTitle}} in your portal checklist.',
    ],
    [
      'tenant_001',
      'EMAIL',
      'MILESTONE',
      'Clear to close',
      'You are clear to close!',
      'Congratulations {{firstName}}, your loan is clear to close.',
    ],
    [
      'tenant_001',
      'VOICEMAIL',
      'SPEED_TO_LEAD',
      'Speed-to-lead voicemail script',
      null,
      'Hi {{firstName}}, {{agentName}} returning your mortgage inquiry. Call me back at {{agentPhone}}.',
    ],
    [
      'tenant_001',
      'VOICEMAIL',
      'RE_ENGAGEMENT',
      'AI resurrection voicemail script',
      null,
      'Hi {{firstName}}, checking back in on your home plans. Reply or call when convenient.',
    ],
    [
      'tenant_001',
      'EMAIL',
      'NURTURE',
      'Post-close annual review',
      'Your annual mortgage review',
      'It has been a year - let us review your loan and goals.',
    ],
    [
      'tenant_002',
      'SMS',
      'SPEED_TO_LEAD',
      'Realtor welcome text',
      null,
      'Hi {{firstName}}, {{agentName}} from Keystone here - want to see {{propertyAddress}} this week?',
    ],
    [
      'tenant_002',
      'EMAIL',
      'SPEED_TO_LEAD',
      'Realtor welcome email',
      'Let us find your next home',
      'Thanks {{firstName}}! Here are a few homes matching your search.',
    ],
    [
      'tenant_002',
      'SMS',
      'DEADLINE',
      'Contingency deadline reminder',
      null,
      'Reminder: {{milestone}} deadline is {{dueDate}}.',
    ],
    [
      'tenant_002',
      'SMS',
      'SHOWING',
      'Showing reschedule',
      null,
      'We missed you today - pick a new showing time: {{link}}',
    ],
    [
      'tenant_002',
      'EMAIL',
      'OPEN_HOUSE',
      'Open house follow-up card',
      'Thanks for visiting {{propertyAddress}}',
      'Great to meet you at the open house. Questions? Reply anytime.',
    ],
    [
      'tenant_002',
      'EMAIL',
      'NEWSLETTER',
      'Monthly market update',
      '{{area}} market update - {{month}}',
      'Median price, days on market and new listings in {{area}}.',
    ],
    [
      'tenant_003',
      'EMAIL',
      'SPEED_TO_LEAD',
      'Retail lending welcome',
      'Welcome to Riverbend Home Lending',
      'Hi {{firstName}}, your loan officer will call shortly.',
    ],
    [
      'tenant_004',
      'EMAIL',
      'SPEED_TO_LEAD',
      'Lakeshore welcome',
      'Buy + finance with one team',
      'Hi {{firstName}}, your agent and LO are teaming up for you.',
    ],
    [
      'tenant_005',
      'EMAIL',
      'SPEED_TO_LEAD',
      'Cedar Grove welcome',
      'Welcome to Cedar Grove Realty',
      'Thanks for your interest, {{firstName}}.',
    ],
    [
      'tenant_006',
      'EMAIL',
      'SPEED_TO_LEAD',
      'Pinnacle welcome',
      'Welcome to Pinnacle Mortgage',
      'Thanks {{firstName}}, here is how pre-qualification works.',
    ],
  ]
  const templates = table(
    {
      path: '17-communication/communication-templates.json',
      module: 'Communication',
      entity: 'CommunicationTemplate',
      description:
        'Templates / snippets library (SMS, email, voicemail) with quick-insert placeholders; platform-level system templates have tenantId = null.',
      fk: { tenantId: 'Tenant?', createdByUserId: 'User' },
      enums: { channel: ['SMS', 'EMAIL', 'VOICEMAIL'] },
      sourceType: 'PDF',
      pdfRefs: [
        '2.4 Templates/snippets library (SMS / email / voicemail) with quick insert',
        '1.2 Tier C Create and manage templates for communications',
      ],
    },
    tpls.map(([tenantId, channel, category, name, subject, body], i) => ({
      id: `comm_template_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      channel,
      category,
      name,
      subject,
      body,
      placeholders: [...body.matchAll(/{{(\w+)}}/g)].map((m) => m[1]),
      isSnippet: channel !== 'EMAIL',
      approvedForAiUse: category !== 'BILLING',
      createdByUserId: tenantId
        ? {
            tenant_001: 'user_010',
            tenant_002: 'user_020',
            tenant_003: 'user_030',
            tenant_004: 'user_040',
            tenant_005: 'user_050',
            tenant_006: 'user_060',
          }[tenantId]
        : 'user_001',
      updatedAt: at(addDays('2026-02-01', i * 7), '15:00'),
    })),
  )
  const T = (tenantId, channel, category) =>
    templates.find((t) => t.tenantId === tenantId && t.channel === channel && t.category === category)?.id ||
    null
  // patch open-house events with follow-up template
  for (const oh of all('OpenHouseEvent'))
    oh.followUpTemplateId = oh.tenantId === 'tenant_002' ? T('tenant_002', 'EMAIL', 'OPEN_HOUSE') : null

  const inboxes = table(
    {
      path: '17-communication/team-inboxes.json',
      module: 'Communication',
      entity: 'TeamInbox',
      description: 'Shared team inboxes for team handling of inbound conversations.',
      fk: { tenantId: 'Tenant^', teamId: 'Team?', memberUserIds: '[User]' },
      enums: { channels: ['EMAIL', 'SMS'] },
      sourceType: 'PDF',
      pdfRefs: ['2.4 Team inbox (shared team handling)'],
    },
    [
      ['tenant_001', 'team_002', 'BluePeak Loans Inbox', ['user_011', 'user_012', 'user_013', 'user_015']],
      ['tenant_001', 'team_003', 'BluePeak Processing Inbox', ['user_014', 'user_016']],
      ['tenant_002', 'team_004', 'Keystone Shared Inbox', ['user_020', 'user_021', 'user_022', 'user_023']],
      ['tenant_003', 'team_006', 'Riverbend Retail Inbox', ['user_031', 'user_032', 'user_035']],
      ['tenant_004', null, 'Lakeshore Team Inbox', ['user_040', 'user_041', 'user_042', 'user_043']],
    ].map(([tenantId, teamId, name, members], i) => ({
      id: `team_inbox_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      teamId,
      name,
      channels: ['EMAIL', 'SMS'],
      memberUserIds: members,
      address: `inbox${i + 1}@${tenantId.replace('_', '')}.example.com`,
    })),
  )
  const inboxFor = (tenantId) => inboxes.find((x) => x.tenantId === tenantId)?.id || null

  // ---------------- communications ----------------
  const comms = []
  const emails = []
  const smss = []
  const calls = []
  const senderNumber = { tenant_001: '+1-303-555-0105', tenant_002: '+1-303-555-0103' }
  const addComm = (L, channel, direction, when, opts = {}) => {
    if (when > SNAPSHOT) return null
    const c = contacts.find((x) => x.id === L.contactId)
    const consentChannel = channel
    const consent = direction === 'OUTBOUND' ? effectiveConsent(L.contactId, consentChannel, when) : null
    let status =
      opts.status || (direction === 'INBOUND' ? 'RECEIVED' : channel === 'CALL' ? 'COMPLETED' : 'DELIVERED')
    let blockReason = null
    if (direction === 'OUTBOUND' && !consent) {
      status = 'BLOCKED'
      blockReason = 'NO_VALID_CONSENT'
    } else if (direction === 'OUTBOUND' && channel !== 'EMAIL' && c.dncStatus !== 'NONE') {
      status = 'BLOCKED'
      blockReason = c.dncStatus
    } else if (direction === 'OUTBOUND' && channel === 'EMAIL' && !c.email) {
      status = 'FAILED'
      blockReason = 'NO_EMAIL_ADDRESS'
    } else if (direction === 'OUTBOUND' && channel === 'EMAIL' && c.emailBounced) status = 'BOUNCED'
    else if (direction === 'OUTBOUND' && channel !== 'EMAIL' && !c.phoneValid) {
      status = 'FAILED'
      blockReason = 'INVALID_PHONE'
    }
    const loan = L.convertedLoanId ? loans.find((l) => l.id === L.convertedLoanId) : null
    const tx = txs.find((t) => t.leadId === L.id)
    const rec = {
      id: nextId('communication'),
      tenantId: L.tenantId,
      channel,
      direction,
      contactId: L.contactId,
      leadId: L.id,
      loanId: loan ? loan.id : null,
      transactionId: tx ? tx.id : null,
      userId: direction === 'OUTBOUND' || channel === 'CALL' ? opts.userId || L.primaryAgentUserId : null,
      inboxId: direction === 'INBOUND' ? inboxFor(L.tenantId) : null,
      templateId: opts.templateId || null,
      aiDraftId: null,
      sequenceEnrollmentId: null,
      status,
      blockReason,
      consentRecordId: consent ? consent.id : null,
      subjectOrPreview: opts.preview || null,
      occurredAt: when,
      isAutoLogged: true,
      aiSummary: null,
    }
    comms.push(rec)
    if (status === 'BLOCKED' || blockReason === 'NO_EMAIL_ADDRESS')
      collect('ComplianceCheck', {
        id: nextId('compliance_check'),
        tenantId: L.tenantId,
        checkType:
          blockReason === 'NO_VALID_CONSENT'
            ? 'CONSENT_CHECK'
            : blockReason === 'NO_EMAIL_ADDRESS'
              ? 'DATA_QUALITY'
              : 'DNC_CHECK',
        entityType: 'COMMUNICATION',
        entityId: rec.id,
        result: 'BLOCKED',
        details: `Outbound ${channel} blocked: ${blockReason}`,
        checkedAt: when,
        overriddenByUserId: null,
      })
    const fromUser = userById(rec.userId || L.primaryAgentUserId)
    if (channel === 'EMAIL')
      emails.push({
        communicationId: rec.id,
        tenantId: L.tenantId,
        fromAddress: direction === 'OUTBOUND' ? fromUser.email : c.email || 'unknown@example.test',
        toAddress: direction === 'OUTBOUND' ? c.email : `inbox@${L.tenantId.replace('_', '')}.example.com`,
        subject: opts.preview || 'Re: your inquiry',
        provider: 'MOCK_EMAIL_PROVIDER',
        providerMessageId: `mock-msg-${rec.id}`,
        opened: status === 'DELIVERED' && direction === 'OUTBOUND' ? comms.length % 3 !== 0 : null,
        openedAt:
          status === 'DELIVERED' && direction === 'OUTBOUND' && comms.length % 3 !== 0
            ? addMinutes(when, 47)
            : null,
        clicked: status === 'DELIVERED' && direction === 'OUTBOUND' ? comms.length % 4 === 1 : null,
        bounced: status === 'BOUNCED',
        bounceType: status === 'BOUNCED' ? 'HARD' : null,
      })
    if (channel === 'SMS') {
      const body = opts.preview || 'Thanks - talk soon!'
      const segs = Math.ceil(body.length / 160)
      smss.push({
        communicationId: rec.id,
        tenantId: L.tenantId,
        fromNumber: direction === 'OUTBOUND' ? senderNumber[L.tenantId] || '+1-614-555-0110' : c.phone,
        toNumber: direction === 'OUTBOUND' ? c.phone : senderNumber[L.tenantId] || '+1-614-555-0110',
        body,
        segments: segs,
        creditsUsed: direction === 'OUTBOUND' && ['DELIVERED', 'FAILED'].includes(status) ? segs : 0,
        deliveryStatus: status,
        providerMessageId: `mock-sms-${rec.id}`,
        keyword: opts.keyword || null,
      })
    }
    if (channel === 'CALL') {
      const dur = status === 'COMPLETED' ? (opts.duration ?? 300) : 0
      const rc = effectiveConsent(L.contactId, 'RECORDING', when)
      const recorded = dur > 60 && !!rc
      let logId = null
      if (recorded)
        logId = aiLog({
          tenantId: L.tenantId,
          feature: 'AI_CALL_SUMMARIZATION',
          modelId: 'ai_model_005',
          entityType: 'COMMUNICATION',
          entityId: rec.id,
          decisionType: 'CALL_SUMMARY',
          inputs: `Call transcript ${dur}s`,
          reasoning: 'Summarized key needs, timeline and next steps.',
          output: 'Summary + 1 suggested task',
          createdAt: addMinutes(when, Math.ceil(dur / 60) + 1),
          tokens: 1800,
        })
      if (recorded)
        rec.aiSummary =
          opts.summary || 'Discussed goals and timeline; client prefers text updates; next step scheduled.'
      calls.push({
        communicationId: rec.id,
        tenantId: L.tenantId,
        fromNumber: senderNumber[L.tenantId] || '+1-614-555-0110',
        toNumber: c.phone,
        durationSeconds: dur,
        billedMinutes: Math.ceil(dur / 60),
        disposition:
          status === 'BLOCKED' || status === 'FAILED' ? 'NOT_PLACED' : opts.disposition || 'CONNECTED',
        recordingUrl: recorded ? `https://recordings.example.com/mock/${rec.id}.mp3` : null,
        recordingDisclosurePlayed: recorded,
        recordingConsentRecordId: recorded ? rc.id : null,
        isAiVoice: !!opts.aiVoice,
        voicemailTemplateId:
          opts.disposition === 'VOICEMAIL' ? T(L.tenantId, 'VOICEMAIL', 'SPEED_TO_LEAD') : null,
        aiExecutionLogId: logId,
      })
    }
    return rec
  }

  for (const L of leads) {
    if (L.status === 'MERGED') continue
    const d = dateOf(L.createdAt)
    const callDisp = {
      HOT: ['CONNECTED', 420],
      WARM: ['VOICEMAIL', 40],
      COLD: ['NO_ANSWER', 0],
      DEAD: ['NO_ANSWER', 0],
    }[L.temperature]
    addComm(L, 'CALL', 'OUTBOUND', at(d, '17:05'), {
      disposition: callDisp[0],
      duration: callDisp[1],
      status: callDisp[1] ? 'COMPLETED' : 'NO_ANSWER',
    })
    addComm(L, 'EMAIL', 'OUTBOUND', at(d, '17:10'), {
      templateId: T(L.tenantId, 'EMAIL', 'SPEED_TO_LEAD'),
      preview:
        templates.find((t) => t.id === T(L.tenantId, 'EMAIL', 'SPEED_TO_LEAD'))?.subject ||
        'Thanks for your inquiry',
    })
    if (L.status !== 'NEW' || L.temperature === 'HOT')
      addComm(L, 'SMS', 'OUTBOUND', at(addDays(d, 1), '16:30'), {
        templateId: T(L.tenantId, 'SMS', 'SPEED_TO_LEAD'),
        preview: 'Following up on your request - is today or tomorrow better for a quick call?',
      })
    if (!['NEW', 'DEAD'].includes(L.status))
      addComm(L, 'SMS', 'INBOUND', at(addDays(d, 1), '18:00'), {
        preview: 'Tomorrow afternoon works, thanks!',
      })
    if (L.convertedAt) {
      addComm(L, 'CALL', 'OUTBOUND', at(dateOf(L.convertedAt), '18:00'), {
        disposition: 'CONNECTED',
        duration: 900,
        summary: 'Reviewed next steps, documents needed and expected timeline.',
      })
      if (L.stageEnteredAt < SNAPSHOT && L.stageEnteredAt > L.convertedAt)
        addComm(L, 'EMAIL', 'OUTBOUND', addHours(L.stageEnteredAt, 1), {
          templateId: T(L.tenantId, 'EMAIL', 'MILESTONE') || T(L.tenantId, 'EMAIL', 'SPEED_TO_LEAD'),
          preview: 'Status update on your file',
        })
    }
  }
  // edge cases: inbound email to shared inbox, after-hours SMS deferral, AI voice call
  const LL = (id) => leads.find((l) => l.id === id)
  addComm(LL('lead_002'), 'EMAIL', 'INBOUND', at('2026-10-18', '02:10'), {
    preview: 'Question about the deposit letter',
  })
  addComm(LL('lead_026'), 'EMAIL', 'INBOUND', at('2026-10-16', '15:20'), { preview: 'Walkthrough timing' })
  addComm(LL('lead_009'), 'CALL', 'OUTBOUND', at('2026-10-17', '17:00'), {
    disposition: 'CONNECTED',
    duration: 260,
    aiVoice: true,
    userId: 'user_012',
    summary: 'AI voice: rate-watch check-in; booked strategy call (no rate quoted).',
  })
  addComm(LL('lead_011'), 'CALL', 'OUTBOUND', at('2026-10-16', '17:00'), {
    aiVoice: true,
    userId: 'user_013',
  })
  addComm(LL('lead_032'), 'SMS', 'OUTBOUND', at('2026-10-15', '17:00'), {
    preview: 'Still thinking about buying this year?',
  })
  comms.sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))

  table(
    {
      path: '17-communication/communications.json',
      module: 'Communication',
      entity: 'Communication',
      description:
        'Unified communication timeline (calls, SMS, email) with automatic logging, consent used, block reasons and AI summaries. Channel details are in email-logs / sms-logs / call-logs (1:1).',
      fk: {
        tenantId: 'Tenant^',
        contactId: 'Contact^',
        leadId: 'Lead?^',
        loanId: 'MortgageLoan?',
        transactionId: 'Transaction?',
        userId: 'User?',
        inboxId: 'TeamInbox?',
        templateId: 'CommunicationTemplate?',
        aiDraftId: 'AiDraft?',
        sequenceEnrollmentId: 'SequenceEnrollment?',
        consentRecordId: 'ConsentRecord?',
      },
      enums: {
        channel: ['EMAIL', 'SMS', 'CALL'],
        direction: ['INBOUND', 'OUTBOUND'],
        status: [
          'DELIVERED',
          'RECEIVED',
          'COMPLETED',
          'NO_ANSWER',
          'BLOCKED',
          'FAILED',
          'BOUNCED',
          'SCHEDULED',
        ],
        blockReason: [
          'NO_VALID_CONSENT',
          'FEDERAL_DNC',
          'INTERNAL_DNC',
          'STATE_DNC',
          'NO_EMAIL_ADDRESS',
          'INVALID_PHONE',
          null,
        ],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '2.4 Communication timeline',
        '2.4 Automatic logging of calls + emails',
        '1.6 Communication Channel Archive',
      ],
    },
    comms,
  )
  table(
    {
      path: '17-communication/email-logs.json',
      module: 'Communication',
      entity: 'EmailLog',
      description: 'Email channel detail with open/click/bounce tracking.',
      fk: { communicationId: 'Communication1^', tenantId: 'Tenant' },
      sourceType: 'PDF',
      pdfRefs: ['2.4 Email (1:1 + templates + drip)', '9.2 Open / click / reply tracking'],
    },
    emails.map((e, i) => ({ id: `email_log_${String(i + 1).padStart(3, '0')}`, ...e })),
  )
  table(
    {
      path: '17-communication/sms-logs.json',
      module: 'Communication',
      entity: 'SmsLog',
      description: 'SMS channel detail with segments and credits consumed (feeds the usage wallet).',
      fk: { communicationId: 'Communication1^', tenantId: 'Tenant' },
      sourceType: 'PDF',
      pdfRefs: ['2.4 SMS (1:1 + templates + sequences)', '1.5 Consumption Ledger'],
    },
    smss.map((e, i) => ({ id: `sms_log_${String(i + 1).padStart(3, '0')}`, ...e })),
  )
  table(
    {
      path: '17-communication/call-logs.json',
      module: 'Communication',
      entity: 'CallLog',
      description:
        'Call detail (click-to-call / VoIP / AI voice) with disposition, billed minutes, recording + disclosure and AI summary log.',
      fk: {
        communicationId: 'Communication1^',
        tenantId: 'Tenant',
        recordingConsentRecordId: 'ConsentRecord?',
        voicemailTemplateId: 'CommunicationTemplate?',
        aiExecutionLogId: 'AiExecutionLog?',
      },
      enums: { disposition: ['CONNECTED', 'VOICEMAIL', 'NO_ANSWER', 'NOT_PLACED'] },
      sourceType: 'PDF',
      pdfRefs: [
        '2.4 Web phone / click-to-call / VoIP',
        '4.9 Call recording disclosure automation',
        '1.2 Tier A recordings',
      ],
    },
    calls.map((e, i) => ({ id: `call_log_${String(i + 1).padStart(3, '0')}`, ...e })),
  )

  // ---------------- sequences ----------------
  const seqDefs = [
    [
      'tenant_001',
      'New mortgage lead - 7 day multi-touch',
      [
        ['CALL', 0],
        ['SMS', 0.1],
        ['EMAIL', 24],
        ['CALL', 72],
        ['EMAIL', 168],
      ],
    ],
    [
      'tenant_002',
      'Buyer nurture - 14 day',
      [
        ['SMS', 0],
        ['EMAIL', 48],
        ['CALL', 120],
        ['EMAIL', 336],
      ],
    ],
    [
      'tenant_001',
      'Post-close long-term follow-up',
      [
        ['EMAIL', 720],
        ['CALL', 4320],
        ['EMAIL', 8760],
      ],
    ],
    [
      'tenant_002',
      'Past client nurture',
      [
        ['EMAIL', 24],
        ['SMS', 2160],
        ['EMAIL', 8760],
      ],
    ],
    [
      'tenant_003',
      'Condition reminders',
      [
        ['EMAIL', 0],
        ['SMS', 48],
        ['CALL', 96],
      ],
    ],
  ]
  const seqs = table(
    {
      path: '17-communication/follow-up-sequences.json',
      module: 'Communication',
      entity: 'FollowUpSequence',
      description:
        'Multi-touch follow-up sequences (call / text / email tasks) including post-closing long-term follow-up.',
      fk: { tenantId: 'Tenant^', createdByUserId: 'User' },
      sourceType: 'PDF',
      pdfRefs: [
        '2.3 Follow-up sequences (multi-touch)',
        '2.4 drip/nurture + post-closing + long-term follow-up',
      ],
    },
    seqDefs.map(([tenantId, name, steps], i) => ({
      id: `sequence_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      name,
      stepCount: steps.length,
      isActive: true,
      exitOnReply: true,
      respectsCallWindow: true,
      createdByUserId: { tenant_001: 'user_010', tenant_002: 'user_020', tenant_003: 'user_030' }[tenantId],
      createdAt: at(addDays('2026-02-10', i * 11), '15:00'),
    })),
  )
  const stepRows = []
  seqDefs.forEach(([tenantId, , steps], i) =>
    steps.forEach(([ch, h], k) =>
      stepRows.push({
        sequenceId: seqs[i].id,
        tenantId,
        stepOrder: k + 1,
        channel: ch,
        delayHours: h,
        templateId:
          ch === 'CALL' ? null : T(tenantId, ch, 'SPEED_TO_LEAD') || T(tenantId, 'EMAIL', 'SPEED_TO_LEAD'),
        taskTypeId: ch === 'CALL' ? 'tasktype_follow_up_call' : null,
        createsTask: ch === 'CALL',
      }),
    ),
  )
  table(
    {
      path: '17-communication/sequence-steps.json',
      module: 'Communication',
      entity: 'SequenceStep',
      description: 'Ordered steps of each follow-up sequence; call steps create follow-up call tasks.',
      fk: {
        sequenceId: 'FollowUpSequence^',
        tenantId: 'Tenant',
        templateId: 'CommunicationTemplate?',
        taskTypeId: 'TaskType?',
      },
      enums: { channel: ['CALL', 'SMS', 'EMAIL'] },
      sourceType: 'PDF',
      pdfRefs: ['2.3 Follow-up sequences'],
    },
    stepRows.map((s, i) => ({ id: `sequence_step_${String(i + 1).padStart(3, '0')}`, ...s })),
  )
  const enr = [
    ['sequence_001', 'lead_008', 'ACTIVE', 2, null],
    ['sequence_001', 'lead_009', 'COMPLETED', 5, 'FINISHED'],
    ['sequence_001', 'lead_013', 'ACTIVE', 3, null],
    ['sequence_001', 'lead_014', 'EXITED', 2, 'SMS_OPT_OUT'],
    ['sequence_002', 'lead_029', 'ACTIVE', 1, null],
    ['sequence_002', 'lead_025', 'EXITED', 3, 'REPLIED'],
    ['sequence_003', 'lead_005', 'ACTIVE', 2, null],
    ['sequence_004', 'lead_028', 'ACTIVE', 1, null],
    ['sequence_004', 'lead_041', 'ACTIVE', 2, null],
    ['sequence_005', 'lead_016', 'PAUSED', 2, null],
    ['sequence_001', 'lead_010', 'COMPLETED', 5, 'FINISHED'],
  ]
  const enrollments = table(
    {
      path: '17-communication/sequence-enrollments.json',
      module: 'Communication',
      entity: 'SequenceEnrollment',
      description: 'Lead enrollments in follow-up sequences with progress and exit reason.',
      fk: { sequenceId: 'FollowUpSequence^', leadId: 'Lead^', tenantId: 'Tenant' },
      enums: { status: ['ACTIVE', 'PAUSED', 'COMPLETED', 'EXITED'] },
      sourceType: 'PDF',
      pdfRefs: ['2.3 Follow-up reminders (automatic, no manual tracking required)'],
    },
    enr.map(([sid, lid, status, step, reason], i) => {
      const l = LL(lid)
      return {
        id: `seq_enrollment_${String(i + 1).padStart(3, '0')}`,
        sequenceId: sid,
        leadId: lid,
        tenantId: l.tenantId,
        status,
        currentStep: step,
        enrolledAt: addMinutes(l.createdAt, 2),
        exitReason: reason,
        nextStepAt: status === 'ACTIVE' ? at(addDays('2026-10-20', 1 + (i % 3)), '17:00') : null,
      }
    }),
  )
  // link welcome emails to the enrollment when present
  for (const e of enrollments) {
    const c = comms.find((x) => x.leadId === e.leadId && x.channel === 'EMAIL' && x.direction === 'OUTBOUND')
    if (c) c.sequenceEnrollmentId = e.id
  }

  // ---------------- appointments ----------------
  const apps = [
    ['lead_008', 'CONSULTATION', '2026-10-21T16:00:00Z', 'SCHEDULED', true, null, 'PHONE'],
    ['lead_009', 'STRATEGY_CALL', '2026-10-15T18:00:00Z', 'COMPLETED', true, null, 'PHONE'],
    ['lead_001', 'APPLICATION_REVIEW', '2026-09-08T17:00:00Z', 'COMPLETED', false, null, 'VIDEO'],
    ['lead_004', 'REFINANCE_CHECK', '2026-10-22T18:30:00Z', 'CONFIRMED', false, null, 'VIDEO'],
    ['lead_015', 'REFINANCE_CHECK', '2026-10-23T17:00:00Z', 'SCHEDULED', true, null, 'PHONE'],
    ['lead_002', 'DOC_REVIEW', '2026-10-16T19:00:00Z', 'NO_SHOW', false, null, 'PHONE'],
    ['lead_002', 'DOC_REVIEW', '2026-10-21T19:00:00Z', 'SCHEDULED', true, 6, 'PHONE'],
    ['lead_020', 'CONSULTATION', '2026-10-16T15:00:00Z', 'COMPLETED', false, null, 'IN_PERSON'],
    ['lead_030', 'CONSULTATION', '2026-10-22T22:00:00Z', 'CONFIRMED', true, null, 'IN_PERSON'],
    ['lead_029', 'STRATEGY_CALL', '2026-10-20T20:00:00Z', 'SCHEDULED', true, null, 'PHONE'],
    ['lead_025', 'DOC_REVIEW', '2026-10-19T19:30:00Z', 'COMPLETED', false, null, 'VIDEO'],
    ['lead_035', 'CONSULTATION', '2026-09-25T18:00:00Z', 'COMPLETED', false, null, 'IN_PERSON'],
    ['lead_043', 'APPLICATION_REVIEW', '2026-10-08T21:00:00Z', 'COMPLETED', false, null, 'VIDEO'],
    ['lead_036', 'CONSULTATION', '2026-10-24T17:00:00Z', 'SCHEDULED', true, null, 'PHONE'],
    ['lead_038', 'CONSULTATION', '2026-10-14T18:00:00Z', 'COMPLETED', false, null, 'PHONE'],
    ['lead_013', 'CONSULTATION', '2026-10-19T17:00:00Z', 'CANCELLED', false, null, 'PHONE'],
  ]
  table(
    {
      path: '17-communication/appointments.json',
      module: 'Communication',
      entity: 'Appointment',
      description:
        'Appointments (consultation, strategy call, application review, refinance check, doc review) incl. AI-suggested ones, reminders, calendar sync and failed-appointment reschedule chain.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead^',
        contactId: 'Contact',
        userId: 'User^',
        rescheduledFromAppointmentId: 'Appointment?',
      },
      enums: {
        appointmentType: [
          'CONSULTATION',
          'STRATEGY_CALL',
          'APPLICATION_REVIEW',
          'REFINANCE_CHECK',
          'DOC_REVIEW',
        ],
        status: ['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'RESCHEDULED', 'CANCELLED'],
        channel: ['PHONE', 'VIDEO', 'IN_PERSON'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '4.3 Appointment types (Mortgage)',
        '4.4 AI Appointments & Scheduling (Realtor)',
        '2.5 Calendar sync',
      ],
    },
    apps.map(([lid, type, start, status, ai, from, ch], i) => {
      const l = LL(lid)
      return {
        id: `appointment_${String(i + 1).padStart(3, '0')}`,
        tenantId: l.tenantId,
        leadId: lid,
        contactId: l.contactId,
        userId: l.primaryAgentUserId,
        appointmentType: type,
        channel: ch,
        scheduledStart: start,
        scheduledEnd: addMinutes(start, 30),
        status,
        suggestedByAi: ai,
        rescheduledFromAppointmentId: from ? `appointment_${String(from).padStart(3, '0')}` : null,
        reminderChannels: ['SMS', 'EMAIL'],
        reminderSentAt:
          status !== 'CANCELLED' && addHours(start, -24) <= SNAPSHOT ? addHours(start, -24) : null,
        calendarProvider: i % 2 ? 'GOOGLE' : 'OUTLOOK',
        calendarEventRef: `mock-cal-${i + 1}`,
        createdAt: (() => {
          let c = addHours(start, -48 - i)
          if (c > SNAPSHOT) c = addHours(SNAPSHOT, -(i + 2))
          if (c < l.createdAt) c = addHours(l.createdAt, 1)
          return c
        })(),
      }
    }),
  )
  task({
    tenantId: 'tenant_001',
    title: 'Reschedule missed doc review - Kevin Alvarez',
    taskTypeId: 'tasktype_follow_up_call',
    origin: 'AI_GENERATED',
    status: 'COMPLETED',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-17', '18:00'),
    assignedUserId: 'user_012',
    assignedTeamId: 'team_002',
    createdBy: 'AI',
    relatedModule: 'MORTGAGE',
    relatedEntityType: 'APPOINTMENT',
    relatedEntityId: 'appointment_006',
    createdAt: at('2026-10-16', '19:35'),
    completedAt: at('2026-10-17', '15:10'),
    completedVia: 'FEATURE',
  })

  // ---------------- lead activities (timeline) ----------------
  const acts = []
  for (const c of comms)
    if (c.leadId)
      acts.push({
        leadId: c.leadId,
        tenantId: c.tenantId,
        activityType: c.channel,
        sourceEntityType: 'COMMUNICATION',
        sourceEntityId: c.id,
        actorUserId: c.userId,
        summary: `${c.direction === 'INBOUND' ? 'Inbound' : 'Outbound'} ${c.channel.toLowerCase()} - ${c.status.toLowerCase()}`,
        occurredAt: c.occurredAt,
      })
  for (const h of all('StageHistory'))
    acts.push({
      leadId: h.leadId,
      tenantId: h.tenantId,
      activityType: 'STAGE_CHANGE',
      sourceEntityType: 'PIPELINE_STAGE',
      sourceEntityId: h.toStageId,
      actorUserId: h.changedByUserId,
      summary: h.fromStageId ? 'Stage changed' : 'Entered pipeline',
      occurredAt: h.changedAt,
    })
  for (const a of all('Appointment'))
    acts.push({
      leadId: a.leadId,
      tenantId: a.tenantId,
      activityType: 'APPOINTMENT',
      sourceEntityType: 'APPOINTMENT',
      sourceEntityId: a.id,
      actorUserId: a.userId,
      summary: `${a.appointmentType.replace(/_/g, ' ').toLowerCase()} ${a.status.toLowerCase()}`,
      occurredAt: a.status === 'COMPLETED' || a.status === 'NO_SHOW' ? a.scheduledStart : a.createdAt,
    })
  for (const as of all('LeadAssignment'))
    acts.push({
      leadId: as.leadId,
      tenantId: as.tenantId,
      activityType: 'ASSIGNMENT',
      sourceEntityType: 'USER',
      sourceEntityId: as.toUserId,
      actorUserId: as.assignedByUserId,
      summary: `Assigned via ${as.method.toLowerCase().replace(/_/g, ' ')}`,
      occurredAt: as.assignedAt,
    })
  ;[
    [
      'lead_010',
      'user_012',
      'Client waiting on bonus before refinancing; revisit in Q1.',
      '2026-09-03T18:00:00Z',
    ],
    [
      'lead_007',
      'user_012',
      'Needs 2 years business returns; referred SBA question to broker partner.',
      '2026-10-03T16:10:00Z',
    ],
    ['lead_027', 'user_021', 'Seller open to price reduction after 30 days.', '2026-10-10T17:00:00Z'],
    [
      'lead_044',
      'user_022',
      'Renter applying with roommate; needs pet-friendly unit.',
      '2026-10-13T16:00:00Z',
    ],
  ].forEach(([lid, uid, s, w]) =>
    acts.push({
      leadId: lid,
      tenantId: LL(lid).tenantId,
      activityType: 'NOTE',
      sourceEntityType: null,
      sourceEntityId: null,
      actorUserId: uid,
      summary: s,
      occurredAt: w,
    }),
  )
  acts.sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : 0))
  table(
    {
      path: '05-lead-management/lead-activities.json',
      module: 'Lead Management',
      entity: 'LeadActivity',
      description:
        'Lead timeline aggregated from communications, stage changes, appointments, assignments and notes (each linked to its source record).',
      fk: { leadId: 'Lead^', tenantId: 'Tenant', actorUserId: 'User?' },
      poly: [{ type: 'sourceEntityType', id: 'sourceEntityId', nullable: true }],
      enums: { activityType: ['CALL', 'SMS', 'EMAIL', 'STAGE_CHANGE', 'APPOINTMENT', 'ASSIGNMENT', 'NOTE'] },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['2.4 Communication timeline (centralized conversation history)', '1.6 User Action Logs'],
    },
    acts.map((a, i) => ({ id: `lead_activity_${String(i + 1).padStart(4, '0')}`, ...a })),
  )

  // update lead rollups
  for (const l of leads) {
    const out = comms.filter(
      (c) =>
        c.leadId === l.id &&
        c.direction === 'OUTBOUND' &&
        ['DELIVERED', 'COMPLETED', 'NO_ANSWER'].includes(c.status),
    )
    l.lastContactedAt = out.length ? out[out.length - 1].occurredAt : null
    l.firstResponseMinutes = out.length
      ? Math.round((new Date(out[0].occurredAt) - new Date(l.createdAt)) / 60000)
      : null
    const nextApp = all('Appointment')
      .filter((a) => a.leadId === l.id && ['SCHEDULED', 'CONFIRMED'].includes(a.status))
      .sort((a, b) => (a.scheduledStart < b.scheduledStart ? -1 : 1))[0]
    l.nextFollowUpAt = nextApp
      ? nextApp.scheduledStart
      : ['NEW', 'CONTACTED', 'QUALIFIED', 'APPOINTMENT_SET', 'NURTURE'].includes(l.status)
        ? at(addDays('2026-10-20', 1 + (Number(l.id.slice(-2)) % 4)), '17:00')
        : null
    const mine = acts.filter((a) => a.leadId === l.id)
    l.updatedAt = mine.length ? mine[mine.length - 1].occurredAt : l.createdAt
  }
  void phone
}
