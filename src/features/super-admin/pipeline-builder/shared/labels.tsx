import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import type { CrmModule } from '@/lib/crm-module'
import type {
  PipelineStatus,
  PipelineType,
  StageCategory,
  TemplateScope,
} from '@/mocks/pipeline-builder/types'

export const PIPELINE_TYPE_LABEL: Record<PipelineType, string> = {
  PURCHASE: 'Purchase',
  REFINANCE: 'Refinance',
  HELOC: 'HELOC',
  COMMERCIAL: 'Commercial',
  BUYER: 'Buyer',
  SELLER_LISTING: 'Seller / Listing',
  CUSTOM: 'Custom',
}

/** The kinds of pipeline each product has (features PDF 1.7). Mortgage types are never offered to the Realtor CRM, and the other way round. */
export const CRM_PIPELINE_TYPES: Record<CrmModule, readonly PipelineType[]> = {
  mortgage: ['PURCHASE', 'REFINANCE', 'HELOC', 'COMMERCIAL', 'CUSTOM'],
  realtor: ['BUYER', 'SELLER_LISTING', 'CUSTOM'],
}

export const typeOptions = (crm: CrmModule) =>
  CRM_PIPELINE_TYPES[crm].map((value) => ({ value, label: PIPELINE_TYPE_LABEL[value] }))

export const STATUS_LABEL: Record<PipelineStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  DRAFT: 'Draft',
}
export const statusOptions = (Object.keys(STATUS_LABEL) as PipelineStatus[]).map((value) => ({
  value,
  label: STATUS_LABEL[value],
}))

const STATUS_TONE: Record<PipelineStatus, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  DRAFT: 'info',
}

export function PipelineStatusBadge({ status }: { status: PipelineStatus }) {
  return <StatusBadge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusBadge>
}

export const SCOPE_LABEL: Record<TemplateScope, string> = {
  SYSTEM: 'System',
  RESELLER: 'Reseller',
}

export const STAGE_CATEGORY_LABEL: Record<StageCategory, string> = {
  OPEN: 'Open',
  WON: 'Won',
  POST_CLOSE: 'Post-close',
}
