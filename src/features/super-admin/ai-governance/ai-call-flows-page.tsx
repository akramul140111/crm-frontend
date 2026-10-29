'use client'

import {
  AudioLinesIcon,
  CheckCircle2Icon,
  EyeIcon,
  HistoryIcon,
  PauseIcon,
  PlayIcon,
  PhoneOffIcon,
  WorkflowIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { modelName } from '@/features/super-admin/ai-governance/ai-parts'
import { ProductBadges, makeBadge, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { callFlowRows, flowById, flowRunRows, type CallFlowRow, type FlowRunRow } from '@/mocks/admin-ops/ai'

const FLOW_STATUS = { ACTIVE: 'Active', PAUSED: 'Paused', DRAFT: 'Draft' } as const
const FlowBadge = makeBadge(FLOW_STATUS, { ACTIVE: 'success', PAUSED: 'info', DRAFT: 'warning' })
const RUN_STATUS = {
  COMPLETED: 'Completed',
  SCHEDULED: 'Scheduled',
  CANCELLED: 'Cancelled',
  BLOCKED_NO_CONSENT: 'Blocked: no consent',
  DEFERRED: 'Deferred',
} as const
const RunBadge = makeBadge(RUN_STATUS, {
  COMPLETED: 'success',
  SCHEDULED: 'info',
  CANCELLED: 'neutral',
  BLOCKED_NO_CONSENT: 'danger',
  DEFERRED: 'warning',
})
const STEP_KIND_LABEL: Record<string, string> = {
  GREETING: 'Greeting',
  DISCLOSURE: 'Recording disclosure',
  CONSENT_CHECK: 'Consent check',
  CALL_WINDOW_CHECK: 'Calling-window check',
  QUALIFY: 'Qualify',
  SCHEDULE: 'Schedule',
  HANDOFF: 'Hand over',
  VOICEMAIL: 'Voicemail',
  END: 'End',
}

/**
 * AI call flows: the steps, checks and branches of an automated call, and a history of runs. Common to both CRMs; each
 * flow says which CRM products it serves. Everything is a mock: no call is placed, no telephony is changed, and
 * "Simulate a run" only adds a record to the history in this tab.
 */
export function AiCallFlowsPage({ crm }: { crm: CrmModule }) {
  const flows = useCollection<CallFlowRow>('ai-call-flows', callFlowRows)
  const runs = useCollection<FlowRunRow>('ai-flow-runs', flowRunRows)
  const [toPause, setToPause] = useState<CallFlowRow | null>(null)
  const flowName = (id: string) => flowById(id)?.name ?? id

  const setStatus = (flow: CallFlowRow, status: CallFlowRow['status']) => {
    flows.patch(flow.id, { status, updatedAt: flows.now() })
    notify.success(
      status === 'ACTIVE' ? 'Flow enabled' : 'Flow paused',
      `${flow.name} was changed in this session only. No call was placed.`,
    )
  }
  const simulate = (flow: CallFlowRow) => {
    if (flow.status !== 'ACTIVE') {
      notify.error('Enable the flow first', 'Only an active flow can be simulated.')
      return
    }
    runs.add({
      id: runs.nextId('flow_run'),
      flowId: flow.id,
      tenantId: 'tenant_001',
      scheduledFor: runs.now(),
      status: 'SCHEDULED',
      approvalStatus: 'PENDING',
      callWindow: 'PASS',
      outcome: 'Simulated: waiting for approval. No call is placed.',
      durationSeconds: 0,
      mock: true,
    })
    notify.success('Run simulated', 'A pending run was added to the history. No call is placed.')
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="AI Call Flows"
        description="The steps, consent and calling-window checks and branches of AI-assisted calls, with a history of runs. Common to both CRMs. Nothing here places a real call."
        crumbs={sectionCrumbs(crm, 'AI Models & Predictive Governance', 'AI Call Flows')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid>
        <StatCard label="Call flows" value={flows.rows.length} hint="Every status" icon={WorkflowIcon} />
        <StatCard
          label="Active"
          value={flows.rows.filter((f) => f.status === 'ACTIVE').length}
          hint="Enabled"
          icon={CheckCircle2Icon}
        />
        <StatCard label="Runs" value={runs.rows.length} hint="In the history" icon={HistoryIcon} />
        <StatCard
          label="Blocked runs"
          value={runs.rows.filter((r) => r.status === 'BLOCKED_NO_CONSENT').length}
          hint="Stopped for no consent"
          icon={PhoneOffIcon}
        />
      </StatGrid>
      <Tabs defaultValue="flows" className="gap-4">
        <TabsList>
          <TabsTrigger value="flows">Flows</TabsTrigger>
          <TabsTrigger value="runs">Execution history</TabsTrigger>
        </TabsList>
        <TabsContent value="flows">
          <ResourceView<CallFlowRow>
            data={flows}
            noun="flows"
            caption="AI call flows"
            searchLabel="Search flows"
            searchPlaceholder="Search by name, purpose or trigger"
            searchText={(f) => `${f.name} ${f.purpose} ${f.trigger} ${modelName(f.modelId)}`}
            rowLabel={(f) => f.name}
            emptyIcon={AudioLinesIcon}
            sortValues={{
              name: (f) => f.name,
              status: (f) => f.status,
              steps: (f) => f.steps.length,
              updated: (f) => Date.parse(f.updatedAt),
            }}
            initialSort={{ columnId: 'name', direction: 'asc' }}
            filters={[
              {
                id: 'status',
                label: 'Status',
                allLabel: 'All statuses',
                options: optionsOf(FLOW_STATUS),
                predicate: (f, v) => f.status === v,
              },
              {
                id: 'product',
                label: 'CRM product',
                allLabel: 'Both products',
                options: [
                  { value: 'MORTGAGE', label: 'Mortgage CRM' },
                  { value: 'REALTOR', label: 'Realtor CRM' },
                ],
                predicate: (f, v) => f.products.includes(v as 'MORTGAGE'),
              },
            ]}
            columns={(view) => [
              {
                id: 'name',
                header: 'Flow',
                sortable: true,
                className: 'whitespace-normal',
                cell: (f) => (
                  <div className="flex min-w-0 flex-col">
                    <button
                      type="button"
                      className="text-primary text-left underline-offset-4 hover:underline"
                      onClick={() => view.open(f)}
                    >
                      {f.name}
                    </button>
                    <span className="text-muted-foreground line-clamp-1 text-xs">{f.purpose}</span>
                  </div>
                ),
              },
              {
                id: 'model',
                header: 'Model',
                hideBelow: 'lg',
                className: 'whitespace-normal',
                cell: (f) => modelName(f.modelId),
              },
              {
                id: 'product',
                header: 'Product',
                hideBelow: 'md',
                cell: (f) => <ProductBadges products={f.products} />,
              },
              {
                id: 'steps',
                header: 'Steps',
                sortable: true,
                hideBelow: 'sm',
                className: 'tabular-nums',
                cell: (f) => f.steps.length,
              },
              { id: 'status', header: 'Status', sortable: true, cell: (f) => <FlowBadge value={f.status} /> },
            ]}
            actions={(flow, view) => [
              { label: 'View flow', icon: EyeIcon, onSelect: () => view.open(flow) },
              flow.status === 'ACTIVE'
                ? { label: 'Pause', icon: PauseIcon, onSelect: () => setToPause(flow) }
                : { label: 'Enable', icon: PlayIcon, onSelect: () => setStatus(flow, 'ACTIVE') },
              {
                label: 'Simulate a run',
                icon: AudioLinesIcon,
                separated: true,
                onSelect: () => simulate(flow),
              },
            ]}
            details={{
              title: (f) => (
                <>
                  <span>{f.name}</span>
                  <FlowBadge value={f.status} />
                </>
              ),
              description: (f) => f.purpose,
              body: (f) => {
                const history = runs.rows.filter((r) => r.flowId === f.id)
                return (
                  <>
                    <DetailList
                      items={[
                        { label: 'Flow ID', value: <span className="font-mono text-xs">{f.id}</span> },
                        { label: 'Model', value: modelName(f.modelId) },
                        { label: 'CRM product', value: <ProductBadges products={f.products} /> },
                        { label: 'Starts when', value: f.trigger },
                        {
                          label: 'Approval',
                          value:
                            f.approvalMode === 'PRE_APPROVAL'
                              ? 'Staff approve each call first'
                              : 'Staff review after the call',
                        },
                        { label: 'Script', value: f.scriptTemplateId ?? 'None' },
                        { label: 'Updated', value: formatDate(f.updatedAt) },
                      ]}
                    />
                    <DetailsSection title={`Steps and branches (${f.steps.length})`}>
                      <ol className="flex flex-col gap-2" aria-label="Flow steps">
                        {f.steps.map((s, i) => (
                          <li key={s.id} className="rounded-lg border p-3 text-sm">
                            <p className="flex flex-wrap items-center gap-2 font-medium">
                              {i + 1}. {s.label}
                              <Badge variant="secondary">{STEP_KIND_LABEL[s.kind]}</Badge>
                            </p>
                            {s.condition && (
                              <p className="text-muted-foreground">Continues if: {s.condition}</p>
                            )}
                            {s.otherwise && <p className="text-muted-foreground">Otherwise: {s.otherwise}</p>}
                          </li>
                        ))}
                      </ol>
                    </DetailsSection>
                    <DetailsSection title={`Recent runs (${history.length})`}>
                      {history.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No runs yet.</p>
                      ) : (
                        <ul className="flex flex-col gap-1 text-sm">
                          {history.slice(0, 5).map((r) => (
                            <li key={r.id} className="flex flex-wrap justify-between gap-2">
                              <span>{formatDateTime(r.scheduledFor)}</span>
                              <RunBadge value={r.status} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </DetailsSection>
                    <Alert>
                      <AlertDescription>
                        Mock: no call is placed and telephony is not changed. Every real call would still need
                        consent and a calling-window check.
                      </AlertDescription>
                    </Alert>
                  </>
                )
              },
              footer: (f) => (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => simulate(f)}>
                    Simulate a run
                  </Button>
                  {f.status === 'ACTIVE' ? (
                    <Button variant="outline" onClick={() => setToPause(f)}>
                      Pause flow
                    </Button>
                  ) : (
                    <Button onClick={() => setStatus(f, 'ACTIVE')}>Enable flow</Button>
                  )}
                </div>
              ),
            }}
          />
        </TabsContent>
        <TabsContent value="runs">
          <ResourceView<FlowRunRow>
            data={runs}
            noun="runs"
            caption="AI call flow execution history"
            searchLabel="Search runs"
            searchPlaceholder="Search by flow, tenant or outcome"
            searchText={(r) => `${flowName(r.flowId)} ${tenantName(r.tenantId)} ${r.outcome} ${r.id}`}
            rowLabel={(r) => r.id}
            emptyIcon={HistoryIcon}
            dateFilter={{ label: 'Run', value: (r) => r.scheduledFor }}
            sortValues={{
              when: (r) => Date.parse(r.scheduledFor),
              flow: (r) => flowName(r.flowId),
              status: (r) => r.status,
            }}
            initialSort={{ columnId: 'when', direction: 'desc' }}
            filters={[
              {
                id: 'status',
                label: 'Run status',
                allLabel: 'All statuses',
                options: optionsOf(RUN_STATUS),
                predicate: (r, v) => r.status === v,
              },
              {
                id: 'flow',
                label: 'Flow',
                allLabel: 'All flows',
                options: callFlowRows.map((f) => ({ value: f.id, label: f.name })),
                predicate: (r, v) => r.flowId === v,
              },
            ]}
            columns={() => [
              {
                id: 'when',
                header: 'Scheduled',
                sortable: true,
                cell: (r) => formatDateTime(r.scheduledFor),
              },
              {
                id: 'flow',
                header: 'Flow',
                sortable: true,
                className: 'whitespace-normal',
                cell: (r) => flowName(r.flowId),
              },
              { id: 'tenant', header: 'Tenant', hideBelow: 'lg', cell: (r) => tenantName(r.tenantId) },
              {
                id: 'approval',
                header: 'Approval',
                hideBelow: 'md',
                cell: (r) => humanize(r.approvalStatus),
              },
              { id: 'status', header: 'Status', sortable: true, cell: (r) => <RunBadge value={r.status} /> },
              {
                id: 'outcome',
                header: 'Outcome',
                hideBelow: 'xl',
                className: 'whitespace-normal',
                cell: (r) => r.outcome,
              },
            ]}
          />
        </TabsContent>
      </Tabs>
      <ConfirmDialog
        open={toPause !== null}
        onOpenChange={(open) => !open && setToPause(null)}
        title={`Pause ${toPause?.name ?? 'this flow'}?`}
        description="No new runs would be scheduled. In this prototype only this tab changes: no calls are affected."
        confirmLabel="Pause flow"
        destructive
        onConfirm={() => toPause && setStatus(toPause, 'PAUSED')}
      />
    </div>
  )
}
