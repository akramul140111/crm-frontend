import type { CrmModule } from '@/lib/crm-module'

/** The lifecycle of a template or a pipeline. A draft is not used yet; an inactive one is switched off. */
export const PIPELINE_STATUSES = ['ACTIVE', 'INACTIVE', 'DRAFT'] as const
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number]

/** Open stages are worked; a won stage closes the deal; a post-close stage is the nurture after it. */
export const STAGE_CATEGORIES = ['OPEN', 'WON', 'POST_CLOSE'] as const
export type StageCategory = (typeof STAGE_CATEGORIES)[number]

/**
 * The kinds of pipeline of each product (features PDF 1.7): Purchase, Refinance, HELOC and Commercial for
 * mortgage; Buyer and Seller / Listing for realtor; and custom pipelines.
 */
export const PIPELINE_TYPES = [
  'PURCHASE',
  'REFINANCE',
  'HELOC',
  'COMMERCIAL',
  'BUYER',
  'SELLER_LISTING',
  'CUSTOM',
] as const
export type PipelineType = (typeof PIPELINE_TYPES)[number]

/** A stage: its place in the pipeline is its place in the array. */
export interface PipelineStage {
  id: string
  name: string
  /** Chance of closing from this stage, in percent, used to forecast revenue and units. */
  probabilityPercent: number
  category: StageCategory
  /** Days a file may stay before it is late, or null when the stage has no limit. */
  slaDays: number | null
  /** Days after which a file counts as stuck, or null. */
  stuckAfterDays: number | null
  /** Fields that must be filled before a file can leave the stage. */
  requiredFields: string[]
  /** The milestone of features PDF 2.2 that the stage stands for, when it has one. */
  mappedMilestone: string | null
}

/** A system template is the platform's default; a reseller template is a white-label partner's own version. */
export const TEMPLATE_SCOPES = ['SYSTEM', 'RESELLER'] as const
export type TemplateScope = (typeof TEMPLATE_SCOPES)[number]

/** A pipeline template of one CRM: stages that tenants' pipelines start from. */
export interface PipelineTemplate {
  id: string
  crm: CrmModule
  scope: TemplateScope
  resellerId: string | null
  name: string
  description: string
  pipelineType: PipelineType
  status: PipelineStatus
  version: number
  /** A locked template cannot be changed by the tenants it was pushed to. */
  isLocked: boolean
  lockedByUserId: string | null
  /** The tenants the template was pushed to. */
  pushedToTenantIds: string[]
  /** The template this one was made from, if any. */
  sourceTemplateId: string | null
  stages: PipelineStage[]
  createdByUserId: string
  createdAt: string
  updatedAt: string
}

/** A pipeline of one tenant in one CRM, made from a template of the same CRM. */
export interface Pipeline {
  id: string
  crm: CrmModule
  tenantId: string
  name: string
  description: string
  pipelineType: PipelineType
  status: PipelineStatus
  /** The template of the same CRM the pipeline was made from. */
  templateId: string
  version: number
  /** Set when a reseller's locked template was pushed to the tenant. */
  isLocked: boolean
  stages: PipelineStage[]
  createdByUserId: string
  createdAt: string
  updatedAt: string
}
