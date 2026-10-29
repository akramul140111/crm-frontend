// Module 18: AI intelligence & automation records + the AI transparency log
import {
  table,
  all,
  collect,
  nextId,
  at,
  addDays,
  addMinutes,
  addHours,
  SNAPSHOT,
  daysBetween,
  r2,
} from '../lib/ctx.mjs'
import { aiLog, task } from '../lib/collectors.mjs'
import { effectiveConsent } from './m19a-consent.mjs'
import { portalAccountByContact } from './m14-portals.mjs'

export function run() {
  const leads = all('Lead')
  const stages = all('PipelineStage')
  const comms = all('Communication')
  const L = (id) => leads.find((l) => l.id === id)
  const teamOf = (uid) => all('User').find((u) => u.id === uid).primaryTeamId

  table(
    {
      path: '18-ai-features/ai-models.json',
      module: 'AI Features',
      entity: 'AiModel',
      description:
        'Predictive / generative model registry governed exclusively by the Super Admin (train, test, deploy) using the Behavioral Data Workspace.',
      fk: { trainedByUserId: 'User^', deployedByUserId: 'User?' },
      enums: {
        status: ['TRAINING', 'TESTING', 'DEPLOYED', 'RETIRED'],
        purpose: [
          'LEAD_SCORING',
          'CONVERSION_PREDICTION',
          'DOCUMENT_INTELLIGENCE',
          'LENDER_RANKING',
          'SUMMARIZATION_DRAFTING',
          'CHANNEL_ORCHESTRATION',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: ['1.2 Tier A - AI Model & Predictive Governance', '1.2 Tier A - Behavioral Data Workspace'],
    },
    [
      ['ai_model_001', 'Lead qualification scorer', 'LEAD_SCORING', '3.1', 'DEPLOYED', { auc: 0.84 }],
      [
        'ai_model_002',
        'Conversion predictor 7/30/90',
        'CONVERSION_PREDICTION',
        '2.0',
        'DEPLOYED',
        { auc: 0.81, brier: 0.14 },
      ],
      [
        'ai_model_003',
        'Mortgage document intelligence (OCR + NLP)',
        'DOCUMENT_INTELLIGENCE',
        '1.6',
        'DEPLOYED',
        { classificationAccuracy: 0.96 },
      ],
      ['ai_model_004', 'Lender performance ranker', 'LENDER_RANKING', '1.0', 'DEPLOYED', { ndcg: 0.77 }],
      [
        'ai_model_005',
        'Conversation summarizer & drafting assistant',
        'SUMMARIZATION_DRAFTING',
        '2.2',
        'DEPLOYED',
        { humanApprovalRate: 0.88 },
      ],
      [
        'ai_model_006',
        'Multi-channel orchestrator',
        'CHANNEL_ORCHESTRATION',
        '0.9',
        'TESTING',
        { upliftVsRules: 0.06 },
      ],
      [
        'ai_model_007',
        'Conversion predictor 7/30/90 (candidate)',
        'CONVERSION_PREDICTION',
        '3.0-rc1',
        'TRAINING',
        { auc: null },
      ],
    ].map(([id, name, purpose, version, status, metrics], i) => ({
      id,
      name,
      purpose,
      version,
      status,
      metrics,
      trainingDatasetRef: `behavioral-data-workspace://mock/${id}`,
      trainedByUserId: 'user_001',
      deployedByUserId: status === 'DEPLOYED' ? 'user_001' : null,
      deployedAt: status === 'DEPLOYED' ? at(addDays('2026-03-01', i * 20), '16:00') : null,
      governance: {
        hitlRequiredForOutreach: true,
        blocksRateQuotes: true,
        blocksUnderwritingDecisions: true,
        blocksLegalAdvice: true,
      },
    })),
  )

  // conversion predictions
  const open = leads.filter((l) => l.outcome === 'OPEN' && !['DEAD', 'MERGED'].includes(l.status))
  table(
    {
      path: '18-ai-features/ai-conversion-predictions.json',
      module: 'AI Features',
      entity: 'AiConversionPrediction',
      description:
        'AI conversion prediction for 7 / 30 / 90-day windows per open lead (monotonic: p7 <= p30 <= p90) with top factors.',
      fk: { leadId: 'Lead^', tenantId: 'Tenant', modelId: 'AiModel^', aiExecutionLogId: 'AiExecutionLog^' },
      sourceType: 'PDF',
      pdfRefs: ['4.1 Conversion prediction (7 / 30 / 90-day windows)', '4.6 E Predict conversion likelihood'],
    },
    open.map((l, i) => {
      const st = stages.find((s) => s.id === l.stageId)
      const base =
        (st.probabilityPercent / 100) * 0.6 + ({ HOT: 0.3, WARM: 0.18, COLD: 0.06 }[l.temperature] || 0.02)
      const p90 = r2(Math.min(0.97, base + 0.1))
      const p30 = r2(Math.min(p90, base))
      const p7 = r2(Math.min(p30, base * 0.45))
      const when = at('2026-10-20', '06:00')
      const logId = aiLog({
        tenantId: l.tenantId,
        feature: 'AI_CONVERSION_PREDICTION',
        modelId: 'ai_model_002',
        entityType: 'LEAD',
        entityId: l.id,
        decisionType: 'CONVERSION_PREDICTION',
        inputs: `stage=${st.name}; temperature=${l.temperature}; responses=${comms.filter((c) => c.leadId === l.id && c.direction === 'INBOUND').length}`,
        reasoning: 'Gradient-boosted model over engagement, stage and loan-requirement features.',
        output: `p7=${p7} p30=${p30} p90=${p90}`,
        createdAt: when,
        tokens: 0,
      })
      return {
        id: `ai_prediction_${String(i + 1).padStart(3, '0')}`,
        leadId: l.id,
        tenantId: l.tenantId,
        modelId: 'ai_model_002',
        probability7Day: p7,
        probability30Day: p30,
        probability90Day: p90,
        topFactors: [
          l.temperature === 'HOT' ? 'Responded within 1 hour' : 'Low recent engagement',
          `Stage: ${st.name}`,
          l.vertical === 'MORTGAGE' ? 'Loan requirements complete' : 'Showing activity',
        ],
        preferredChannelDetected: ['SMS', 'EMAIL', 'CALL'][i % 3],
        predictedAt: when,
        aiExecutionLogId: logId,
      }
    }),
  )

  // insights
  const ins = [
    [
      'tenant_002',
      'INTEREST_SIGNAL',
      'BUYER',
      'buyer_002',
      'High interest: 3301 Blue Spruce Avenue',
      'Repeat visits (6 views, 2 showings) and calculator use in the last 10 days.',
      'HIGH',
      'ACTED',
      'user_022',
    ],
    [
      'tenant_002',
      'INTEREST_SIGNAL',
      'BUYER',
      'buyer_005',
      'Interest in 77 Juniper Ridge Court',
      'Saved listing and requested a showing; feedback notes a main-floor bedroom requirement.',
      'MEDIUM',
      'VIEWED',
      'user_021',
    ],
    [
      'tenant_002',
      'BUYER_PREFERENCE_SUMMARY',
      'LISTING',
      'listing_002',
      'Buyer feedback summary for seller',
      'Buyers like layout and lot; 2 of 3 feel price is high versus comps; dated finishes noted.',
      'MEDIUM',
      'VIEWED',
      'user_021',
    ],
    [
      'tenant_004',
      'BUYER_PREFERENCE_SUMMARY',
      'LISTING',
      'listing_011',
      'Buyer feedback summary for seller',
      'Kitchen condition is the main objection; one active offer under review.',
      'MEDIUM',
      'NEW',
      'user_042',
    ],
    [
      'tenant_001',
      'PRE_APPOINTMENT_SUMMARY',
      'APPOINTMENT',
      'appointment_001',
      'Before your consultation with Jasmine Wright',
      'LendingTree purchase lead (~$340k), duplicate record merged; SMS consent still pending - use email/phone per consent.',
      'LOW',
      'NEW',
      'user_013',
    ],
    [
      'tenant_001',
      'PRE_APPOINTMENT_SUMMARY',
      'APPOINTMENT',
      'appointment_004',
      'Before your refinance check with Robert Chen',
      'HELOC pre-qual: CLTV 64%, DTI 27%; compare HELOC vs cash-out scenarios.',
      'LOW',
      'NEW',
      'user_013',
    ],
    [
      'tenant_001',
      'PRE_APPOINTMENT_SUMMARY',
      'APPOINTMENT',
      'appointment_005',
      'Before your refinance check with Angela Foster',
      'Closed Aug 2026; post-close refi check-in flagged interest in rate review.',
      'LOW',
      'NEW',
      'user_012',
    ],
    [
      'tenant_002',
      'PRE_APPOINTMENT_SUMMARY',
      'APPOINTMENT',
      'appointment_010',
      'Before your strategy call with Sophie Larsen',
      'Requested a showing at 77 Juniper Ridge via widget; budget ~$470k.',
      'LOW',
      'NEW',
      'user_022',
    ],
    [
      'tenant_002',
      'PRE_APPOINTMENT_SUMMARY',
      'APPOINTMENT',
      'appointment_009',
      'Before your listing consultation with Raymond Cho',
      'Texted HOME keyword; neighborhood comps suggest $440k-$470k.',
      'LOW',
      'NEW',
      'user_021',
    ],
    [
      'tenant_003',
      'DEAL_AT_RISK',
      'MORTGAGE_LOAN',
      'loan_009',
      'Deal at risk: Yvonne Carter',
      'Suspended with high-severity fraud alerts and VOE mismatch; closing date in 25 days.',
      'HIGH',
      'VIEWED',
      'user_031',
    ],
    [
      'tenant_004',
      'DEAL_AT_RISK',
      'TRANSACTION',
      'transaction_005',
      'Deal at risk: 934 Maple Grove',
      'Appraisal deadline missed; financing contingency due in 5 days.',
      'HIGH',
      'ACTED',
      'user_042',
    ],
    [
      'tenant_001',
      'DEAL_AT_RISK',
      'MORTGAGE_LOAN',
      'loan_002',
      'Deal at risk: Kevin Alvarez',
      'Doc review no-show and 2 open conditions with closing on 10/30.',
      'MEDIUM',
      'ACTED',
      'user_012',
    ],
    [
      'tenant_001',
      'FILE_COMPLETENESS',
      'MORTGAGE_LOAN',
      'loan_001',
      'File completeness 70%',
      'Outstanding: updated pay stub review, co-borrower bank statement.',
      'MEDIUM',
      'VIEWED',
      'user_014',
    ],
    [
      'tenant_001',
      'REFINANCE_OPPORTUNITY',
      'MORTGAGE_LOAN',
      'loan_005',
      'Refinance opportunity',
      'Borrower note rate is above the current illustrative market average; recommend "Call now".',
      'MEDIUM',
      'ACTED',
      'user_012',
    ],
    [
      'tenant_003',
      'REFINANCE_OPPORTUNITY',
      'MORTGAGE_LOAN',
      'loan_011',
      'Cross-sell: HELOC interest',
      'Borrower asked about renovation financing during post-close survey.',
      'LOW',
      'NEW',
      'user_031',
    ],
    [
      'tenant_001',
      'INTENT_DETECTED',
      'LEAD',
      'lead_009',
      'Intent: rate shopping',
      'Compared offers from 3 lenders in SMS replies.',
      'LOW',
      'VIEWED',
      'user_012',
    ],
    [
      'tenant_002',
      'HOT_LEAD',
      'LEAD',
      'lead_029',
      'Hot buyer: Sophie Larsen',
      'Widget showing request within 2 hours of first site visit.',
      'HIGH',
      'NEW',
      'user_022',
    ],
  ]
  table(
    {
      path: '18-ai-features/ai-insights.json',
      module: 'AI Features',
      entity: 'AiInsight',
      description:
        'AI insights: interest signals, buyer preference summaries, pre-appointment summary reports, deals at risk, file completeness, refinance/cross-sell opportunities, intent detection.',
      fk: {
        tenantId: 'Tenant^',
        targetUserId: 'User',
        modelId: 'AiModel',
        aiExecutionLogId: 'AiExecutionLog^',
      },
      poly: [{ type: 'entityType', id: 'entityId' }],
      enums: {
        insightType: [
          'INTEREST_SIGNAL',
          'BUYER_PREFERENCE_SUMMARY',
          'PRE_APPOINTMENT_SUMMARY',
          'DEAL_AT_RISK',
          'FILE_COMPLETENESS',
          'REFINANCE_OPPORTUNITY',
          'INTENT_DETECTED',
          'HOT_LEAD',
        ],
        severity: ['LOW', 'MEDIUM', 'HIGH'],
        status: ['NEW', 'VIEWED', 'ACTED', 'DISMISSED'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '4.3 Summary report before appointment',
        '4.4 Behavioral tracking / engagement',
        '6.3 2.3 AI-generated insights for agent',
        '6.3 3.2 AI summarization of buyer preferences',
        '7.1 Deals at risk',
        '4.6 E refinance and cross-sell',
      ],
    },
    ins.map(([tenantId, type, et, eid, title, summary, sev, status, uid], i) => {
      const when = at(addDays('2026-10-20', -(i % 5)), '06:30')
      const model =
        type === 'FILE_COMPLETENESS'
          ? 'ai_model_003'
          : ['PRE_APPOINTMENT_SUMMARY', 'BUYER_PREFERENCE_SUMMARY'].includes(type)
            ? 'ai_model_005'
            : 'ai_model_001'
      return {
        id: `ai_insight_${String(i + 1).padStart(3, '0')}`,
        tenantId,
        insightType: type,
        entityType: et,
        entityId: eid,
        targetUserId: uid,
        title,
        summary,
        severity: sev,
        status,
        modelId: model,
        aiExecutionLogId: aiLog({
          tenantId,
          feature: `AI_${type}`,
          modelId: model,
          entityType: et,
          entityId: eid,
          decisionType: type,
          inputs: 'CRM activity, communications and pipeline data',
          reasoning: summary,
          output: title,
          createdAt: when,
          tokens: 900,
        }),
        generatedAt: when,
      }
    }),
  )

  // suggestions
  const tk1 = task({
    tenantId: 'tenant_001',
    title: 'Call now: Jasmine Wright (AI next best action)',
    taskTypeId: 'tasktype_follow_up_call',
    origin: 'AI_GENERATED',
    status: 'COMPLETED',
    priorityLabel: 'URGENT',
    dueAt: at('2026-10-19', '17:10'),
    assignedUserId: 'user_013',
    assignedTeamId: 'team_002',
    createdBy: 'AI',
    relatedModule: 'LEADS',
    relatedEntityType: 'LEAD',
    relatedEntityId: 'lead_008',
    createdAt: at('2026-10-19', '13:02'),
    completedAt: at('2026-10-19', '17:05'),
    completedVia: 'FEATURE',
  })
  const tk2 = task({
    tenantId: 'tenant_001',
    title: 'Remind Michael Turner to upload current pay stub',
    taskTypeId: 'tasktype_document_collection',
    origin: 'AI_GENERATED',
    status: 'COMPLETED',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-18', '20:00'),
    assignedUserId: 'user_015',
    assignedTeamId: 'team_002',
    createdBy: 'AI',
    relatedModule: 'MORTGAGE',
    relatedEntityType: 'MORTGAGE_LOAN',
    relatedEntityId: 'loan_001',
    createdAt: at('2026-10-17', '15:30'),
    completedAt: at('2026-10-18', '16:00'),
  })
  const tk3 = task({
    tenantId: 'tenant_001',
    title: 'Call now: refinance check-in with Angela Foster',
    taskTypeId: 'tasktype_follow_up_call',
    origin: 'AI_GENERATED',
    status: 'COMPLETED',
    priorityLabel: 'HIGH',
    dueAt: at('2026-10-14', '18:00'),
    assignedUserId: 'user_012',
    assignedTeamId: 'team_002',
    createdBy: 'AI',
    relatedModule: 'MORTGAGE',
    relatedEntityType: 'MORTGAGE_LOAN',
    relatedEntityId: 'loan_005',
    createdAt: at('2026-10-13', '06:30'),
    completedAt: at('2026-10-14', '17:00'),
  })
  const tk4 = task({
    tenantId: 'tenant_002',
    title: 'Call Sophie Larsen within 5 minutes (hot widget lead)',
    taskTypeId: 'tasktype_follow_up_call',
    origin: 'AI_GENERATED',
    status: 'COMPLETED',
    priorityLabel: 'URGENT',
    dueAt: at('2026-10-19', '17:10'),
    assignedUserId: 'user_022',
    assignedTeamId: 'team_004',
    createdBy: 'AI',
    relatedModule: 'LEADS',
    relatedEntityType: 'LEAD',
    relatedEntityId: 'lead_029',
    createdAt: at('2026-10-19', '14:06'),
    completedAt: at('2026-10-19', '17:05'),
  })
  const rescheduleTask = all('Appointment') && null
  void rescheduleTask
  const sug = [
    [
      'tenant_001',
      'NEXT_BEST_ACTION',
      'LEAD',
      'lead_008',
      'user_013',
      'Call now - lead viewed rates page twice in last hour',
      'ACCEPTED',
      tk1.id,
    ],
    [
      'tenant_001',
      'TASK',
      'MORTGAGE_LOAN',
      'loan_001',
      'user_015',
      'Send pay stub reminder (from call analysis)',
      'ACCEPTED',
      tk2.id,
    ],
    [
      'tenant_001',
      'NEXT_BEST_ACTION',
      'MORTGAGE_LOAN',
      'loan_005',
      'user_012',
      'Refinance alert - Call now',
      'ACCEPTED',
      tk3.id,
    ],
    [
      'tenant_002',
      'NEXT_BEST_ACTION',
      'LEAD',
      'lead_029',
      'user_022',
      'Call within 5 minutes',
      'ACCEPTED',
      tk4.id,
    ],
    [
      'tenant_001',
      'LENDER_LIST',
      'MORTGAGE_LOAN',
      'loan_004',
      'user_013',
      'Suggested lenders: Meridian Home Funding (HELOC Flex)',
      'PENDING',
      null,
    ],
    [
      'tenant_001',
      'LENDER_LIST',
      'MORTGAGE_LOAN',
      'loan_001',
      'user_014',
      'Suggested lenders: Meridian, Evergreen, Atlas (Northgate removed by processor)',
      'OVERRIDDEN',
      null,
    ],
    [
      'tenant_001',
      'DEAL_IMPROVEMENT',
      'MORTGAGE_LOAN',
      'loan_006',
      'user_013',
      'Pay down $1,200/mo revolving debt or reduce loan amount to reach 45% DTI',
      'REJECTED',
      null,
    ],
    [
      'tenant_001',
      'DOC_CHECKLIST',
      'MORTGAGE_LOAN',
      'loan_001',
      'user_014',
      'Remove 2024 tax return requirement (W-2 borrower)',
      'ACCEPTED',
      null,
    ],
    [
      'tenant_002',
      'VENDOR',
      'TRANSACTION',
      'transaction_001',
      'user_022',
      'Suggest Swift Move Co for closing week',
      'PENDING',
      null,
    ],
    [
      'tenant_001',
      'CHANNEL',
      'LEAD',
      'lead_009',
      'user_012',
      'Customer prefers SMS - switch follow-ups to text',
      'ACCEPTED',
      null,
    ],
    [
      'tenant_001',
      'RESCHEDULE',
      'APPOINTMENT',
      'appointment_006',
      'user_012',
      'Missed doc review - offer Tue/Wed slots',
      'ACCEPTED',
      null,
    ],
    [
      'tenant_002',
      'NEXT_BEST_ACTION',
      'BUYER',
      'buyer_002',
      'user_022',
      'Prepare offer on 3301 Blue Spruce (high interest)',
      'ACCEPTED',
      null,
    ],
    [
      'tenant_003',
      'NEXT_BEST_ACTION',
      'LEAD',
      'lead_020',
      'user_031',
      'Submit pre-qualification to processing',
      'PENDING',
      null,
    ],
    [
      'tenant_003',
      'TASK',
      'MORTGAGE_LOAN',
      'loan_008',
      'user_032',
      'Request VOD from borrower bank (missing verification)',
      'ACCEPTED',
      null,
    ],
    [
      'tenant_002',
      'NEXT_BEST_ACTION',
      'LEAD',
      'lead_027',
      'user_021',
      'Recommend price review after 30 days on market',
      'PENDING',
      null,
    ],
    [
      null,
      'PLAN_UPGRADE',
      'TENANT',
      'tenant_004',
      'user_004',
      'Usage at 92% of Gold SMS allocation for 3 months - suggest Platinum',
      'PENDING',
      null,
    ],
    [
      null,
      'PLAN_UPGRADE',
      'TENANT',
      'tenant_006',
      'user_005',
      'Downgraded tenant still opening read-only e-sign records - suggest re-upgrade to Gold',
      'EXPIRED',
      null,
    ],
    [
      'tenant_004',
      'NEXT_BEST_ACTION',
      'LEAD',
      'lead_043',
      'user_041',
      'Buyer is pre-approved - share condo financing checklist with agent',
      'PENDING',
      null,
    ],
  ]
  const resched = all('Appointment').find((a) => a.id === 'appointment_007')
  void resched
  table(
    {
      path: '18-ai-features/ai-suggestions.json',
      module: 'AI Features',
      entity: 'AiSuggestion',
      description:
        'AI recommendations (next best action, task suggestions, lender lists, doc checklist changes, deal improvements, vendor, channel, reschedule, plan upgrade) with human accept/override outcome.',
      fk: {
        tenantId: 'Tenant?',
        targetUserId: 'User^',
        resultingTaskId: 'Task?',
        aiExecutionLogId: 'AiExecutionLog^',
      },
      poly: [{ type: 'entityType', id: 'entityId' }],
      enums: {
        suggestionType: [
          'NEXT_BEST_ACTION',
          'TASK',
          'LENDER_LIST',
          'DEAL_IMPROVEMENT',
          'DOC_CHECKLIST',
          'VENDOR',
          'CHANNEL',
          'RESCHEDULE',
          'PLAN_UPGRADE',
        ],
        status: ['PENDING', 'ACCEPTED', 'REJECTED', 'OVERRIDDEN', 'EXPIRED'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '4.3 Analysis communication record and suggest task trigger',
        '4.5 A AI suggest Lenders',
        '4.6 E Recommend next best action',
        '4.6 F Auto-suggest tasks',
        '1.2 Tier A Suggest pricing upgrades',
        '3.4 AI suggestions based on transaction stage',
      ],
    },
    sug.map(([tenantId, type, et, eid, uid, text, status, taskId], i) => {
      const when = at(addDays('2026-10-19', -(i % 6)), '06:45')
      return {
        id: `ai_suggestion_${String(i + 1).padStart(3, '0')}`,
        tenantId,
        suggestionType: type,
        entityType: et,
        entityId: eid,
        targetUserId: uid,
        suggestion: text,
        status,
        resultingTaskId: taskId,
        respondedByUserId: ['ACCEPTED', 'REJECTED', 'OVERRIDDEN'].includes(status) ? uid : null,
        respondedAt: ['ACCEPTED', 'REJECTED', 'OVERRIDDEN'].includes(status) ? addHours(when, 2) : null,
        aiExecutionLogId: aiLog({
          tenantId,
          feature: `AI_SUGGESTION_${type}`,
          modelId: type === 'PLAN_UPGRADE' ? null : 'ai_model_001',
          entityType: et,
          entityId: eid,
          decisionType: type,
          inputs: 'Activity log, communications, pipeline position',
          reasoning: text,
          output: type,
          createdAt: when,
          tokens: 700,
        }),
        createdAt: when,
      }
    }),
  )

  // drafts (HITL)
  const firstOut = (lid, ch) =>
    comms.find(
      (c) =>
        c.leadId === lid &&
        c.channel === ch &&
        c.direction === 'OUTBOUND' &&
        ['DELIVERED', 'COMPLETED'].includes(c.status),
    )
  const drafts = [
    [
      'lead_029',
      'SMS',
      'user_022',
      'Hi Sophie! Saw your showing request for 77 Juniper Ridge - would Tuesday at 4pm work?',
      'PENDING_REVIEW',
      null,
      [],
    ],
    [
      'lead_009',
      'SMS',
      'user_012',
      'Hi Carlos, rates moved today - I can lock you at 5.99% if you sign tonight.',
      'BLOCKED_GUARDRAIL',
      null,
      ['RATE_QUOTE_DETECTED', 'URGENCY_PRESSURE'],
    ],
    [
      'lead_009',
      'SMS',
      'user_012',
      'Hi Carlos, the market moved today. Want to book 15 minutes to review your options?',
      'APPROVED',
      'SMS',
      [],
    ],
    [
      'lead_002',
      'EMAIL',
      'user_012',
      'Hi Kevin, we still need a short letter explaining the $8,500 deposit. Here is a simple template...',
      'EDITED_AND_APPROVED',
      'EMAIL',
      [],
    ],
    [
      'lead_015',
      'VOICEMAIL_SCRIPT',
      'user_012',
      'Hi Angela, it is Sofia from BluePeak - quick check-in on your annual review. Call me back anytime.',
      'APPROVED',
      null,
      [],
    ],
    [
      'lead_010',
      'EMAIL',
      'user_012',
      'Patricia, you are guaranteed approval if you refinance this month!',
      'REJECTED',
      null,
      ['RISKY_LANGUAGE_GUARANTEE'],
    ],
    [
      'lead_033',
      'SMS',
      'user_022',
      'Hi Hannah, two new condos in Aurora just listed under $360k - want to see them?',
      'APPROVED',
      'SMS',
      [],
    ],
    [
      'lead_027',
      'EMAIL',
      'user_021',
      'Grace, here is the side-by-side of both offers with net proceeds for each.',
      'PENDING_REVIEW',
      null,
      [],
    ],
    [
      'lead_016',
      'EMAIL',
      'user_032',
      'Marcus, underwriting needs a Verification of Deposit for your savings account. You can authorize it in the portal.',
      'APPROVED',
      'EMAIL',
      [],
    ],
    [
      'lead_011',
      'VOICEMAIL_SCRIPT',
      'user_013',
      'Hi Steven, checking back in on your home plans from last year.',
      'PENDING_REVIEW',
      null,
      [],
    ],
  ]
  const draftRows = table(
    {
      path: '18-ai-features/ai-drafts.json',
      module: 'AI Features',
      entity: 'AiDraft',
      description:
        'AI drafting assistant output (SMS / email / voicemail drafts) with mandatory human-in-the-loop review and guardrail flags; approved drafts link to the communication that was sent.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead^',
        contactId: 'Contact',
        draftedForUserId: 'User^',
        reviewedByUserId: 'User?',
        communicationId: 'Communication?',
        aiExecutionLogId: 'AiExecutionLog^',
      },
      enums: {
        channel: ['SMS', 'EMAIL', 'VOICEMAIL_SCRIPT'],
        reviewStatus: ['PENDING_REVIEW', 'APPROVED', 'EDITED_AND_APPROVED', 'REJECTED', 'BLOCKED_GUARDRAIL'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '4.2 AI drafting assistant',
        '1.3 HITL Toggles',
        '1.3 Rate & Underwriting Guardrails',
        '4.5 D Enforce compliant communication',
      ],
    },
    drafts.map(([lid, ch, uid, body, status, sentCh, flags], i) => {
      const l = L(lid)
      const comm = sentCh ? firstOut(lid, sentCh) : null
      const created = comm ? addMinutes(comm.occurredAt, -20) : at(addDays('2026-10-20', -(i % 3)), '14:00')
      const id = `ai_draft_${String(i + 1).padStart(3, '0')}`
      if (comm) comm.aiDraftId = id
      if (flags.length)
        collect('ComplianceCheck', {
          id: nextId('compliance_check'),
          tenantId: l.tenantId,
          checkType: 'RISKY_LANGUAGE',
          entityType: 'AI_DRAFT',
          entityId: id,
          result: status === 'BLOCKED_GUARDRAIL' ? 'BLOCKED' : 'WARNING',
          details: flags.join(', '),
          checkedAt: addMinutes(created, 1),
          overriddenByUserId: null,
        })
      return {
        id,
        tenantId: l.tenantId,
        leadId: lid,
        contactId: l.contactId,
        channel: ch,
        draftedForUserId: uid,
        body,
        hitlRequired: true,
        reviewStatus: status,
        guardrailFlags: flags,
        reviewedByUserId: ['PENDING_REVIEW', 'BLOCKED_GUARDRAIL'].includes(status) ? null : uid,
        reviewedAt: ['PENDING_REVIEW', 'BLOCKED_GUARDRAIL'].includes(status) ? null : addMinutes(created, 12),
        communicationId: comm ? comm.id : null,
        aiExecutionLogId: aiLog({
          tenantId: l.tenantId,
          feature: 'AI_DRAFTING',
          modelId: 'ai_model_005',
          entityType: 'LEAD',
          entityId: lid,
          decisionType: 'DRAFT',
          inputs: 'Conversation memory + template library',
          reasoning: 'Drafted in the contact preferred channel and tone.',
          output: `${ch} draft (${body.length} chars)`,
          status: status === 'BLOCKED_GUARDRAIL' ? 'BLOCKED' : 'SUCCESS',
          hitl: true,
          createdAt: created,
          tokens: 650,
        }),
        createdAt: created,
      }
    }),
  )
  void draftRows

  // AI voice schedules
  const vc = (lid) =>
    comms.find(
      (c) =>
        c.leadId === lid &&
        c.channel === 'CALL' &&
        all('CallLog').find((x) => x.communicationId === c.id)?.isAiVoice,
    )
  const voice = [
    ['lead_009', '2026-10-17T17:00:00Z', 'PRE_APPROVAL', 'APPROVED', 'COMPLETED', 'PASS'],
    ['lead_011', '2026-10-16T17:00:00Z', 'PRE_APPROVAL', 'APPROVED', 'BLOCKED_NO_CONSENT', 'PASS'],
    ['lead_015', '2026-10-22T17:30:00Z', 'PRE_APPROVAL', 'PENDING', 'SCHEDULED', 'PASS'],
    ['lead_013', '2026-10-21T16:00:00Z', 'ON_TIME_APPROVAL', 'PENDING', 'SCHEDULED', 'PASS'],
    ['lead_008', '2026-10-20T11:00:00Z', 'PRE_APPROVAL', 'REJECTED', 'CANCELLED', 'FAIL'],
  ]
  table(
    {
      path: '18-ai-features/ai-voice-call-schedules.json',
      module: 'AI Features',
      entity: 'AiVoiceCallSchedule',
      description:
        'AI call schedule shown to the CRM user in advance; requires pre-approval or on-time approval, valid AI voice consent and call-window compliance; recording disclosure automated.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead^',
        contactId: 'Contact',
        approverUserId: 'User',
        consentRecordId: 'ConsentRecord?',
        scriptTemplateId: 'CommunicationTemplate',
        communicationId: 'Communication?',
      },
      enums: {
        approvalMode: ['PRE_APPROVAL', 'ON_TIME_APPROVAL'],
        approvalStatus: ['PENDING', 'APPROVED', 'REJECTED'],
        status: ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'BLOCKED_NO_CONSENT', 'BLOCKED_CALL_WINDOW'],
        callWindowCheck: ['PASS', 'FAIL'],
      },
      sourceType: 'PDF',
      pdfRefs: ['4.9 Voice AI Compliance Layer', '4.10 AI Lead Resurrection Engine'],
    },
    voice.map(([lid, when, mode, appr, status, cw], i) => {
      const l = L(lid)
      const consent = effectiveConsent(l.contactId, 'AI_VOICE', when < SNAPSHOT ? when : SNAPSHOT)
      const comm = vc(lid)
      return {
        id: `ai_voice_call_${String(i + 1).padStart(3, '0')}`,
        tenantId: l.tenantId,
        leadId: lid,
        contactId: l.contactId,
        scheduledFor: when,
        approvalMode: mode,
        approvalStatus: appr,
        approverUserId: l.primaryAgentUserId,
        approvedAt: appr === 'APPROVED' ? addHours(when, -20) : null,
        consentRecordId: consent ? consent.id : null,
        callWindowCheck: cw,
        recordingDisclosureAutomated: true,
        scriptTemplateId: lid === 'lead_011' ? 'comm_template_010' : 'comm_template_009',
        communicationId: comm ? comm.id : null,
        status,
        blockReason:
          status === 'BLOCKED_NO_CONSENT'
            ? 'Call consent expired (12-month validity)'
            : cw === 'FAIL'
              ? 'Scheduled time outside lead local call window; no AI voice consent'
              : null,
        createdAt: addHours(when < SNAPSHOT ? when : SNAPSHOT, -30),
      }
    }),
  )

  // portal AI assistant
  const accOf = (lid) => portalAccountByContact.get(L(lid).contactId)
  table(
    {
      path: '18-ai-features/ai-assistant-conversations.json',
      module: 'AI Features',
      entity: 'AiAssistantConversation',
      description:
        'Customer portal AI assistant (chatbot) sessions: explains conditions in simple terms and answers basic questions 24/7, with guardrail blocks and human escalation.',
      fk: {
        tenantId: 'Tenant^',
        portalAccountId: 'PortalAccount^',
        escalatedToUserId: 'User?',
        aiExecutionLogId: 'AiExecutionLog^',
      },
      poly: [{ type: 'contextType', id: 'contextId', nullable: true }],
      enums: { outcome: ['RESOLVED_BY_AI', 'ESCALATED_TO_HUMAN', 'GUARDRAIL_BLOCKED', 'ABANDONED'] },
      sourceType: 'PDF',
      pdfRefs: [
        '4.5 E Borrower Communication Automation (portal chatbot)',
        '4.6 D 24/7 AI assistant',
        '6.3 4.4 AI-assisted chat',
      ],
    },
    [
      [
        'tenant_001',
        'lead_003',
        'MORTGAGE_LOAN',
        'loan_003',
        'What does "final verbal VOE" mean?',
        6,
        'RESOLVED_BY_AI',
        null,
        0,
      ],
      [
        'tenant_001',
        'lead_001',
        'MORTGAGE_LOAN',
        'loan_001',
        'Which pay stub do you need?',
        4,
        'RESOLVED_BY_AI',
        null,
        0,
      ],
      [
        'tenant_001',
        'lead_001',
        'MORTGAGE_LOAN',
        'loan_001',
        'What interest rate will I get if I lock today?',
        3,
        'GUARDRAIL_BLOCKED',
        'user_012',
        1,
      ],
      [
        'tenant_002',
        'lead_025',
        'OFFER',
        'offer_010',
        'How are closing costs estimated?',
        8,
        'RESOLVED_BY_AI',
        null,
        0,
      ],
      [
        'tenant_003',
        'lead_016',
        'MORTGAGE_LOAN',
        'loan_008',
        'Why does underwriting need a VOD?',
        5,
        'ESCALATED_TO_HUMAN',
        'user_032',
        0,
      ],
      [
        'tenant_004',
        'lead_042',
        'TRANSACTION',
        'transaction_005',
        'Is my closing delayed by the appraisal?',
        4,
        'ESCALATED_TO_HUMAN',
        'user_042',
        0,
      ],
      [
        'tenant_002',
        'lead_026',
        'TRANSACTION',
        'transaction_002',
        'Should I sign this contract amendment?',
        2,
        'GUARDRAIL_BLOCKED',
        'user_021',
        1,
      ],
    ].map(([tenantId, lid, ct, cid, topic, n, outcome, esc, blocks], i) => {
      const when = at(addDays('2026-10-19', -i), '23:00')
      return {
        id: `ai_chat_${String(i + 1).padStart(3, '0')}`,
        tenantId,
        portalAccountId: accOf(lid),
        contextType: ct,
        contextId: cid,
        topic,
        messageCount: n,
        outcome,
        guardrailBlocks: blocks,
        escalatedToUserId: esc,
        startedAt: when,
        endedAt: addMinutes(when, n * 2),
        aiExecutionLogId: aiLog({
          tenantId,
          feature: 'AI_PORTAL_ASSISTANT',
          modelId: 'ai_model_005',
          entityType: 'PORTAL_ACCOUNT',
          entityId: accOf(lid),
          decisionType: 'PORTAL_CHAT',
          inputs: topic,
          reasoning:
            outcome === 'GUARDRAIL_BLOCKED'
              ? 'Request requires rate quote or legal advice - blocked and routed to a human.'
              : 'Explained in plain language using file context.',
          output: outcome,
          status: outcome === 'GUARDRAIL_BLOCKED' ? 'BLOCKED' : 'SUCCESS',
          createdAt: when,
          tokens: 1100,
        }),
      }
    }),
  )

  // conversation memory
  const mem = ['lead_001', 'lead_002', 'lead_009', 'lead_016', 'lead_024', 'lead_025', 'lead_027', 'lead_042']
  table(
    {
      path: '18-ai-features/ai-conversation-memory.json',
      module: 'AI Features',
      entity: 'AiConversationMemory',
      description:
        'AI conversation memory + context engine: cross-channel summary per contact built from referenced communications.',
      fk: { tenantId: 'Tenant^', contactId: 'Contact1^', sourceCommunicationIds: '[Communication]' },
      sourceType: 'PDF',
      pdfRefs: ['4.7 AI Conversation Memory + Context Engine'],
    },
    mem.map((lid, i) => {
      const l = L(lid)
      const cs = comms.filter(
        (c) => c.contactId === l.contactId && ['DELIVERED', 'COMPLETED', 'RECEIVED'].includes(c.status),
      )
      return {
        id: `ai_memory_${String(i + 1).padStart(3, '0')}`,
        tenantId: l.tenantId,
        contactId: l.contactId,
        summary: `Context for ${l.leadType.toLowerCase()} (${l.intent.toLowerCase()}): prefers ${['SMS', 'EMAIL', 'CALL'][i % 3].toLowerCase()}, responsive in afternoons; ${cs.length} logged interactions.`,
        channelsCovered: [...new Set(cs.map((c) => c.channel))],
        sourceCommunicationIds: cs.map((c) => c.id),
        preferredChannelDetected: ['SMS', 'EMAIL', 'CALL'][i % 3],
        lastUpdatedAt: cs.length ? cs[cs.length - 1].occurredAt : l.createdAt,
      }
    }),
  )

  // channel orchestration decisions
  table(
    {
      path: '18-ai-features/ai-channel-decisions.json',
      module: 'AI Features',
      entity: 'AiChannelDecision',
      description:
        'Multi-channel orchestration: AI decides SMS vs email vs call with escalation path Email -> Call -> Voicemail -> SMS (permission based).',
      fk: { tenantId: 'Tenant^', leadId: 'Lead^', aiExecutionLogId: 'AiExecutionLog^' },
      enums: { recommendedChannel: ['EMAIL', 'CALL', 'VOICEMAIL', 'SMS'] },
      sourceType: 'PDF',
      pdfRefs: ['4.8 Multi-Channel Orchestration'],
    },
    ['lead_008', 'lead_009', 'lead_013', 'lead_029', 'lead_020', 'lead_036', 'lead_011'].map((lid, i) => {
      const l = L(lid)
      const consentNow = Object.fromEntries(
        ['EMAIL', 'CALL', 'SMS'].map((ch) => [ch, !!effectiveConsent(l.contactId, ch, SNAPSHOT)]),
      )
      const path = ['EMAIL', 'CALL', 'VOICEMAIL', 'SMS'].filter((ch) =>
        ch === 'VOICEMAIL' ? consentNow.CALL : consentNow[ch],
      )
      const when = at('2026-10-20', '07:00')
      return {
        id: `ai_channel_${String(i + 1).padStart(3, '0')}`,
        tenantId: l.tenantId,
        leadId: lid,
        recommendedChannel: path[0] || 'EMAIL',
        escalationPath: path,
        consentSnapshot: consentNow,
        reason: path.length
          ? 'Highest-response channel with valid permission first; escalate only within permitted channels.'
          : 'No valid consent - only an ask-permission email is allowed.',
        aiExecutionLogId: aiLog({
          tenantId: l.tenantId,
          feature: 'AI_CHANNEL_ORCHESTRATION',
          modelId: 'ai_model_006',
          entityType: 'LEAD',
          entityId: lid,
          decisionType: 'CHANNEL_SELECTION',
          inputs: JSON.stringify(consentNow),
          reasoning: 'Consent-filtered escalation path.',
          output: path.join(' > ') || 'NONE',
          createdAt: when,
          tokens: 300,
        }),
        decidedAt: when,
      }
    }),
  )

  // lead resurrection
  table(
    {
      path: '18-ai-features/ai-lead-resurrections.json',
      module: 'AI Features',
      entity: 'AiLeadResurrection',
      description:
        'AI lead resurrection engine: dead leads dormant 6-24 months evaluated for re-engagement, gated by consent and DNC status.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead1^',
        consentRequestId: 'ConsentRequest?',
        aiExecutionLogId: 'AiExecutionLog^',
      },
      enums: {
        status: ['PLANNED', 'IN_PROGRESS', 'REENGAGED', 'BLOCKED_NO_CONSENT', 'BLOCKED_DNC', 'NOT_ELIGIBLE'],
      },
      sourceType: 'PDF',
      pdfRefs: ['4.10 AI Lead Resurrection Engine (6-24 months)'],
    },
    [
      ['lead_011', 'BLOCKED_NO_CONSENT'],
      ['lead_032', 'BLOCKED_DNC'],
      ['lead_006', 'NOT_ELIGIBLE'],
      ['lead_010', 'NOT_ELIGIBLE'],
    ].map(([lid, status], i) => {
      const l = L(lid)
      const months = Math.floor(daysBetween(l.createdAt, SNAPSHOT) / 30)
      const req = all('ConsentRequest').find((r) => r.leadId === lid && r.status === 'SENT')
      const when = at('2026-10-13', '09:00')
      return {
        id: `ai_resurrection_${String(i + 1).padStart(3, '0')}`,
        tenantId: l.tenantId,
        leadId: lid,
        monthsDormant: months,
        eligibleWindow: '6-24 months',
        status,
        outreachPlan: status.startsWith('BLOCKED')
          ? null
          : status === 'NOT_ELIGIBLE'
            ? null
            : 'Personalized email based on past behavior, then AI voice (consent permitting).',
        reason: {
          BLOCKED_NO_CONSENT: 'Call/SMS consent expired; ask-permission email sent',
          BLOCKED_DNC: 'Contact on Federal DNC list',
          NOT_ELIGIBLE: 'Dormant less than 6 months',
        }[status],
        consentRequestId: req ? req.id : null,
        aiExecutionLogId: aiLog({
          tenantId: l.tenantId,
          feature: 'AI_LEAD_RESURRECTION',
          modelId: 'ai_model_001',
          entityType: 'LEAD',
          entityId: lid,
          decisionType: 'RESURRECTION_ELIGIBILITY',
          inputs: `dormant ${months} months`,
          reasoning: 'Dormancy window + consent + DNC gates.',
          output: status,
          status: status.startsWith('BLOCKED') ? 'BLOCKED' : 'SUCCESS',
          createdAt: when,
          tokens: 400,
        }),
        evaluatedAt: when,
      }
    }),
  )

  // guardrail events
  table(
    {
      path: '18-ai-features/ai-guardrail-events.json',
      module: 'AI Features',
      entity: 'AiGuardrailEvent',
      description:
        'Hard-coded AI safety guardrail hits: rate quoting, underwriting decisions, legal advice, risky language, call-window violations.',
      fk: { tenantId: 'Tenant^', aiExecutionLogId: 'AiExecutionLog?' },
      poly: [{ type: 'entityType', id: 'entityId' }],
      enums: {
        guardrail: [
          'NO_RATE_QUOTES',
          'NO_UNDERWRITING_DECISIONS',
          'NO_LEGAL_ADVICE',
          'RISKY_LANGUAGE',
          'CALL_WINDOW',
        ],
        action: ['BLOCKED', 'REWRITTEN', 'ROUTED_TO_HUMAN', 'DEFERRED'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.3 AI Safety Protocols - Rate & Underwriting Guardrails',
        '4.9 Voice script compliance monitoring',
      ],
    },
    [
      ['tenant_001', 'NO_RATE_QUOTES', 'AI_DRAFT', 'ai_draft_002', 'BLOCKED'],
      ['tenant_001', 'NO_RATE_QUOTES', 'PORTAL_ACCOUNT', accOf('lead_001'), 'ROUTED_TO_HUMAN'],
      ['tenant_003', 'NO_UNDERWRITING_DECISIONS', 'MORTGAGE_LOAN', 'loan_009', 'BLOCKED'],
      ['tenant_002', 'NO_LEGAL_ADVICE', 'PORTAL_ACCOUNT', accOf('lead_026'), 'ROUTED_TO_HUMAN'],
      ['tenant_001', 'RISKY_LANGUAGE', 'AI_DRAFT', 'ai_draft_006', 'BLOCKED'],
      ['tenant_001', 'CALL_WINDOW', 'AI_VOICE_CALL', 'ai_voice_call_005', 'DEFERRED'],
    ].map(([tenantId, g, et, eid, action], i) => {
      const execs = all('AiDraft').find((d) => d.id === eid)
      return {
        id: `ai_guardrail_${String(i + 1).padStart(3, '0')}`,
        tenantId,
        guardrail: g,
        entityType: et,
        entityId: eid,
        action,
        aiExecutionLogId: execs ? execs.aiExecutionLogId : null,
        detail: {
          NO_RATE_QUOTES: 'Output contained an interest-rate quote',
          NO_UNDERWRITING_DECISIONS: 'User asked assistant to approve the file',
          NO_LEGAL_ADVICE: 'Client asked whether to sign a contract amendment',
          RISKY_LANGUAGE: 'Guaranteed-approval language',
          CALL_WINDOW: 'Requested call time outside lead local window',
        }[g],
        occurredAt: at(addDays('2026-10-19', -i), '15:00'),
      }
    }),
  )

  // finally: AI transparency log (append-only)
  table({
    path: '18-ai-features/ai-execution-logs.json',
    module: 'AI Features',
    entity: 'AiExecutionLog',
    description:
      'AI transparency logs: inputs, reasoning, output and guardrails for every AI decision (scoring, drafts, extraction, recommendations, voice). Searchable by date, entity and decision type. Append-only.',
    fk: { tenantId: 'Tenant?', modelId: 'AiModel?' },
    poly: [{ type: 'entityType', id: 'entityId', nullable: true }],
    enums: { status: ['SUCCESS', 'FAILED', 'BLOCKED'] },
    appendOnly: true,
    sourceType: 'PDF',
    pdfRefs: ['1.6 AI Transparency Logs', '1.2 Tier A AI activity logs', '4.9 AI voice audit logs'],
  })
  void r2
  void teamOf
}
