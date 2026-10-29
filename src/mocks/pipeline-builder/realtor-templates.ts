/**
 * Pipeline templates of the Realtor CRM only. The Buyer and Seller / Listing defaults are the ones in
 * `15-pipeline-workflow/pipelines.json` (`pipeline_002`, `pipeline_003`) with their documented stages (features
 * PDF 1.7: New Lead to Past Client Nurture). The custom rental template takes the stages of the custom pipeline
 * `pipeline_016`; the reseller template, the draft and the retired template are sample additions.
 */
import { restage, stagesOf } from '@/mocks/pipeline-builder/stages'
import type { PipelineTemplate } from '@/mocks/pipeline-builder/types'

const buyerStages = stagesOf('pipeline_002')
const sellerStages = stagesOf('pipeline_003')

export const realtorTemplates: PipelineTemplate[] = [
  {
    id: 'pipeline_002',
    crm: 'realtor',
    scope: 'SYSTEM',
    resellerId: null,
    name: 'Realtor Buyer Default (System Template)',
    description:
      'The default seven-stage buyer pipeline, from new lead to past-client nurture. Pushed to every Realtor CRM tenant.',
    pipelineType: 'BUYER',
    status: 'ACTIVE',
    version: 2,
    isLocked: false,
    lockedByUserId: null,
    pushedToTenantIds: [],
    sourceTemplateId: null,
    stages: buyerStages,
    createdByUserId: 'user_001',
    createdAt: '2025-10-09T15:00:00Z',
    updatedAt: '2026-06-05T15:00:00Z',
  },
  {
    id: 'pipeline_003',
    crm: 'realtor',
    scope: 'SYSTEM',
    resellerId: null,
    name: 'Realtor Seller/Listing Default (System Template)',
    description:
      'The default seven-stage seller and listing pipeline, from new lead to past-client nurture. Pushed to every Realtor CRM tenant.',
    pipelineType: 'SELLER_LISTING',
    status: 'ACTIVE',
    version: 1,
    isLocked: false,
    lockedByUserId: null,
    pushedToTenantIds: [],
    sourceTemplateId: null,
    stages: sellerStages,
    createdByUserId: 'user_001',
    createdAt: '2025-10-17T15:00:00Z',
    updatedAt: '2026-06-09T15:00:00Z',
  },
  {
    id: 'pb_tpl_r_rental',
    crm: 'realtor',
    scope: 'SYSTEM',
    resellerId: null,
    name: 'Rental & Lease (Custom Template)',
    description:
      'A custom pipeline for rentals and leases: inquiry, application, approval, lease signed and move-in.',
    pipelineType: 'CUSTOM',
    status: 'ACTIVE',
    version: 1,
    isLocked: false,
    lockedByUserId: null,
    pushedToTenantIds: [],
    sourceTemplateId: null,
    stages: restage('pb_tpl_r_rental', stagesOf('pipeline_016')),
    createdByUserId: 'user_001',
    createdAt: '2026-02-03T15:00:00Z',
    updatedAt: '2026-04-20T15:00:00Z',
  },
  {
    id: 'pb_tpl_r_harbor_buyer',
    crm: 'realtor',
    scope: 'RESELLER',
    resellerId: 'reseller_002',
    name: 'HarborView Buyer Standard (Reseller Template)',
    description:
      'HarborView CRM Solutions’ own buyer pipeline, pushed to its realtor customers. It starts from the buyer default.',
    pipelineType: 'BUYER',
    status: 'ACTIVE',
    version: 1,
    isLocked: false,
    lockedByUserId: null,
    pushedToTenantIds: ['tenant_005'],
    sourceTemplateId: 'pipeline_002',
    stages: restage('pb_tpl_r_harbor_buyer', buyerStages),
    createdByUserId: 'user_001',
    createdAt: '2026-02-19T15:00:00Z',
    updatedAt: '2026-05-02T15:00:00Z',
  },
  {
    id: 'pb_tpl_r_luxury',
    crm: 'realtor',
    scope: 'SYSTEM',
    resellerId: null,
    name: 'Luxury Listing (Draft)',
    description:
      'A seller and listing pipeline with a staging and photography stage before the listing goes live. Not published yet.',
    pipelineType: 'SELLER_LISTING',
    status: 'DRAFT',
    version: 1,
    isLocked: false,
    lockedByUserId: null,
    pushedToTenantIds: [],
    sourceTemplateId: 'pipeline_003',
    stages: restage('pb_tpl_r_luxury', [
      ...sellerStages.slice(0, 3),
      {
        ...sellerStages[2],
        name: 'Staging & Photography',
        probabilityPercent: 25,
        slaDays: 10,
        stuckAfterDays: 20,
        requiredFields: [],
        mappedMilestone: null,
      },
      ...sellerStages.slice(3),
    ]),
    createdByUserId: 'user_001',
    createdAt: '2026-09-02T15:00:00Z',
    updatedAt: '2026-09-18T15:00:00Z',
  },
  {
    id: 'pb_tpl_r_legacy',
    crm: 'realtor',
    scope: 'SYSTEM',
    resellerId: null,
    name: 'Realtor Buyer Default v1 (Retired)',
    description:
      'The first version of the buyer default, before the Contacted stage was added. Kept for reference.',
    pipelineType: 'BUYER',
    status: 'INACTIVE',
    version: 1,
    isLocked: false,
    lockedByUserId: null,
    pushedToTenantIds: [],
    sourceTemplateId: null,
    stages: restage(
      'pb_tpl_r_legacy',
      buyerStages.filter((s) => s.name !== 'Contacted'),
    ),
    createdByUserId: 'user_001',
    createdAt: '2025-09-25T15:00:00Z',
    updatedAt: '2026-02-11T15:00:00Z',
  },
]
