'use client'

import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BanIcon,
  BotMessageSquareIcon,
  CheckCircle2Icon,
  ClockIcon,
  MailIcon,
  MessageSquareTextIcon,
  PencilLineIcon,
  PhoneIcon,
  QuoteIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatAgo, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import {
  CHANNEL_LABEL,
  buildDraftRows,
  type DraftRow,
} from '@/features/team-admin/communications/ai-drafts/draft-data'
import { draftHref } from '@/features/team-admin/communications/ai-drafts/draft-href'
import { DraftStatusBadge } from '@/features/team-admin/communications/ai-drafts/draft-status'
import {
  FLAG_HELP,
  FLAG_LABEL,
  GUARDRAIL_OF_FLAG,
  checkDraft,
  flagLabel,
  type GuardrailFlag,
} from '@/features/team-admin/communications/ai-drafts/guardrails'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { FieldGrid, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  draftApproved,
  draftEdited,
  draftRejected,
  isDraftOpen,
  selectDrafts,
  type DraftChannel,
} from '@/redux/team-admin/ai-drafts-slice'
import { cn } from '@/lib/utils'

const CHANNEL_ICON = { SMS: MessageSquareTextIcon, EMAIL: MailIcon, VOICEMAIL_SCRIPT: PhoneIcon } as const

function Kpi({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof ClockIcon
  label: string
  value: React.ReactNode
  note?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="draft-kpi">
      <span className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
        <dd className="text-base leading-tight font-semibold">{value}</dd>
        {note && <dd className="text-muted-foreground text-xs">{note}</dd>}
      </div>
    </div>
  )
}

/** How the draft will read once it goes out: a text in a bubble, an email as a letter, a voicemail script as a quote. */
function Preview({ channel, text, row }: { channel: DraftChannel; text: string; row: DraftRow }) {
  const body = text.trim() === '' ? 'Nothing written yet.' : text
  if (channel === 'SMS') {
    return (
      <div
        className="bg-muted/40 flex flex-col gap-2 rounded-xl p-4"
        data-slot="draft-preview"
        data-channel={channel}
      >
        <p className="text-muted-foreground text-xs">
          Text to {row.contactName}
          {row.lead.phone ? ` · ${row.lead.phone}` : ''}
        </p>
        <p className="bg-primary/10 ml-auto max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm break-words whitespace-pre-wrap">
          {body}
        </p>
      </div>
    )
  }
  if (channel === 'EMAIL') {
    return (
      <div
        className="bg-card flex flex-col gap-3 rounded-xl border p-4"
        data-slot="draft-preview"
        data-channel={channel}
      >
        <dl className="text-muted-foreground grid gap-0.5 border-b pb-3 text-xs">
          <div className="flex gap-2">
            <dt className="w-10">From</dt>
            <dd className="text-foreground font-medium">{row.agentName}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-10">To</dt>
            <dd className="text-foreground font-medium">
              {row.contactName}
              {row.lead.email ? ` <${row.lead.email}>` : ''}
            </dd>
          </div>
        </dl>
        <p className="text-sm break-words whitespace-pre-wrap">{body}</p>
      </div>
    )
  }
  return (
    <div
      className="bg-muted/40 flex gap-3 rounded-xl border-l-4 p-4"
      data-slot="draft-preview"
      data-channel={channel}
    >
      <QuoteIcon aria-hidden className="text-muted-foreground mt-0.5 size-5 shrink-0" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-muted-foreground text-xs">
          What {row.agentName} says on the call to {row.contactName}
        </p>
        <p className="text-sm break-words whitespace-pre-wrap italic">{body}</p>
      </div>
    </div>
  )
}

/**
 * One AI draft's own page, `/team-admin/<crm>/ai-draft-approvals/<id>`, for both CRMs: how the draft will read, the
 * checks it passes or fails (judged again as the text changes), what the AI did to write it, and the contact's permission.
 * A person with permission to approve can approve it, rewrite it and approve the rewrite, or reject it with a reason.
 * Deciding records the decision only: nothing is sent, the agent sends an approved draft. A draft of another organization
 * or CRM, or one that does not exist, is "not found".
 */
export function AiDraftDetailPage({ draftId }: { draftId: string }) {
  const scope = useTenantLeads()
  const drafts = useAppSelector(selectDrafts)
  const rows = useMemo(
    () => (scope ? buildDraftRows(drafts, scope.people.tenantId, scope.allLeads, scope.people.users) : []),
    [drafts, scope],
  )
  if (!scope) return <ComingSoonSkeleton />
  const row = rows.find((r) => r.draft.id === draftId)
  if (!row) return <DraftNotFound scope={scope} />
  return <DraftView key={row.draft.id} scope={scope} row={row} rows={rows} />
}

function DraftNotFound({ scope }: { scope: TenantLeads }) {
  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.people.crm}>
      <EmptyResults
        icon={BotMessageSquareIcon}
        title="AI draft not found"
        description="This draft does not exist, or does not belong to your organization or this CRM."
        action={
          <Link
            href={crmPath(scope.people.crm, '/team-admin/ai-draft-approvals')}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to AI Draft Approvals
          </Link>
        }
      />
    </div>
  )
}

function DraftView({ scope, row, rows }: { scope: TenantLeads; row: DraftRow; rows: readonly DraftRow[] }) {
  const dispatch = useAppDispatch()
  const people: TenantPeople = scope.people
  const { draft } = row
  const canApprove = people.can('ai_draft:approve')
  const open = isDraftOpen(draft.reviewStatus)
  const [text, setText] = useState(draft.body)
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const changed = text.trim() !== draft.body && text.trim() !== ''
  // What the checks find in the text as it stands in the box, so a rewrite is judged before it is saved.
  const flags = open ? checkDraft(text) : []
  const stamp = () => ({ id: draft.id, byUserId: people.actorId, at: communicationNowIso() })
  const Icon = CHANNEL_ICON[draft.channel]
  const back = crmPath(people.crm, '/team-admin/ai-draft-approvals')

  // The next draft waiting for a person: the newest first, not this one.
  const next = rows
    .filter((r) => r.draft.id !== draft.id && isDraftOpen(r.draft.reviewStatus))
    .sort((a, b) => Date.parse(b.draft.createdAt) - Date.parse(a.draft.createdAt))[0]

  const approve = () => {
    dispatch(draftApproved(stamp()))
    notify.success(
      'Draft approved',
      `${row.agentName} can now send it to ${row.contactName}. Nothing was sent.`,
    )
  }
  const editAndApprove = () => {
    dispatch(draftEdited({ ...stamp(), body: text }))
    notify.success('Draft rewritten and approved', 'Your version replaces the AI text. Nothing was sent.')
  }
  const reject = () => {
    dispatch(draftRejected({ ...stamp(), note }))
    notify.success('Draft rejected', `${row.agentName} will not send it.`)
  }

  const checkValue = open
    ? flags.length === 0
      ? 'All clear'
      : `${flags.length} failed`
    : draft.guardrailFlags.length === 0
      ? 'All clear'
      : `${draft.guardrailFlags.length} tripped`
  const clear = open ? flags.length === 0 : draft.guardrailFlags.length === 0

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(people.crm, '/team-admin/dashboard')} />}>
              Team Admin
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Communications</BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={back} />}>AI Draft Approvals</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{row.contactName}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="overflow-hidden py-0" data-slot="draft-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              <Icon aria-hidden className="size-7" />
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">
                {CHANNEL_LABEL[draft.channel]} for {row.contactName}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <DraftStatusBadge status={draft.reviewStatus} />
                <Badge variant="outline">
                  {draft.hitlRequired ? 'A person must review it' : 'Review is optional'}
                </Badge>
                <Badge variant="secondary">
                  <BotMessageSquareIcon aria-hidden data-icon="inline-start" />
                  Written by AI
                </Badge>
              </div>
              <p className="text-muted-foreground text-sm">
                Written for {row.agentName} · {formatDateTime(draft.createdAt)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href={back} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to AI Draft Approvals
            </Link>
            <Link
              href={leadHref(people.crm, row.lead.id)}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <UserRoundIcon data-icon="inline-start" aria-hidden />
              Open the lead
            </Link>
            {next && (
              <Link href={draftHref(people.crm, next.draft.id)} className={buttonVariants({ size: 'sm' })}>
                Next draft waiting
                <ArrowRightIcon data-icon="inline-end" aria-hidden />
              </Link>
            )}
          </div>
        </div>
        <dl
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4"
          aria-label="About the draft"
        >
          <Kpi
            icon={ClockIcon}
            label="Written"
            value={formatAgo(draft.createdAt)}
            note={`For ${row.agentName}`}
          />
          <Kpi
            icon={clear ? ShieldCheckIcon : ShieldAlertIcon}
            label="Safety checks"
            value={<span className={clear ? 'text-success' : 'text-destructive'}>{checkValue}</span>}
            note={clear ? 'Nothing tripped' : (open ? flags : draft.guardrailFlags).map(flagLabel).join(', ')}
          />
          <Kpi
            icon={UserRoundIcon}
            label="Contact permission"
            value={
              <span className={row.permission.allowed ? 'text-success' : 'text-destructive'}>
                {row.permission.allowed ? 'Allowed' : 'Not yet'}
              </span>
            }
            note={
              row.permission.allowed
                ? `To reach them by ${CHANNEL_LABEL[draft.channel].toLowerCase()}`
                : row.permission.reason
            }
          />
          <Kpi
            icon={CheckCircle2Icon}
            label="Decision"
            value={row.reviewerName ?? 'Nobody yet'}
            note={draft.reviewedAt ? formatDateTime(draft.reviewedAt) : 'Waiting for a person'}
          />
        </dl>
      </Card>

      {!row.permission.allowed && open && (
        <Alert>
          <ShieldAlertIcon aria-hidden />
          <AlertTitle>The contact cannot be reached this way yet</AlertTitle>
          <AlertDescription>
            {row.permission.reason}. You can still approve the wording; sending is checked again when the
            agent sends it.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <SectionCard
            id="draft-text"
            title={
              open
                ? 'Draft text'
                : draft.originalBody
                  ? 'Approved text (rewritten by a person)'
                  : 'Draft text'
            }
            description={
              open
                ? 'How it will read. Rewrite it if you need to: the checks run again as you type.'
                : 'The text as it stands.'
            }
          >
            <Preview channel={draft.channel} text={open && canApprove ? text : draft.body} row={row} />
            {open && canApprove && (
              <Field>
                <FieldLabel htmlFor="draft-body">Edit the text</FieldLabel>
                <Textarea
                  id="draft-body"
                  rows={6}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  aria-label="Draft text"
                />
              </Field>
            )}
            {draft.originalBody && (
              <div className="flex flex-col gap-1">
                <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  What the AI wrote
                </h3>
                <p className="text-muted-foreground rounded-lg border border-dashed p-3 text-sm break-words whitespace-pre-wrap">
                  {draft.originalBody}
                </p>
                {draft.originalFlags.length > 0 && (
                  <p className="text-muted-foreground text-xs">
                    It tripped: {draft.originalFlags.map(flagLabel).join(', ')}.
                  </p>
                )}
              </div>
            )}
            {draft.rejectionNote && (
              <p className="text-sm">
                <span className="text-muted-foreground">Reason for rejecting: </span>
                {draft.rejectionNote}
              </p>
            )}
          </SectionCard>

          {open && canApprove && (
            <SectionCard
              id="draft-decide"
              title="Decide"
              description="Approving records your decision. Nothing is sent."
            >
              {rejecting ? (
                <div className="flex flex-col gap-3">
                  <Field>
                    <FieldLabel htmlFor="reject-note">Why is it rejected? (optional)</FieldLabel>
                    <Textarea
                      id="reject-note"
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="destructive" onClick={reject}>
                      <BanIcon data-icon="inline-start" aria-hidden />
                      Reject draft
                    </Button>
                    <Button variant="outline" onClick={() => setRejecting(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {draft.reviewStatus === 'PENDING_REVIEW' && !changed && (
                    <Button onClick={approve} disabled={flags.length > 0}>
                      <CheckCircle2Icon data-icon="inline-start" aria-hidden />
                      Approve
                    </Button>
                  )}
                  {changed && (
                    <Button onClick={editAndApprove} disabled={flags.length > 0}>
                      <PencilLineIcon data-icon="inline-start" aria-hidden />
                      Approve with my changes
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setRejecting(true)}>
                    <BanIcon data-icon="inline-start" aria-hidden />
                    Reject
                  </Button>
                </div>
              )}
              {draft.reviewStatus === 'BLOCKED_GUARDRAIL' && !changed && (
                <p className="text-muted-foreground text-xs">
                  A blocked draft cannot be approved as written. Rewrite it so it passes the checks, or reject
                  it.
                </p>
              )}
              <p className="text-muted-foreground text-xs">
                Approving does not send anything. The agent sends an approved draft from the inbox.
              </p>
            </SectionCard>
          )}
          {open && !canApprove && (
            <p className="text-muted-foreground text-sm">
              Your role can read this draft but not decide on it.
            </p>
          )}

          <SectionCard
            id="draft-checks"
            title="Safety checks"
            description="Every draft is checked for rate quotes, pressure, guarantees, underwriting decisions and legal advice."
          >
            {open ? (
              flags.length === 0 ? (
                <p className="text-success flex items-center gap-2 text-sm">
                  <ShieldCheckIcon className="size-4" aria-hidden />
                  {changed ? 'Your wording passes every check.' : 'This text passes every check.'}
                </p>
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Checks this text fails">
                  {flags.map((f) => (
                    <li
                      key={f}
                      className="border-destructive/30 bg-destructive/5 flex flex-col gap-0.5 rounded-lg border p-3 text-sm"
                    >
                      <span className="text-destructive font-medium">{FLAG_LABEL[f as GuardrailFlag]}</span>
                      <span className="text-muted-foreground text-xs">{FLAG_HELP[f as GuardrailFlag]}</span>
                      <span className="text-muted-foreground text-xs">
                        Guardrail: {humanize(GUARDRAIL_OF_FLAG[f])}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <p className="text-muted-foreground text-sm">
                {draft.guardrailFlags.length === 0
                  ? 'No check was tripped.'
                  : `Tripped: ${draft.guardrailFlags.map(flagLabel).join(', ')}.`}
              </p>
            )}
            {row.guardrailEvents.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label="Guardrail events">
                {row.guardrailEvents.map((e) => (
                  <li key={e.id} className="text-sm">
                    <span className="font-medium">{humanize(e.guardrail)}</span>:{' '}
                    {humanize(e.action).toLowerCase()}.{' '}
                    <span className="text-muted-foreground">
                      {e.detail} · {formatDateTime(e.occurredAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {row.complianceChecks.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label="Compliance checks">
                {row.complianceChecks.map((c) => (
                  <li key={c.id} className="text-sm">
                    <span className="font-medium">{humanize(c.checkType)}</span>:{' '}
                    {humanize(c.result).toLowerCase()}.{' '}
                    <span className="text-muted-foreground">
                      {c.details} · {formatDateTime(c.checkedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <SectionCard id="draft-contact" title="Contact">
            <FieldGrid
              className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
              items={[
                { label: 'Contact', value: row.contactName },
                { label: 'For agent', value: row.agentName },
                { label: 'Reach by', value: CHANNEL_LABEL[draft.channel] },
                {
                  label: 'Permission',
                  value: (
                    <StatusBadge tone={row.permission.allowed ? 'success' : 'danger'}>
                      {row.permission.allowed ? 'Allowed' : 'Not yet'}
                    </StatusBadge>
                  ),
                },
              ]}
            />
            {!row.permission.allowed && (
              <p className="text-muted-foreground text-xs">{row.permission.reason}.</p>
            )}
          </SectionCard>

          <SectionCard id="draft-decision" title="Decision">
            <FieldGrid
              className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
              items={[
                { label: 'Status', value: <DraftStatusBadge status={draft.reviewStatus} /> },
                { label: 'Reviewed by', value: row.reviewerName },
                { label: 'Reviewed', value: draft.reviewedAt ? formatDateTime(draft.reviewedAt) : 'Not yet' },
                { label: 'Sent as communication', value: draft.communicationId ?? 'Not sent' },
              ]}
            />
          </SectionCard>

          <SectionCard id="draft-ai" title="How the AI wrote it">
            {row.execution ? (
              <>
                <FieldGrid
                  className={cn('sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2')}
                  items={[
                    { label: 'Feature', value: humanize(row.execution.feature) },
                    { label: 'Model', value: row.modelName },
                    { label: 'Decision type', value: humanize(row.execution.decisionType) },
                    { label: 'Run result', value: humanize(row.execution.status) },
                    { label: 'Tokens used', value: row.execution.tokensUsed },
                    { label: 'Time taken', value: `${row.execution.latencyMs} ms` },
                    { label: 'Review required', value: row.execution.hitlReviewRequired ? 'Yes' : 'No' },
                    { label: 'Run', value: formatDateTime(row.execution.createdAt) },
                  ]}
                />
                <dl className="flex flex-col gap-3 text-sm">
                  {[
                    ['Inputs', row.execution.inputsSummary],
                    ['Reasoning', row.execution.reasoning],
                    ['Output', row.execution.outputSummary],
                    ['Guardrails applied', row.execution.guardrailsApplied.map(humanize).join(', ')],
                  ].map(([label, value]) => (
                    <div key={label} className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                        {label}
                      </dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">No record of the AI run.</p>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
