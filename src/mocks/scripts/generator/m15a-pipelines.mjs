// Module 15 (part A): pipelines + pipeline stages. Emitted early because leads/loans reference stages.
import { table, at, addDays } from '../lib/ctx.mjs'

// [name, probability %, milestone mapping (PDF 2.2), slaDays]
const MORTGAGE_STAGES = [
  ['New Lead', 5, 'LEAD_INTAKE', 1],
  ['Pre-Qualification', 15, 'PRE_QUALIFICATION_PRE_APPROVAL', 5],
  ['Application', 30, 'APPLICATION_PROCESSING', 5],
  ['Processing', 45, 'APPLICATION_PROCESSING', 10],
  ['Underwriting', 60, 'UNDERWRITING_CLEAR_TO_CLOSE', 7],
  ['Conditional Approval', 75, 'UNDERWRITING_CLEAR_TO_CLOSE', 7],
  ['Clear to Close', 90, 'UNDERWRITING_CLEAR_TO_CLOSE', 5],
  ['Closed', 100, 'CLOSING_FUNDING', null],
  ['Post-Close Nurture', 100, 'POST_CLOSING_RETENTION', null],
]
const realtorStages = (side) => [
  ['New Lead', 5, 'LEAD_CAPTURE', 1],
  ['Contacted', 10, 'CLIENT_QUALIFICATION', 3],
  ['Appointment Set', 20, 'CLIENT_QUALIFICATION', 7],
  [
    side === 'SELLER' ? 'Active Seller' : 'Active Buyer',
    35,
    side === 'SELLER' ? 'LISTING_PERIOD' : 'ACTIVE_SEARCH',
    45,
  ],
  ['Under Contract', 80, 'UNDER_CONTRACT', 30],
  ['Closed', 100, 'CLOSING', null],
  ['Past Client Nurture', 100, 'POST_CLOSING_RELATIONSHIP', null],
]
const RENTAL_STAGES = [
  ['Inquiry', 10, null, 2],
  ['Application Received', 30, null, 5],
  ['Approved', 60, null, 5],
  ['Lease Signed', 100, null, null],
  ['Move-In Complete', 100, null, null],
]

// id, tenantId, resellerId, vertical, type, name, isTemplate, templateSourceId, isLocked, createdBy
export const PIPELINES = [
  [
    'pipeline_001',
    null,
    null,
    'MORTGAGE',
    'PURCHASE',
    'Mortgage Default (System Template)',
    true,
    null,
    false,
    'user_001',
  ],
  [
    'pipeline_002',
    null,
    null,
    'REALTOR',
    'BUYER',
    'Realtor Buyer Default (System Template)',
    true,
    null,
    false,
    'user_001',
  ],
  [
    'pipeline_003',
    null,
    null,
    'REALTOR',
    'SELLER_LISTING',
    'Realtor Seller/Listing Default (System Template)',
    true,
    null,
    false,
    'user_001',
  ],
  [
    'pipeline_004',
    null,
    'reseller_001',
    'MORTGAGE',
    'PURCHASE',
    'Summit Mortgage Standard (Reseller Template)',
    true,
    'pipeline_001',
    true,
    'user_004',
  ],
  [
    'pipeline_005',
    'tenant_001',
    null,
    'MORTGAGE',
    'PURCHASE',
    'Purchase Pipeline',
    false,
    'pipeline_001',
    false,
    'user_010',
  ],
  [
    'pipeline_006',
    'tenant_001',
    null,
    'MORTGAGE',
    'REFINANCE',
    'Refinance Pipeline',
    false,
    'pipeline_001',
    false,
    'user_010',
  ],
  [
    'pipeline_007',
    'tenant_001',
    null,
    'MORTGAGE',
    'HELOC',
    'HELOC Pipeline',
    false,
    'pipeline_001',
    false,
    'user_010',
  ],
  [
    'pipeline_008',
    'tenant_001',
    null,
    'MORTGAGE',
    'COMMERCIAL',
    'Commercial Pipeline',
    false,
    'pipeline_001',
    false,
    'user_010',
  ],
  [
    'pipeline_009',
    'tenant_003',
    null,
    'MORTGAGE',
    'PURCHASE',
    'Retail Purchase Pipeline',
    false,
    'pipeline_001',
    false,
    'user_030',
  ],
  [
    'pipeline_010',
    'tenant_003',
    null,
    'MORTGAGE',
    'REFINANCE',
    'Retail Refinance Pipeline',
    false,
    'pipeline_001',
    false,
    'user_030',
  ],
  [
    'pipeline_011',
    'tenant_004',
    null,
    'MORTGAGE',
    'PURCHASE',
    'Purchase Pipeline (Summit Standard)',
    false,
    'pipeline_004',
    true,
    'user_004',
  ],
  [
    'pipeline_012',
    'tenant_004',
    null,
    'REALTOR',
    'BUYER',
    'Buyer Pipeline',
    false,
    'pipeline_002',
    false,
    'user_040',
  ],
  [
    'pipeline_013',
    'tenant_004',
    null,
    'REALTOR',
    'SELLER_LISTING',
    'Seller/Listing Pipeline',
    false,
    'pipeline_003',
    false,
    'user_040',
  ],
  [
    'pipeline_014',
    'tenant_002',
    null,
    'REALTOR',
    'BUYER',
    'Buyer Pipeline',
    false,
    'pipeline_002',
    false,
    'user_020',
  ],
  [
    'pipeline_015',
    'tenant_002',
    null,
    'REALTOR',
    'SELLER_LISTING',
    'Seller/Listing Pipeline',
    false,
    'pipeline_003',
    false,
    'user_020',
  ],
  [
    'pipeline_016',
    'tenant_002',
    null,
    'CUSTOM',
    'CUSTOM',
    'Rental & Lease (Custom)',
    false,
    null,
    false,
    'user_020',
  ],
  [
    'pipeline_017',
    'tenant_005',
    null,
    'REALTOR',
    'BUYER',
    'Buyer Pipeline',
    false,
    'pipeline_002',
    false,
    'user_050',
  ],
  [
    'pipeline_018',
    'tenant_005',
    null,
    'REALTOR',
    'SELLER_LISTING',
    'Seller/Listing Pipeline',
    false,
    'pipeline_003',
    false,
    'user_050',
  ],
  [
    'pipeline_019',
    'tenant_006',
    null,
    'MORTGAGE',
    'PURCHASE',
    'Purchase Pipeline',
    false,
    'pipeline_001',
    false,
    'user_060',
  ],
  [
    'pipeline_020',
    'tenant_007',
    null,
    'MORTGAGE',
    'PURCHASE',
    'Purchase Pipeline',
    false,
    'pipeline_001',
    false,
    'user_070',
  ],
]

const stageMap = new Map()
/** Resolve a stage id by pipeline + stage name. */
export function stageId(pipelineId, name) {
  const s = stageMap.get(`${pipelineId}|${name}`)
  if (!s) throw new Error(`No stage ${name} in ${pipelineId}`)
  return s
}
export function pipelineFor(tenantId, type) {
  const p = PIPELINES.find((x) => x[1] === tenantId && x[4] === type)
  if (!p) throw new Error(`No pipeline ${type} for ${tenantId}`)
  return p[0]
}
export function stageDefs(pipelineId) {
  const p = PIPELINES.find((x) => x[0] === pipelineId)
  return p[3] === 'MORTGAGE'
    ? MORTGAGE_STAGES
    : p[3] === 'CUSTOM'
      ? RENTAL_STAGES
      : realtorStages(p[4] === 'SELLER_LISTING' ? 'SELLER' : 'BUYER')
}

export function run() {
  table(
    {
      path: '15-pipeline-workflow/pipelines.json',
      module: 'Pipeline & Workflow',
      entity: 'Pipeline',
      description:
        'No-code pipelines: system templates (Super Admin), reseller templates (pushed/locked to own tenants) and tenant pipelines for Mortgage (Purchase/Refinance/HELOC/Commercial), Realtor (Buyer/Seller-Listing) and Custom types.',
      fk: {
        tenantId: 'Tenant?^',
        resellerId: 'Reseller?^',
        templateSourceId: 'Pipeline?^',
        createdByUserId: 'User',
        lockedByUserId: 'User?',
      },
      enums: {
        vertical: ['MORTGAGE', 'REALTOR', 'CUSTOM'],
        pipelineType: ['PURCHASE', 'REFINANCE', 'HELOC', 'COMMERCIAL', 'BUYER', 'SELLER_LISTING', 'CUSTOM'],
        status: ['ACTIVE', 'ARCHIVED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['1.7 Pipeline Customization', '2.2 Pipelines, Stages & Deal Flow Automation'],
    },
    PIPELINES.map(
      (
        [
          id,
          tenantId,
          resellerId,
          vertical,
          pipelineType,
          name,
          isTemplate,
          templateSourceId,
          isLocked,
          createdBy,
        ],
        i,
      ) => ({
        id,
        tenantId,
        resellerId,
        vertical,
        pipelineType,
        name,
        isTemplate,
        templateSourceId,
        isLocked,
        lockedByUserId: isLocked ? 'user_004' : null,
        pushedToTenantIds: id === 'pipeline_004' ? ['tenant_004'] : [],
        stageCount: stageDefs(id).length,
        version: [1, 2, 1, 3, 4, 2, 1, 1, 2, 1, 3, 1, 1, 2, 2, 1, 1, 1, 1, 1][i],
        status: 'ACTIVE',
        createdByUserId: createdBy,
        createdAt: at(addDays('2025-10-01', i * 8), '15:00'),
        updatedAt: at(addDays('2026-06-01', i * 4), '15:00'),
      }),
    ),
  )

  const stages = []
  let n = 0
  for (const [pid, tenantId, , vertical, type] of PIPELINES) {
    stageDefs(pid).forEach(([name, prob, milestone, sla], order) => {
      n++
      const id = `stage_${String(n).padStart(3, '0')}`
      stageMap.set(`${pid}|${name}`, id)
      const won = prob === 100
      stages.push({
        id,
        pipelineId: pid,
        tenantId,
        name,
        order: order + 1,
        probabilityPercent: prob,
        stageCategory: won ? (/Nurture|Move-In/.test(name) ? 'POST_CLOSE' : 'WON') : 'OPEN',
        mappedMilestone: milestone,
        slaDays: sla,
        stuckAfterDays: sla ? sla * 2 : null,
        requiredFields:
          vertical === 'MORTGAGE' && name === 'Application'
            ? ['loanAmount', 'propertyValue', 'occupancy']
            : vertical === 'REALTOR' && name === 'Under Contract'
              ? ['contractDate', 'closingDate', 'offerId']
              : [],
        isLocked: pid === 'pipeline_004' || pid === 'pipeline_011',
        colorHex: [
          '#94A3B8',
          '#60A5FA',
          '#818CF8',
          '#A78BFA',
          '#F59E0B',
          '#FB923C',
          '#34D399',
          '#10B981',
          '#14B8A6',
        ][order],
        pipelineType: type,
      })
    })
  }
  table(
    {
      path: '15-pipeline-workflow/pipeline-stages.json',
      module: 'Pipeline & Workflow',
      entity: 'PipelineStage',
      description:
        'Ordered stages per pipeline with configurable probability % for revenue/unit forecasting, SLA days and mapping to the PDF 2.2 milestone list.',
      fk: { pipelineId: 'Pipeline^', tenantId: 'Tenant?' },
      enums: { stageCategory: ['OPEN', 'WON', 'POST_CLOSE'] },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '1.7 default stages',
        '2.2 Loan Milestones / Realtor stages',
        '7.4 configurable probability %',
      ],
      notes:
        'Stage probabilities and SLA days are assumptions. The 1.7 default stage list and 2.2 milestone list differ; mappedMilestone records the documented mapping.',
    },
    stages,
  )
}
