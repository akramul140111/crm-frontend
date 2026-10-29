'use client'

import {
  ActivityIcon,
  AlertTriangleIcon,
  BotIcon,
  CheckCircle2Icon,
  EyeIcon,
  ShieldCheckIcon,
  WorkflowIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AiEventDetails,
  KIND_LABEL,
  RiskBadge,
  aiEventColumns,
  eventStatusOptions,
  kindOptions,
  riskOptions,
} from '@/features/super-admin/ai-governance/ai-parts'
import { humanize } from '@/features/super-admin/communication/shared/format'
import { num, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { BreakdownCard, ColumnsCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmPath } from '@/features/super-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'
import { aiEventRows, aiModelRows, flowRunRows, type AiEventRow, type AiModelRow } from '@/mocks/admin-ops/ai'
import { AI_GUARDRAIL_KEYS, settingRows, type SettingRow } from '@/mocks/admin-ops/settings'

const alertRows: readonly AiEventRow[] = aiEventRows.filter((e) => e.status !== 'SUCCESS' || e.hitlReview)

/**
 * The AI governance dashboard. Models and guardrail settings are read from the same sample data and local state as AI
 * Management and Settings, so a model deactivated there, or a guardrail switched off there, shows here. Common to both CRMs.
 */
export function GovernanceOverviewPage({ crm }: { crm: CrmModule }) {
  const models = useCollection<AiModelRow>('ai-models', aiModelRows)
  const settings = useCollection<SettingRow>('platform-settings', settingRows)
  const alerts = useCollection<AiEventRow>('ai-alert-events', alertRows)
  const deployed = models.rows.filter((m) => m.status === 'DEPLOYED')
  const features = useMemo(
    () => new Set(aiEventRows.filter((e) => e.kind === 'EXECUTION').map((e) => e.feature)),
    [],
  )
  const pendingModels = models.rows.filter((m) => m.approval === 'PENDING_REVIEW')
  const pendingRuns = flowRunRows.filter((r) => r.approvalStatus === 'PENDING')
  const guardrailEvents = aiEventRows.filter((e) => e.kind === 'GUARDRAIL')
  const reviews = alertRows.filter((e) => e.hitlReview).length
  const openAlerts = guardrailEvents.length + pendingModels.length

  const byModel = models.rows
    .filter((m) => m.runs > 0)
    .map((m) => ({
      label: m.name.length > 18 ? `${m.name.slice(0, 16)}...` : m.name,
      runs: m.runs,
      blocked: m.blockedRuns,
    }))
  const byRisk = (['HIGH', 'MEDIUM', 'LOW'] as const).map((r) => ({
    label: `${humanize(r)} risk`,
    value: aiEventRows.filter((e) => e.risk === r).length,
  }))
  const featureCounts = new Map<string, number>()
  for (const e of aiEventRows) featureCounts.set(e.feature, (featureCounts.get(e.feature) ?? 0) + 1)
  const topFeatures = [...featureCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => ({ label: humanize(k), value: v }))
  const guardrails = AI_GUARDRAIL_KEYS.map((k) => settings.rows.find((s) => s.key === k)).filter(
    (s): s is SettingRow => s !== undefined,
  )
  const link = (slug: string) => crmPath(crm, `/super-admin/${slug}`)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="AI Governance Overview"
        description="Which AI models are in use, how they are doing, which guardrails are on, and what needs a human decision. Common to both CRMs. Figures come from the sample data and are consistent with AI Management and the AI Activity Logs."
        crumbs={sectionCrumbs(crm, 'AI Models & Predictive Governance', 'AI Governance Overview')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid>
        <StatCard
          label="AI models in use"
          value={deployed.length}
          hint={`${models.rows.length} registered`}
          icon={BotIcon}
        />
        <StatCard
          label="Active models"
          value={deployed.filter((m) => m.approval === 'APPROVED').length}
          hint="Deployed and approved"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Monitored workflows"
          value={features.size + 6}
          hint={`${features.size} AI features and 6 call flows`}
          icon={WorkflowIcon}
        />
        <StatCard
          label="Governance alerts"
          value={openAlerts}
          hint={`${guardrailEvents.length} guardrail events, ${pendingModels.length} to review`}
          icon={AlertTriangleIcon}
          valueClassName={openAlerts ? 'text-destructive' : undefined}
        />
      </StatGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <ColumnsCard
          title="Model usage"
          description="Runs and blocked runs for each model (sample data)."
          data={byModel}
          series={[
            { key: 'runs', label: 'Runs', color: 'var(--chart-1)' },
            { key: 'blocked', label: 'Blocked', color: 'var(--chart-4)' },
          ]}
          isMoney={false}
        />
        <BreakdownCard
          title="Events by risk level"
          description="Every AI event, graded by the risk of what happened."
          items={byRisk}
          isMoney={false}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <BreakdownCard
          title="Busiest AI features"
          description="The six features with the most events."
          items={topFeatures}
          isMoney={false}
        />
        <Card>
          <CardHeader>
            <CardTitle>Policy and guardrails</CardTitle>
            <CardDescription>
              The platform guardrails of AI governance. They are changed in{' '}
              <Link className="text-primary underline-offset-4 hover:underline" href={link('settings')}>
                Settings
              </Link>
              .
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ul className="flex flex-col divide-y" aria-label="Guardrails">
              {guardrails.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>{g.description}</span>
                  <StatusBadge tone={g.value === true ? 'success' : 'danger'}>
                    {g.value === true ? 'Enforced' : 'Not enforced'}
                  </StatusBadge>
                </li>
              ))}
            </ul>
            <div>
              <p className="mb-2 text-sm font-medium">Pending reviews</p>
              <ul className="flex flex-col gap-1 text-sm" aria-label="Pending reviews">
                <li>
                  {pendingModels.length} model(s) waiting for approval:{' '}
                  <Link
                    className="text-primary underline-offset-4 hover:underline"
                    href={link('ai-management')}
                  >
                    AI Management
                  </Link>
                </li>
                <li>{reviews} AI event(s) that need a human review</li>
                <li>
                  {pendingRuns.length} call-flow run(s) waiting for approval:{' '}
                  <Link
                    className="text-primary underline-offset-4 hover:underline"
                    href={link('ai-call-flows')}
                  >
                    AI Call Flows
                  </Link>
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Alerts and reviews</CardTitle>
          <CardDescription>
            Blocked or warned AI events and the ones that need a human review, newest first. All events are in
            the{' '}
            <Link className="text-primary underline-offset-4 hover:underline" href={link('ai-activity-logs')}>
              AI Activity Logs
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResourceView<AiEventRow>
            data={alerts}
            noun="alerts"
            caption="AI governance alerts and reviews"
            searchLabel="Search alerts"
            searchPlaceholder="Search by event, model or result"
            searchText={(e) => `${e.feature} ${e.summary} ${e.reasoning} ${e.id}`}
            rowLabel={(e) => e.id}
            emptyIcon={ShieldCheckIcon}
            pageSize={6}
            sortValues={{
              at: (e) => Date.parse(e.at),
              feature: (e) => e.feature,
              status: (e) => e.status,
              risk: (e) => e.risk,
            }}
            initialSort={{ columnId: 'at', direction: 'desc' }}
            filters={[
              {
                id: 'kind',
                label: 'Kind',
                allLabel: 'All kinds',
                options: kindOptions,
                predicate: (e, v) => e.kind === v,
              },
              {
                id: 'status',
                label: 'Status',
                allLabel: 'All statuses',
                options: eventStatusOptions.filter((o) => o.value !== 'SUCCESS'),
                predicate: (e, v) => e.status === v,
              },
              {
                id: 'risk',
                label: 'Risk',
                allLabel: 'Any risk',
                options: riskOptions,
                predicate: (e, v) => e.risk === v,
              },
            ]}
            columns={aiEventColumns}
            actions={(e, view) => [{ label: 'Inspect event', icon: EyeIcon, onSelect: () => view.open(e) }]}
            details={{
              title: (e) => <span>{humanize(e.feature)}</span>,
              description: (e) => `${KIND_LABEL[e.kind]} · ${e.id}`,
              body: (e) => <AiEventDetails event={e} />,
            }}
          />
        </CardContent>
      </Card>
      <p className="text-muted-foreground flex items-center gap-2 text-xs">
        <ActivityIcon aria-hidden className="size-3.5" />
        <span>
          Total events in the sample data: {num(aiEventRows.length)}. <RiskBadge value="LOW" /> events are not
          listed as alerts.
        </span>
      </p>
    </div>
  )
}
