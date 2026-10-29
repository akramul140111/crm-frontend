'use client'

import {
  BotIcon,
  CheckCircle2Icon,
  EyeIcon,
  GaugeIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  SendIcon,
  ShieldCheckIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  ApprovalBadge,
  ModelStatusBadge,
  RiskBadge,
  approvalOptions,
  modelStatusOptions,
  riskOptions,
} from '@/features/super-admin/ai-governance/ai-parts'
import { FormDialog, type FieldSpec, type FormValues } from '@/features/super-admin/admin-ops/form-dialog'
import { clip, num, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatDate, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import { aiModelRows, type AiModelRow, type ApprovalStatus, type RiskLevel } from '@/mocks/admin-ops/ai'

const PURPOSES = [
  'LEAD_SCORING',
  'CONVERSION_PREDICTION',
  'DOCUMENT_INTELLIGENCE',
  'LENDER_RANKING',
  'SUMMARIZATION_DRAFTING',
  'CHANNEL_ORCHESTRATION',
].map((v) => ({ value: v, label: humanize(v) }))

const fields = (rows: readonly AiModelRow[], editing: AiModelRow | null): FieldSpec[] => [
  {
    name: 'name',
    label: 'Model name',
    type: 'text',
    required: true,
    validate: (v) =>
      rows.some((r) => r.id !== editing?.id && r.name.toLowerCase() === String(v).trim().toLowerCase())
        ? 'A model with this name is already registered'
        : null,
  },
  { name: 'purpose', label: 'Purpose', type: 'select', required: true, options: PURPOSES },
  {
    name: 'provider',
    label: 'Provider',
    type: 'text',
    required: true,
    help: 'A label only. No provider is connected.',
  },
  {
    name: 'version',
    label: 'Version',
    type: 'text',
    required: true,
    validate: (v) =>
      /^[\w.\-]{1,20}$/.test(String(v).trim())
        ? null
        : 'Use letters, numbers, dots and dashes, up to 20 characters',
  },
  { name: 'risk', label: 'Risk level', type: 'select', required: true, options: riskOptions },
  {
    name: 'hitl',
    label: 'Staff must review before outreach',
    type: 'switch',
    help: 'Human-in-the-loop for anything the model drafts for a contact.',
  },
]

/**
 * The AI model registry. Models are common to both CRMs; the activity of each model, the Overview and the AI Activity
 * Logs all read the same sample data. Activating, deactivating and the review steps change this tab only: no provider
 * is called and no model is trained or deployed.
 */
export function AiManagementPage({ crm }: { crm: CrmModule }) {
  const data = useCollection<AiModelRow>('ai-models', aiModelRows)
  const [form, setForm] = useState<{ row: AiModelRow | null } | null>(null)
  const [toDeactivate, setToDeactivate] = useState<AiModelRow | null>(null)
  const rows = data.rows

  const setApproval = (row: AiModelRow, approval: ApprovalStatus, title: string) => {
    data.patch(row.id, { approval, reviewNote: title })
    notify.success(title, `${row.name} was changed in this session only.`)
  }
  const activate = (row: AiModelRow) => {
    if (row.approval !== 'APPROVED') {
      notify.error(
        'Cannot activate yet',
        'A model has to be approved after review before it can be deployed.',
      )
      return
    }
    data.patch(row.id, { status: 'DEPLOYED', deployedAt: data.now() })
    notify.success(`${row.name} activated`, 'Simulated: nothing was deployed.')
  }
  const submit = (values: FormValues) => {
    const editing = form?.row ?? null
    const common = {
      name: String(values.name).trim(),
      purpose: String(values.purpose),
      provider: String(values.provider).trim(),
      version: String(values.version).trim(),
      risk: values.risk as RiskLevel,
      hitlRequiredForOutreach: values.hitl === true,
    }
    if (editing) {
      data.patch(editing.id, common)
      notify.success('Model saved', `${common.name} was changed in this session only.`)
    } else {
      data.add({
        id: data.nextId('ai_model'),
        ...common,
        status: 'TRAINING',
        approval: 'NOT_SUBMITTED',
        blocksRateQuotes: true,
        blocksUnderwritingDecisions: true,
        blocksLegalAdvice: true,
        metric: 'No metric yet',
        trainingDatasetRef: 'Not set',
        runs: 0,
        blockedRuns: 0,
        avgLatencyMs: 0,
        tokens: 0,
        deployedAt: null,
        reviewNote: '',
      })
      notify.success(
        'Model registered',
        'It starts in training and has to be reviewed and approved before it can be activated.',
      )
    }
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="AI Management"
        description="The registry of AI models: provider, version, risk, review and approval, and how each is used. Common to both CRMs. No model is called or deployed from here."
        crumbs={sectionCrumbs(crm, 'AI Models & Predictive Governance', 'AI Management')}
        badge={<CrmBadge crm={crm} />}
        actions={
          <Button onClick={() => setForm({ row: null })}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            Register model
          </Button>
        }
      />
      <StatGrid>
        <StatCard label="Registered models" value={rows.length} hint="In the registry" icon={BotIcon} />
        <StatCard
          label="Deployed"
          value={rows.filter((r) => r.status === 'DEPLOYED').length}
          hint="Active and approved"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Awaiting review"
          value={rows.filter((r) => r.approval === 'PENDING_REVIEW').length}
          hint="Submitted for approval"
          icon={ShieldCheckIcon}
        />
        <StatCard
          label="Model runs"
          value={num(rows.reduce((n, r) => n + r.runs, 0))}
          hint="Executions and call-flow runs"
          icon={GaugeIcon}
        />
      </StatGrid>
      <ResourceView<AiModelRow>
        data={data}
        noun="models"
        caption="AI model registry"
        searchLabel="Search models"
        searchPlaceholder="Search by name, purpose or provider"
        searchText={(r) => `${r.name} ${r.purpose} ${r.provider} ${r.version}`}
        rowLabel={(r) => r.name}
        emptyIcon={BotIcon}
        pageSize={7}
        sortValues={{
          name: (r) => r.name,
          status: (r) => r.status,
          risk: (r) => r.risk,
          runs: (r) => r.runs,
          version: (r) => r.version,
        }}
        initialSort={{ columnId: 'name', direction: 'asc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: modelStatusOptions,
            predicate: (r, v) => r.status === v,
          },
          {
            id: 'approval',
            label: 'Approval',
            allLabel: 'Any approval',
            options: approvalOptions,
            predicate: (r, v) => r.approval === v,
          },
          {
            id: 'risk',
            label: 'Risk',
            allLabel: 'Any risk',
            options: riskOptions,
            predicate: (r, v) => r.risk === v,
          },
        ]}
        exportColumns={[
          { header: 'Model', value: (r) => r.name },
          { header: 'Version', value: (r) => r.version },
          { header: 'Status', value: (r) => r.status },
          { header: 'Approval', value: (r) => r.approval },
          { header: 'Risk', value: (r) => r.risk },
          { header: 'Runs', value: (r) => r.runs },
        ]}
        exportName="ai-models.csv"
        columns={(view) => [
          {
            id: 'name',
            header: 'Model',
            sortable: true,
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(r)}
                >
                  {r.name}
                </button>
                <span className="text-muted-foreground text-xs">
                  {humanize(r.purpose)} · v{r.version}
                </span>
              </div>
            ),
          },
          {
            id: 'provider',
            header: 'Provider',
            hideBelow: 'xl',
            className: 'whitespace-normal',
            cell: (r) => r.provider,
          },
          {
            id: 'status',
            header: 'Status',
            sortable: true,
            cell: (r) => <ModelStatusBadge value={r.status} />,
          },
          {
            id: 'approval',
            header: 'Approval',
            hideBelow: 'md',
            cell: (r) => <ApprovalBadge value={r.approval} />,
          },
          {
            id: 'risk',
            header: 'Risk',
            sortable: true,
            hideBelow: 'lg',
            cell: (r) => <RiskBadge value={r.risk} />,
          },
          {
            id: 'runs',
            header: 'Runs',
            sortable: true,
            hideBelow: 'sm',
            className: 'tabular-nums',
            cell: (r) => num(r.runs),
          },
        ]}
        actions={(row, view) => {
          const list = [
            { label: 'View details', icon: EyeIcon, onSelect: () => view.open(row) },
            { label: 'Edit configuration', icon: PencilIcon, onSelect: () => setForm({ row }) },
          ]
          if (row.approval === 'NOT_SUBMITTED' || row.approval === 'REJECTED')
            list.push({
              label: 'Submit for review',
              icon: SendIcon,
              onSelect: () => setApproval(row, 'PENDING_REVIEW', 'Submitted for review'),
            })
          if (row.approval === 'PENDING_REVIEW') {
            list.push({
              label: 'Approve',
              icon: ThumbsUpIcon,
              onSelect: () => setApproval(row, 'APPROVED', 'Model approved'),
            })
            list.push({
              label: 'Reject',
              icon: ThumbsDownIcon,
              onSelect: () => setApproval(row, 'REJECTED', 'Model rejected'),
            })
          }
          if (row.status === 'DEPLOYED')
            list.push({ label: 'Deactivate', icon: PauseIcon, onSelect: () => setToDeactivate(row) })
          else list.push({ label: 'Activate', icon: PlayIcon, onSelect: () => activate(row) })
          return list
        }}
        details={{
          title: (r) => (
            <>
              <span>{r.name}</span>
              <ModelStatusBadge value={r.status} />
            </>
          ),
          description: (r) => `${humanize(r.purpose)} · version ${r.version}`,
          body: (r) => (
            <>
              <div className="flex flex-wrap gap-2">
                <ApprovalBadge value={r.approval} />
                <RiskBadge value={r.risk} />
              </div>
              <DetailList
                items={[
                  { label: 'Model ID', value: <span className="font-mono text-xs">{r.id}</span> },
                  { label: 'Provider', value: r.provider },
                  { label: 'Deployed', value: r.deployedAt ? formatDate(r.deployedAt) : 'Not deployed' },
                  { label: 'Quality metric', value: r.metric },
                  {
                    label: 'Training dataset',
                    value: <span className="font-mono text-xs break-all">{r.trainingDatasetRef}</span>,
                  },
                  { label: 'Review note', value: r.reviewNote || 'None' },
                ]}
              />
              <DetailsSection title="Usage and performance (sample data)">
                <DetailList
                  items={[
                    { label: 'Runs', value: num(r.runs) },
                    { label: 'Blocked runs', value: r.blockedRuns },
                    {
                      label: 'Average latency',
                      value: r.avgLatencyMs ? `${r.avgLatencyMs} ms` : 'No timed runs',
                    },
                    { label: 'Tokens used', value: num(r.tokens) },
                  ]}
                />
              </DetailsSection>
              <DetailsSection title="Governance settings">
                <ul className="flex flex-col gap-1 text-sm">
                  <li>
                    Staff review before outreach: {r.hitlRequiredForOutreach ? 'Required' : 'Not required'}
                  </li>
                  <li>Blocks interest-rate quotes: {r.blocksRateQuotes ? 'Yes' : 'No'}</li>
                  <li>Blocks underwriting decisions: {r.blocksUnderwritingDecisions ? 'Yes' : 'No'}</li>
                  <li>Blocks legal advice: {r.blocksLegalAdvice ? 'Yes' : 'No'}</li>
                </ul>
              </DetailsSection>
              <Alert>
                <AlertDescription>
                  Simulation only. No AI provider is called and nothing is trained or deployed.
                </AlertDescription>
              </Alert>
            </>
          ),
          footer: (r) => (
            <Button variant="outline" onClick={() => setForm({ row: r })}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit configuration
            </Button>
          ),
        }}
      />
      <FormDialog
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
        title={form?.row ? `Edit ${form.row.name}` : 'Register a model'}
        description="A registry entry only. Saved in this session."
        fields={fields(rows, form?.row ?? null)}
        initial={{
          name: form?.row?.name ?? '',
          purpose: form?.row?.purpose ?? '',
          provider: form?.row?.provider ?? '',
          version: form?.row?.version ?? '',
          risk: form?.row?.risk ?? 'MEDIUM',
          hitl: form?.row?.hitlRequiredForOutreach ?? true,
        }}
        submitLabel={form?.row ? 'Save changes' : 'Register model'}
        onSubmit={submit}
      />
      <ConfirmDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => !open && setToDeactivate(null)}
        title={`Deactivate ${toDeactivate?.name ?? 'this model'}?`}
        description={
          toDeactivate
            ? `${clip(toDeactivate.name)} has ${toDeactivate.runs} runs in the sample data. Features that use it would stop. In this prototype only this tab changes.`
            : ''
        }
        confirmLabel="Deactivate"
        destructive
        onConfirm={() => {
          if (!toDeactivate) return
          data.patch(toDeactivate.id, { status: 'DEACTIVATED' })
          notify.success(`${toDeactivate.name} deactivated`, 'Simulated: nothing was changed in production.')
        }}
      />
    </div>
  )
}
