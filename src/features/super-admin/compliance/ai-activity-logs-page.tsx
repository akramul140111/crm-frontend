'use client'

import {
  ActivityIcon,
  AlertTriangleIcon,
  BotIcon,
  CheckCircle2Icon,
  EyeIcon,
  ShieldAlertIcon,
} from 'lucide-react'
import Link from 'next/link'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import {
  AiEventDetails,
  KIND_LABEL,
  aiEventColumns,
  eventStatusOptions,
  kindOptions,
  riskOptions,
} from '@/features/super-admin/ai-governance/ai-parts'
import { num, pct, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmPath } from '@/features/super-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'
import { aiEventRows, aiModelRows, type AiEventRow } from '@/mocks/admin-ops/ai'

const MODELS = aiModelRows.map((m) => ({ value: m.id, label: m.name }))

/**
 * Every AI event: model runs, guardrail events and AI call-flow runs, with the model and workflow they belong to. The
 * events are the same ones AI Management and AI Call Flows count, so the numbers agree. Logs keep summaries only.
 */
export function AiActivityLogsPage({ crm }: { crm: CrmModule }) {
  const data = useCollection<AiEventRow>('ai-activity', aiEventRows)
  const rows = data.rows
  const failed = rows.filter((r) => r.status === 'BLOCKED').length
  const warned = rows.filter((r) => r.status === 'WARNING').length
  const link = (slug: string) => crmPath(crm, `/super-admin/${slug}`)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="AI Activity Logs"
        description="What the AI did, with which model, for which workflow and what the guardrails decided. Common to both CRMs; the Product column shows which CRM product an event belongs to. Synthetic events, summaries only."
        crumbs={sectionCrumbs(crm, 'Compliance and Audit Logs', 'AI Activity Logs')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Events" value={num(rows.length)} hint="All AI activity" icon={ActivityIcon} />
        <StatCard
          label="Succeeded"
          value={`${pct(rows.filter((r) => r.status === 'SUCCESS').length, rows.length)}%`}
          hint="Of all events"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Blocked"
          value={failed}
          hint="Stopped by a guardrail or check"
          icon={ShieldAlertIcon}
          valueClassName={failed ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Warnings"
          value={warned}
          hint="Routed to a human or deferred"
          icon={AlertTriangleIcon}
        />
        <StatCard
          label="Models active"
          value={new Set(rows.map((r) => r.modelId).filter(Boolean)).size}
          hint="Seen in the logs"
          icon={BotIcon}
        />
      </StatGrid>
      <p className="text-muted-foreground text-sm">
        Models are managed in{' '}
        <Link className="text-primary underline-offset-4 hover:underline" href={link('ai-management')}>
          AI Management
        </Link>{' '}
        and call flows in{' '}
        <Link className="text-primary underline-offset-4 hover:underline" href={link('ai-call-flows')}>
          AI Call Flows
        </Link>
        .
      </p>
      <ResourceView<AiEventRow>
        data={data}
        noun="AI events"
        caption="AI activity logs"
        searchLabel="Search AI activity"
        searchPlaceholder="Search by event, model, result or workflow"
        searchText={(e) =>
          `${e.feature} ${e.summary} ${e.reasoning} ${e.id} ${e.modelId ?? ''} ${e.flowId ?? ''}`
        }
        rowLabel={(e) => e.id}
        emptyIcon={ActivityIcon}
        dateFilter={{ label: 'Occurred', value: (e) => e.at }}
        sortValues={{
          at: (e) => Date.parse(e.at),
          feature: (e) => e.feature,
          model: (e) => e.modelId ?? '',
          status: (e) => e.status,
          risk: (e) => e.risk,
        }}
        initialSort={{ columnId: 'at', direction: 'desc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: eventStatusOptions,
            predicate: (e, v) => e.status === v,
          },
          {
            id: 'kind',
            label: 'Event kind',
            allLabel: 'All kinds',
            options: kindOptions,
            predicate: (e, v) => e.kind === v,
          },
          {
            id: 'model',
            label: 'Model',
            allLabel: 'All models',
            options: MODELS,
            predicate: (e, v) => e.modelId === v,
          },
          {
            id: 'risk',
            label: 'Risk',
            allLabel: 'Any risk',
            options: riskOptions,
            predicate: (e, v) => e.risk === v,
          },
          {
            id: 'product',
            label: 'CRM product',
            allLabel: 'Both products',
            options: [
              { value: 'MORTGAGE', label: 'Mortgage CRM' },
              { value: 'REALTOR', label: 'Realtor CRM' },
            ],
            predicate: (e, v) => e.products.includes(v as 'MORTGAGE'),
          },
        ]}
        exportColumns={[
          { header: 'Time', value: (e) => e.at },
          { header: 'Event', value: (e) => humanize(e.feature) },
          { header: 'Kind', value: (e) => KIND_LABEL[e.kind] },
          { header: 'Model', value: (e) => e.modelId },
          { header: 'Status', value: (e) => e.status },
          { header: 'Risk', value: (e) => e.risk },
        ]}
        exportName="ai-activity-logs.csv"
        columns={aiEventColumns}
        actions={(e, view) => [{ label: 'Inspect event', icon: EyeIcon, onSelect: () => view.open(e) }]}
        details={{
          title: (e) => <span>{humanize(e.feature)}</span>,
          description: (e) => `${KIND_LABEL[e.kind]} · ${e.id}`,
          body: (e) => <AiEventDetails event={e} />,
        }}
      />
    </div>
  )
}
