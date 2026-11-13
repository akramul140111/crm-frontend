'use client'

import { BotIcon, CheckCircle2Icon, EyeIcon, GaugeIcon, ShieldAlertIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { buttonVariants, Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { fullName } from '@/features/team-admin/people/people-data'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import {
  byFeature,
  draftStats,
  featureLabel,
  runStats,
  suggestionStats,
} from '@/features/team-admin/reports/ai-agent-model'
import { reportCrumbs } from '@/features/team-admin/reports/reports-ui'
import { bucketCounts, percentChange, sum } from '@/lib/trend'
import { communicationNow } from '@/redux/communication/clock'
import { useAppSelector } from '@/redux/hooks'
import { selectDrafts } from '@/redux/team-admin/ai-drafts-slice'
import {
  aiExecutionLogs,
  aiGuardrailEvents,
  aiModels,
  aiSuggestions,
  aiVoiceCallSchedules,
  type AiExecutionLog,
} from '@/mocks/modules/ai-features'

const PAGE = 12
const seconds = (ms: number | null) =>
  ms === null ? 'None' : ms >= 1000 ? `${Math.round(ms / 100) / 10} s` : `${ms} ms`
const rate = (v: number | null) => (v === null ? 'None' : `${v}%`)

const RUN_TONE: Record<string, StatusTone> = { SUCCESS: 'success', BLOCKED: 'danger' }
const GUARD_TONE: Record<string, StatusTone> = {
  BLOCKED: 'danger',
  ROUTED_TO_HUMAN: 'warning',
  DEFERRED: 'neutral',
}
const SUGGESTION_TONE: Record<string, StatusTone> = {
  ACCEPTED: 'success',
  PENDING: 'warning',
  REJECTED: 'danger',
  OVERRIDDEN: 'neutral',
  EXPIRED: 'neutral',
}
const VOICE_TONE: Record<string, StatusTone> = {
  COMPLETED: 'success',
  SCHEDULED: 'info',
  CANCELLED: 'neutral',
  BLOCKED_NO_CONSENT: 'danger',
}

/**
 * How the AI agents are doing for the organization (documentation 4.2 and 4.9): every run with what went in and what came
 * out, how the drafts fared in review, the guardrails that stopped or routed something to a person, the suggestions people
 * accepted and the voice calls scheduled. Read only: the models and the guardrail rules are managed by the platform.
 */
export function AiAgentPerformancePage() {
  const leads = useTenantLeads()
  if (!leads) return <ComingSoonSkeleton />
  return <AgentView leads={leads} />
}

function AgentView({ leads }: { leads: TenantLeads }) {
  const { people } = leads
  const drafts = useAppSelector(selectDrafts)
  const canDrafts = people.can('ai_draft:read')
  const [feature, setFeature] = useState(ALL)
  const [status, setStatus] = useState(ALL)
  const [shown, setShown] = useState(PAGE)
  const [viewing, setViewing] = useState<string | null>(null)

  const nameOf = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : id ? 'Former member' : 'Nobody'
  }
  const runs = useMemo(
    () =>
      aiExecutionLogs
        .filter((r) => r.tenantId === people.tenantId)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [people.tenantId],
  )
  const stats = runStats(runs)
  // Runs a week over the last eight weeks, and the last four weeks against the four before.
  const weekly = bucketCounts(
    runs.map((r) => r.createdAt),
    communicationNow(),
    8,
    7,
  )
  const runSpark = weekly.length > 1 && sum(weekly) > 0 ? weekly : undefined
  const runTrend = percentChange(sum(weekly.slice(4)), sum(weekly.slice(0, 4)))
  const features = byFeature(runs)
  const filtered = runs.filter(
    (r) => (feature === ALL || r.feature === feature) && (status === ALL || r.status === status),
  )
  const mine = useMemo(() => drafts.filter((d) => d.tenantId === people.tenantId), [drafts, people.tenantId])
  const dStats = draftStats(mine)
  const agents = [...new Set(mine.map((d) => d.draftedForUserId))].map((id) => ({
    id,
    ...draftStats(mine.filter((d) => d.draftedForUserId === id)),
  }))
  const events = aiGuardrailEvents
    .filter((e) => e.tenantId === people.tenantId)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  const guardrails = [...new Set(events.map((e) => e.guardrail))].map((g) => ({
    guardrail: g,
    count: events.filter((e) => e.guardrail === g).length,
    blocked: events.filter((e) => e.guardrail === g && e.action === 'BLOCKED').length,
  }))
  const suggestions = aiSuggestions.filter((s) => s.tenantId === people.tenantId)
  const sStats = suggestionStats(suggestions)
  const voice = aiVoiceCallSchedules
    .filter((v) => v.tenantId === people.tenantId)
    .sort((a, b) => Date.parse(b.scheduledFor) - Date.parse(a.scheduledFor))
  const viewed = runs.find((r) => r.id === viewing) ?? null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="AI Agent Performance"
        description={`What the AI agents did for ${people.tenantName}: every run, how the drafts fared in review, and where a guardrail stepped in.`}
        crumbs={reportCrumbs(people, 'AI Agent Performance')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canDrafts && (
            <Link
              href={crmPath(people.crm, '/team-admin/ai-draft-approvals')}
              className={buttonVariants({ variant: 'outline' })}
            >
              <CheckCircle2Icon data-icon="inline-start" aria-hidden />
              Review drafts
            </Link>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="AI runs"
          value={stats.runs}
          spark={runSpark}
          trend={runTrend === null ? undefined : { value: runTrend, label: 'vs the 4 weeks before' }}
          hint={`${features.length} features, ${stats.tokens.toLocaleString('en-US')} tokens`}
          icon={BotIcon}
        />
        <StatCard
          label="Success rate"
          value={rate(stats.successRate)}
          hint={`${stats.blocked} blocked by a guardrail`}
          icon={CheckCircle2Icon}
          valueClassName={stats.blocked > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Average speed"
          value={seconds(stats.avgLatencyMs)}
          hint="From request to result"
          icon={GaugeIcon}
        />
        <StatCard
          label="Draft approval"
          value={rate(dStats.approvalRate)}
          hint={`${dStats.pending} waiting for a person`}
          icon={ShieldAlertIcon}
        />
      </StatGrid>

      <Tabs defaultValue="runs" className="gap-6">
        <TabsList aria-label="AI views" className="flex-wrap">
          <TabsTrigger value="runs">Runs</TabsTrigger>
          <TabsTrigger value="features">By feature</TabsTrigger>
          {canDrafts && <TabsTrigger value="drafts">Drafts</TabsTrigger>}
          <TabsTrigger value="guardrails">Guardrails</TabsTrigger>
          <TabsTrigger value="suggestions">Suggestions &amp; calls</TabsTrigger>
        </TabsList>

        <TabsContent value="runs">
          <Card>
            <CardHeader>
              <CardTitle>Run log</CardTitle>
              <CardDescription>
                Every time an AI feature ran, newest first. Open a run to see why it decided as it did.
              </CardDescription>
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <FilterSelect
                  label="Feature"
                  value={feature}
                  onValueChange={(v) => {
                    setFeature(v)
                    setShown(PAGE)
                  }}
                  allLabel="All features"
                  options={features.map((f) => ({ value: f.feature, label: featureLabel(f.feature) }))}
                />
                <FilterSelect
                  label="Result"
                  value={status}
                  onValueChange={(v) => {
                    setStatus(v)
                    setShown(PAGE)
                  }}
                  allLabel="All results"
                  options={[
                    { value: 'SUCCESS', label: 'Succeeded' },
                    { value: 'BLOCKED', label: 'Blocked' },
                  ]}
                />
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <MiniTable<AiExecutionLog>
                caption="AI runs"
                rows={filtered.slice(0, shown)}
                getKey={(r) => r.id}
                empty="No run matches."
                columns={[
                  {
                    header: 'Feature',
                    cell: (r) => <span className="font-medium">{featureLabel(r.feature)}</span>,
                  },
                  {
                    header: 'Result',
                    cell: (r) => (
                      <StatusBadge tone={RUN_TONE[r.status] ?? 'neutral'}>{humanize(r.status)}</StatusBadge>
                    ),
                  },
                  { header: 'Speed', cell: (r) => seconds(r.latencyMs), className: 'tabular-nums' },
                  {
                    header: 'Tokens',
                    cell: (r) => r.tokensUsed.toLocaleString('en-US'),
                    className: 'tabular-nums',
                  },
                  { header: 'Review', cell: (r) => (r.hitlReviewRequired ? 'Person reviews' : 'Automatic') },
                  {
                    header: 'When',
                    cell: (r) => formatDateTime(r.createdAt),
                    className: 'whitespace-nowrap',
                  },
                  {
                    header: 'Action',
                    cell: (r) => (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Open run ${r.id}`}
                        onClick={() => setViewing(r.id)}
                      >
                        <EyeIcon data-icon="inline-start" aria-hidden />
                        Open
                      </Button>
                    ),
                  },
                ]}
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-muted-foreground text-sm">
                  Showing {Math.min(shown, filtered.length)} of {filtered.length}
                </p>
                {shown < filtered.length && (
                  <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                    Show more
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="features">
          <Card>
            <CardHeader>
              <CardTitle>By feature</CardTitle>
              <CardDescription>How each AI feature has run, the busiest first.</CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="AI features"
                rows={features}
                getKey={(f) => f.feature}
                empty="No AI feature has run."
                columns={[
                  {
                    header: 'Feature',
                    cell: (f) => <span className="font-medium">{featureLabel(f.feature)}</span>,
                  },
                  { header: 'Runs', cell: (f) => f.runs, className: 'tabular-nums' },
                  {
                    header: 'Succeeded',
                    cell: (f) => (
                      <span className="flex min-w-32 items-center gap-2">
                        <Progress
                          value={f.successRate ?? 0}
                          aria-label={`${f.successRate}% succeeded`}
                          className="w-20"
                        />
                        <span className="tabular-nums">{rate(f.successRate)}</span>
                      </span>
                    ),
                  },
                  { header: 'Speed', cell: (f) => seconds(f.avgLatencyMs), className: 'tabular-nums' },
                  {
                    header: 'Tokens',
                    cell: (f) => f.tokens.toLocaleString('en-US'),
                    className: 'tabular-nums',
                  },
                  { header: 'Person reviews', cell: (f) => f.needReview, className: 'tabular-nums' },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {canDrafts && (
          <TabsContent value="drafts">
            <Card>
              <CardHeader>
                <CardTitle>Draft review</CardTitle>
                <CardDescription>
                  What happened to the messages the AI drafted: {dStats.approved} approved ({dStats.edited}{' '}
                  after a person rewrote them), {dStats.rejected} rejected, {dStats.blocked} stopped by a
                  guardrail and {dStats.pending} waiting. A rewrite shows the AI’s text was close but not
                  right.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MiniTable
                  caption="Drafts by agent"
                  rows={agents}
                  getKey={(a) => a.id}
                  empty="The AI has drafted nothing."
                  columns={[
                    {
                      header: 'Drafted for',
                      cell: (a) => <span className="font-medium">{nameOf(a.id)}</span>,
                    },
                    { header: 'Drafts', cell: (a) => a.total, className: 'tabular-nums' },
                    { header: 'Approved', cell: (a) => a.approved, className: 'tabular-nums' },
                    { header: 'Rewritten', cell: (a) => a.edited, className: 'tabular-nums' },
                    { header: 'Rejected', cell: (a) => a.rejected, className: 'tabular-nums' },
                    { header: 'Blocked', cell: (a) => a.blocked, className: 'tabular-nums' },
                    { header: 'Waiting', cell: (a) => a.pending, className: 'tabular-nums' },
                    { header: 'Approval', cell: (a) => rate(a.approvalRate), className: 'tabular-nums' },
                  ]}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="guardrails" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Guardrails</CardTitle>
              <CardDescription>
                The rules that keep the AI from quoting rates, deciding underwriting, giving legal advice or
                reaching out at the wrong time, and how often each stepped in.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Guardrails"
                rows={guardrails}
                getKey={(g) => g.guardrail}
                empty="No guardrail has stepped in."
                columns={[
                  {
                    header: 'Guardrail',
                    cell: (g) => <span className="font-medium">{humanize(g.guardrail)}</span>,
                  },
                  { header: 'Times', cell: (g) => g.count, className: 'tabular-nums' },
                  { header: 'Blocked', cell: (g) => g.blocked, className: 'tabular-nums' },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Guardrail events</CardTitle>
              <CardDescription>What each guardrail did, newest first.</CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="Guardrail events"
                rows={events}
                getKey={(e) => e.id}
                empty="No guardrail event."
                columns={[
                  {
                    header: 'Guardrail',
                    cell: (e) => <span className="font-medium">{humanize(e.guardrail)}</span>,
                  },
                  {
                    header: 'Action',
                    cell: (e) => (
                      <StatusBadge tone={GUARD_TONE[e.action] ?? 'neutral'}>{humanize(e.action)}</StatusBadge>
                    ),
                  },
                  { header: 'On', cell: (e) => humanize(e.entityType) },
                  { header: 'Detail', cell: (e) => e.detail, className: 'text-muted-foreground' },
                  {
                    header: 'When',
                    cell: (e) => formatDateTime(e.occurredAt),
                    className: 'whitespace-nowrap',
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="suggestions" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Suggestions</CardTitle>
              <CardDescription>
                What the AI suggested to people and what they did: {rate(sStats.acceptanceRate)} accepted of
                those answered ({sStats.accepted} accepted, {sStats.rejected} rejected, {sStats.overridden}{' '}
                overridden, {sStats.expired} expired, {sStats.pending} waiting).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="AI suggestions"
                rows={suggestions}
                getKey={(s) => s.id}
                empty="The AI has made no suggestion."
                columns={[
                  {
                    header: 'Type',
                    cell: (s) => <span className="font-medium">{humanize(s.suggestionType)}</span>,
                  },
                  { header: 'Suggestion', cell: (s) => s.suggestion },
                  { header: 'For', cell: (s) => nameOf(s.targetUserId) },
                  {
                    header: 'Result',
                    cell: (s) => (
                      <StatusBadge tone={SUGGESTION_TONE[s.status] ?? 'neutral'}>
                        {humanize(s.status)}
                      </StatusBadge>
                    ),
                  },
                  {
                    header: 'Made',
                    cell: (s) => formatDateTime(s.createdAt),
                    className: 'whitespace-nowrap',
                  },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>AI voice calls</CardTitle>
              <CardDescription>
                Calls the AI was set to make. Each needs the contact’s consent, a call time inside the allowed
                window and a person’s approval.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MiniTable
                caption="AI voice calls"
                rows={voice}
                getKey={(v) => v.id}
                empty="No AI call is scheduled."
                columns={[
                  {
                    header: 'Scheduled for',
                    cell: (v) => formatDateTime(v.scheduledFor),
                    className: 'whitespace-nowrap',
                  },
                  {
                    header: 'Status',
                    cell: (v) => (
                      <StatusBadge tone={VOICE_TONE[v.status] ?? 'neutral'}>{humanize(v.status)}</StatusBadge>
                    ),
                  },
                  { header: 'Approval', cell: (v) => humanize(v.approvalStatus) },
                  {
                    header: 'Call window',
                    cell: (v) => (v.callWindowCheck === 'PASS' ? 'Inside' : 'Outside'),
                  },
                  { header: 'Approved by', cell: (v) => (v.approverUserId ? nameOf(v.approverUserId) : '-') },
                  { header: 'Why blocked', cell: (v) => (v.blockReason ? humanize(v.blockReason) : '-') },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={viewed !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {viewed && (
            <>
              <DialogHeader>
                <DialogTitle>{featureLabel(viewed.feature)}</DialogTitle>
                <DialogDescription>
                  {humanize(viewed.decisionType)} · {formatDateTime(viewed.createdAt)}
                </DialogDescription>
              </DialogHeader>
              <FieldGrid
                items={[
                  {
                    label: 'Result',
                    value: (
                      <StatusBadge tone={RUN_TONE[viewed.status] ?? 'neutral'}>
                        {humanize(viewed.status)}
                      </StatusBadge>
                    ),
                  },
                  {
                    label: 'Model',
                    value: aiModels.find((m) => m.id === viewed.modelId)?.name ?? 'Not recorded',
                  },
                  { label: 'On', value: `${humanize(viewed.entityType)} ${viewed.entityId}` },
                  { label: 'Speed', value: seconds(viewed.latencyMs) },
                  { label: 'Tokens', value: viewed.tokensUsed.toLocaleString('en-US') },
                  { label: 'Review', value: viewed.hitlReviewRequired ? 'A person reviews it' : 'Automatic' },
                ]}
              />
              <dl className="flex flex-col gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    What went in
                  </dt>
                  <dd>{viewed.inputsSummary}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    Why it decided so
                  </dt>
                  <dd>{viewed.reasoning}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    What came out
                  </dt>
                  <dd>{viewed.outputSummary}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    Guardrails applied
                  </dt>
                  <dd className="flex flex-wrap gap-1.5 pt-1">
                    {viewed.guardrailsApplied.length === 0 ? (
                      <span className="text-muted-foreground">None</span>
                    ) : (
                      viewed.guardrailsApplied.map((g) => (
                        <Badge key={g} variant="outline">
                          {humanize(g)}
                        </Badge>
                      ))
                    )}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
