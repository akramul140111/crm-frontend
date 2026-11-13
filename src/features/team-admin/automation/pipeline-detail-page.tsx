'use client'

import {
  ArrowLeftIcon,
  BoltIcon,
  CircleDollarSignIcon,
  CopyIcon,
  GitBranchIcon,
  HistoryIcon,
  LayersIcon,
  ListChecksIcon,
  LockIcon,
  PencilIcon,
  PowerIcon,
  TimerIcon,
  Trash2Icon,
  UsersRoundIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyResults } from '@/components/admin/empty-results'
import { notify } from '@/components/admin/notify'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  PIPELINE_TYPE_LABEL,
  PipelineStatusBadge,
} from '@/features/super-admin/pipeline-builder/shared/labels'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import {
  pipelineLeadRows,
  pipelineTotals,
  stageStats,
} from '@/features/team-admin/automation/pipeline-detail-data'
import {
  AutomationsTab,
  HistoryTab,
  LeadsTab,
  OverviewTab,
  StagesTab,
} from '@/features/team-admin/automation/pipeline-detail-sections'
import { PipelineFormDialog } from '@/features/team-admin/automation/pipeline-form-dialog'
import { StageTasksView } from '@/features/team-admin/automation/pipeline-extras-views'
import { pipelineHref } from '@/features/team-admin/automation/pipeline-href'
import { usePipelineActions } from '@/features/team-admin/automation/use-pipeline-actions'
import {
  useTenantAutomation,
  type TenantAutomation,
} from '@/features/team-admin/automation/use-tenant-automation'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { usd } from '@/features/team-admin/people/users/format'
import type { Pipeline } from '@/mocks/pipeline-builder/types'

const PIPELINES_PATH = '/team-admin/pipelines'

function Kpi({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: LucideIcon
  label: string
  value: React.ReactNode
  note?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="pipeline-kpi">
      <span className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
        <p className="text-xl leading-tight font-semibold tabular-nums">{value}</p>
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
    </div>
  )
}

/**
 * One pipeline's own page, `/team-admin/<crm>/pipelines/<id>`, for both CRMs: its stages with the leads in each and how
 * they are doing against the time limits, the leads, the tasks a stage gives, the automations tied to it and its history.
 * A person with permission can edit it, switch it on or off, copy it and delete it; a pipeline a partner locked can be read
 * only. A pipeline of another organization or CRM, or one that does not exist, is "not found".
 */
export function PipelineDetailPage({ pipelineId }: { pipelineId: string }) {
  const scope = useTenantAutomation()
  if (!scope) return <ComingSoonSkeleton />
  const pipeline = scope.pipelines.find((p) => p.id === pipelineId)
  if (!pipeline) return <PipelineNotFound scope={scope} />
  return <PipelineDetailView scope={scope} pipeline={pipeline} />
}

function PipelineNotFound({ scope }: { scope: TenantAutomation }) {
  const crm = scope.tasks.people.crm
  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <EmptyResults
        icon={GitBranchIcon}
        title="Pipeline not found"
        description="This pipeline does not exist, or does not belong to your organization or this CRM."
        action={
          <Link
            href={crmPath(crm, PIPELINES_PATH)}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to Pipelines
          </Link>
        }
      />
    </div>
  )
}

function PipelineDetailView({ scope, pipeline }: { scope: TenantAutomation; pipeline: Pipeline }) {
  const router = useRouter()
  const { people } = scope.tasks
  const crm = people.crm
  const actions = usePipelineActions(scope)
  const [editing, setEditing] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const editable = !pipeline.isLocked
  const canUpdate = editable && people.can('pipeline:update')
  const canCreate = editable && people.can('pipeline:create')
  const canDelete = editable && people.can('pipeline:delete')

  const rows = useMemo(
    () => pipelineLeadRows(pipeline, scope.leads.allLeads),
    [pipeline, scope.leads.allLeads],
  )
  const stats = useMemo(
    () => stageStats(pipeline, rows, scope.stageTasks, scope.own),
    [pipeline, rows, scope.stageTasks, scope.own],
  )
  const totals = useMemo(() => pipelineTotals(rows), [rows])
  const template = scope.allTemplates.find((t) => t.id === pipeline.templateId)
  const automations = scope.automations.filter((a) => a.pipelineId === pipeline.id)
  const stageTaskCount = scope.stageTasks.filter((t) => t.pipelineId === pipeline.id).length
  const requiredTasks = scope.stageTasks.filter((t) => t.pipelineId === pipeline.id && t.isMandatory).length
  const versionCount = scope.versions.filter((v) => v.pipelineId === pipeline.id).length

  const tabs = [
    { value: 'overview', label: 'Overview', icon: LayersIcon },
    { value: 'stages', label: 'Stages', icon: GitBranchIcon },
    { value: 'leads', label: `Leads (${rows.length})`, icon: UsersRoundIcon },
    { value: 'tasks', label: `Stage tasks (${stageTaskCount})`, icon: ListChecksIcon },
    { value: 'automations', label: `Automations (${automations.length})`, icon: BoltIcon },
    { value: 'history', label: `History (${versionCount})`, icon: HistoryIcon },
  ] as const
  const asked = useSearchParams().get('tab')
  const [tab, setTab] = useState<string>(() => tabs.find((t) => t.value === asked)?.value ?? 'overview')

  const tryDelete = () => {
    const problem = actions.deleteProblem(pipeline)
    if (problem) notify.error('Cannot delete', problem)
    else setDeleting(true)
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/dashboard')} />}>
              Team Admin
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Pipelines &amp; Automation</BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(crm, PIPELINES_PATH)} />}>Pipelines</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{pipeline.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="overflow-hidden py-0" data-slot="pipeline-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              <GitBranchIcon aria-hidden className="size-7" />
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">{pipeline.name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <PipelineStatusBadge status={pipeline.status} />
                <Badge variant="outline">{PIPELINE_TYPE_LABEL[pipeline.pipelineType]}</Badge>
                <Badge variant="secondary" className="tabular-nums">
                  v{pipeline.version}
                </Badge>
                {pipeline.isLocked && (
                  <Badge variant="secondary" className="gap-1">
                    <LockIcon className="size-3" aria-hidden />
                    Locked by your partner
                  </Badge>
                )}
              </div>
              {pipeline.description && (
                <p className="text-muted-foreground text-sm">{pipeline.description}</p>
              )}
              <p className="text-muted-foreground text-xs">
                {pipeline.stages.length} stages · Made from {template?.name ?? pipeline.templateId} · Created
                by {scope.nameOf(pipeline.createdByUserId)} on {formatDate(pipeline.createdAt)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={crmPath(crm, PIPELINES_PATH)}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to Pipelines
            </Link>
            {canUpdate && (
              <Button size="sm" onClick={() => setEditing(true)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit pipeline
              </Button>
            )}
            {canCreate && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => router.push(pipelineHref(crm, actions.duplicate(pipeline).id))}
              >
                <CopyIcon data-icon="inline-start" aria-hidden />
                Duplicate
              </Button>
            )}
            {canUpdate && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  pipeline.status === 'ACTIVE' ? setToggling(true) : actions.switchStatus(pipeline)
                }
              >
                <PowerIcon data-icon="inline-start" aria-hidden />
                {pipeline.status === 'ACTIVE' ? 'Switch off' : 'Switch on'}
              </Button>
            )}
            {canDelete && (
              <Button size="sm" variant="destructive" onClick={tryDelete}>
                <Trash2Icon data-icon="inline-start" aria-hidden />
                Delete
              </Button>
            )}
          </div>
        </div>
        <div
          role="group"
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5"
          aria-label="Key numbers of the pipeline"
        >
          <Kpi icon={UsersRoundIcon} label="Leads" value={totals.leads} note={`${totals.open} still open`} />
          <Kpi
            icon={CircleDollarSignIcon}
            label="Open value"
            value={usd(totals.openValue)}
            note={`${usd(totals.forecast)} forecast`}
          />
          <Kpi
            icon={TimerIcon}
            label="Past their limit"
            value={totals.late}
            note={totals.late === 0 ? 'Every open lead is in time' : `${totals.stuck} stuck`}
          />
          <Kpi
            icon={BoltIcon}
            label="Automations"
            value={automations.length}
            note={`${automations.filter((a) => a.isActive).length} switched on`}
          />
          <Kpi
            icon={ListChecksIcon}
            label="Stage tasks"
            value={stageTaskCount}
            note={`${requiredTasks} required`}
          />
        </div>
      </Card>

      {pipeline.isLocked && (
        <p
          className="text-muted-foreground bg-muted flex items-center gap-2 rounded-lg px-4 py-3 text-sm"
          role="note"
        >
          <LockIcon className="size-4 shrink-0" aria-hidden />
          Your partner locked this pipeline, so you can read it but not change it.
        </p>
      )}

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Pipeline sections" className="max-w-full">
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              <t.icon aria-hidden className="size-4" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <OverviewTab scope={scope} pipeline={pipeline} stats={stats} totals={totals} template={template} />
        </TabsContent>
        <TabsContent value="stages">
          <StagesTab stats={stats} onEdit={canUpdate ? () => setEditing(true) : undefined} />
        </TabsContent>
        <TabsContent value="leads">
          <LeadsTab scope={scope} pipeline={pipeline} rows={rows} />
        </TabsContent>
        <TabsContent value="tasks">
          <StageTasksView scope={scope} pipelineId={pipeline.id} />
        </TabsContent>
        <TabsContent value="automations">
          <AutomationsTab scope={scope} pipeline={pipeline} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab scope={scope} pipeline={pipeline} />
        </TabsContent>
      </Tabs>

      <PipelineFormDialog scope={scope} pipeline={pipeline} open={editing} onOpenChange={setEditing} />
      <ConfirmDialog
        open={toggling}
        onOpenChange={setToggling}
        title="Switch this pipeline off?"
        description={`${actions.leadCount(pipeline)} open ${actions.leadCount(pipeline) === 1 ? 'lead is' : 'leads are'} in it. They stay where they are, and no new lead is placed in it.`}
        confirmLabel="Switch off"
        destructive
        onConfirm={() => actions.switchStatus(pipeline)}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this pipeline?"
        description="The pipeline, its stages and its stage tasks are removed from this session. This cannot be undone."
        confirmLabel="Delete pipeline"
        destructive
        onConfirm={() => {
          actions.remove(pipeline)
          router.push(crmPath(crm, PIPELINES_PATH))
        }}
      />
    </div>
  )
}
