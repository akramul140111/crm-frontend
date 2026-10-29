'use client'

import { DetailList } from '@/components/admin/detail-list'
import type { Column } from '@/components/admin/data-table'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { ProductBadges, clip, makeBadge, optionsOf } from '@/features/super-admin/admin-ops/helpers'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { ViewApi } from '@/features/super-admin/admin-ops/resource-view'
import {
  aiModelRows,
  type AiEventRow,
  type AiEventStatus,
  type ApprovalStatus,
  type ModelStatus,
  type RiskLevel,
} from '@/mocks/admin-ops/ai'

export const RISK_LABEL: Record<RiskLevel, string> = {
  LOW: 'Low risk',
  MEDIUM: 'Medium risk',
  HIGH: 'High risk',
}
export const RiskBadge = makeBadge(RISK_LABEL, { LOW: 'success', MEDIUM: 'warning', HIGH: 'danger' })
export const riskOptions = optionsOf(RISK_LABEL)

export const EVENT_STATUS_LABEL: Record<AiEventStatus, string> = {
  SUCCESS: 'Success',
  BLOCKED: 'Blocked',
  WARNING: 'Warning',
  PENDING: 'Pending',
}
export const EventStatusBadge = makeBadge(EVENT_STATUS_LABEL, {
  SUCCESS: 'success',
  BLOCKED: 'danger',
  WARNING: 'warning',
  PENDING: 'info',
})
export const eventStatusOptions = optionsOf(EVENT_STATUS_LABEL)

export const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  APPROVED: 'Approved',
  PENDING_REVIEW: 'Pending review',
  NOT_SUBMITTED: 'Not submitted',
  REJECTED: 'Rejected',
}
export const ApprovalBadge = makeBadge(APPROVAL_LABEL, {
  APPROVED: 'success',
  PENDING_REVIEW: 'warning',
  NOT_SUBMITTED: 'neutral',
  REJECTED: 'danger',
})
export const approvalOptions = optionsOf(APPROVAL_LABEL)

export const MODEL_STATUS_LABEL: Record<ModelStatus, string> = {
  DEPLOYED: 'Deployed',
  TESTING: 'Testing',
  TRAINING: 'Training',
  DEACTIVATED: 'Deactivated',
}
export const ModelStatusBadge = makeBadge(MODEL_STATUS_LABEL, {
  DEPLOYED: 'success',
  TESTING: 'info',
  TRAINING: 'info',
  DEACTIVATED: 'neutral',
})
export const modelStatusOptions = optionsOf(MODEL_STATUS_LABEL)

export const KIND_LABEL = {
  EXECUTION: 'Model run',
  GUARDRAIL: 'Guardrail',
  FLOW_RUN: 'Call-flow run',
} as const
export const kindOptions = optionsOf(KIND_LABEL)

export const modelName = (id: string | null) =>
  id ? (aiModelRows.find((m) => m.id === id)?.name ?? id) : 'No model'

/** The columns an AI event table shows, shared by the governance overview and the AI Activity Logs page. */
export function aiEventColumns(view: ViewApi<AiEventRow>): Column<AiEventRow>[] {
  return [
    { id: 'at', header: 'Time', sortable: true, cell: (e) => formatDateTime(e.at) },
    {
      id: 'feature',
      header: 'Event',
      sortable: true,
      className: 'whitespace-normal',
      cell: (e) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => view.open(e)}
          >
            {humanize(e.feature)}
          </button>
          <span className="text-muted-foreground line-clamp-1 text-xs">{clip(e.summary, 70)}</span>
        </div>
      ),
    },
    {
      id: 'model',
      header: 'Model',
      sortable: true,
      hideBelow: 'lg',
      className: 'whitespace-normal',
      cell: (e) => modelName(e.modelId),
    },
    { id: 'status', header: 'Status', sortable: true, cell: (e) => <EventStatusBadge value={e.status} /> },
    {
      id: 'risk',
      header: 'Risk',
      sortable: true,
      hideBelow: 'md',
      cell: (e) => <RiskBadge value={e.risk} />,
    },
    {
      id: 'product',
      header: 'Product',
      hideBelow: 'xl',
      cell: (e) => <ProductBadges products={e.products} />,
    },
  ]
}

/** The details of one AI event. Only summaries are shown: no prompt text, secret or customer payload. */
export function AiEventDetails({ event }: { event: AiEventRow }) {
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <EventStatusBadge value={event.status} />
        <RiskBadge value={event.risk} />
        <Badge variant="secondary">{KIND_LABEL[event.kind]}</Badge>
        {event.hitlReview && <Badge variant="outline">Human review needed</Badge>}
      </div>
      <DetailList
        items={[
          { label: 'Event ID', value: <span className="font-mono text-xs">{event.id}</span> },
          { label: 'Time', value: formatDateTime(event.at) },
          { label: 'Model', value: modelName(event.modelId) },
          {
            label: 'Related workflow',
            value: event.flowId ? `AI call flow ${event.flowId}` : humanize(event.entityType),
          },
          { label: 'Tenant', value: tenantName(event.tenantId) },
          { label: 'CRM product', value: <ProductBadges products={event.products} /> },
          { label: 'Tokens used', value: event.tokens || 'Not applicable' },
          { label: 'Latency', value: event.latencyMs ? `${event.latencyMs} ms` : 'Not applicable' },
        ]}
      />
      <DetailsSection title="What happened">
        <DetailList
          items={[
            { label: 'Input summary', value: event.inputs },
            { label: 'Result', value: event.summary },
            { label: 'Reasoning', value: event.reasoning },
          ]}
        />
      </DetailsSection>
      <DetailsSection title="Guardrails applied">
        <p className="text-sm">
          {event.guardrails.length ? event.guardrails.map((g) => humanize(g)).join(', ') : 'None'}
        </p>
      </DetailsSection>
      <Alert>
        <AlertDescription>
          Synthetic event. The log keeps summaries only and never secrets, tokens or full customer payloads.
        </AlertDescription>
      </Alert>
    </>
  )
}
