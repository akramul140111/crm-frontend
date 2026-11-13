'use client'

import {
  CalendarIcon,
  ClipboardPenIcon,
  MailIcon,
  MessageSquareIcon,
  PhoneIcon,
  PlusIcon,
  RepeatIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { StatusBadge } from '@/components/admin/status-badge'
import { Button } from '@/components/ui/button'
import {
  formatAgo,
  formatDate,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { isOpenTask, type LeadDetail } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import {
  FieldGrid,
  MiniTable,
  SectionCard,
  Status,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { flagLabel, TagPill } from '@/features/team-admin/leads-crm/leads/leads-ui'
import { sourceCategoryLabel } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { usd } from '@/features/team-admin/people/users/format'

/** Who and where the lead is, how they may be reached, and what is wrong with their details. */
export function LeadDetailsCard({
  lead,
  scope,
  detail,
  onAskPermission,
}: {
  lead: LeadRecord
  scope: TenantLeads
  detail: LeadDetail
  onAskPermission?: () => void
}) {
  const source = scope.sources.find((s) => s.id === lead.sourceId)
  const tags = scope.tagAssignments
    .filter((a) => a.leadId === lead.id)
    .flatMap((a) => scope.tags.filter((t) => t.id === a.tagId))
  const flags = scope.flags.filter((f) => f.leadId === lead.id && f.status === 'OPEN')
  const blocked = (['CALL', 'SMS', 'EMAIL'] as const).filter((c) => !detail.channels[c].allowed)
  return (
    <SectionCard
      id="lead-details"
      title="Lead details"
      action={
        onAskPermission &&
        blocked.length > 0 && (
          <Button size="sm" variant="outline" onClick={onAskPermission}>
            <ShieldCheckIcon data-icon="inline-start" aria-hidden />
            Ask permission
          </Button>
        )
      }
    >
      <FieldGrid
        items={[
          {
            label: 'Lead source',
            value: source ? `${source.name} (${sourceCategoryLabel(source.category)})` : 'Unknown source',
          },
          { label: 'Pipeline', value: scope.stages.pipelineName(lead.pipelineId) },
          {
            label: 'Stage',
            value: `${scope.stages.stageName(lead.stageId)} · ${lead.daysInStage} ${lead.daysInStage === 1 ? 'day' : 'days'}`,
          },
          {
            label: 'Preferred channel',
            value: detail.contact ? humanize(detail.contact.preferredChannel) : null,
          },
          { label: 'Time zone', value: detail.contact?.timezone },
          { label: 'Co-contacts', value: detail.coContacts.join(', ') || null },
          { label: 'Added', value: formatDate(lead.createdAt) },
          { label: 'Converted', value: detail.convertedAt ? formatDate(detail.convertedAt) : 'Not yet' },
          {
            label: 'First response',
            value: lead.firstResponseMinutes == null ? null : `${lead.firstResponseMinutes} min`,
          },
          { label: 'Last contact', value: lead.lastContactedAt ? formatAgo(lead.lastContactedAt) : 'Never' },
          { label: 'Next follow-up', value: lead.nextFollowUpAt ? formatDate(lead.nextFollowUpAt) : null },
          {
            label: 'Expected revenue',
            value: lead.estimatedRevenue == null ? null : usd(lead.estimatedRevenue),
          },
        ]}
      />
      <div className="flex flex-col gap-2">
        <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Permission to contact
        </h3>
        <ul className="flex flex-wrap gap-2" aria-label="Permission to contact">
          {(['CALL', 'SMS', 'EMAIL'] as const).map((c) => {
            const state = detail.channels[c]
            return (
              <li key={c}>
                <StatusBadge tone={state.allowed ? 'success' : 'danger'}>
                  {humanize(c === 'SMS' ? 'text' : c)}: {state.allowed ? 'allowed' : state.reason}
                </StatusBadge>
              </li>
            )
          })}
        </ul>
      </div>
      {(tags.length > 0 || flags.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <TagPill key={t.id} tag={t} />
          ))}
          {flags.map((f) => (
            <StatusBadge key={f.id} tone="warning">
              {flagLabel(f.flagType)}
            </StatusBadge>
          ))}
        </div>
      )}
    </SectionCard>
  )
}

/** The tasks that belong to the lead, its loan or its deal, and its appointments. */
export function TasksCard({
  detail,
  nameOf,
}: {
  detail: LeadDetail
  nameOf: (id: string | null | undefined) => string
}) {
  const tasks = [...detail.tasks].sort((a, b) => Number(isOpenTask(b.status)) - Number(isOpenTask(a.status)))
  return (
    <SectionCard id="tasks" title="Tasks & appointments">
      <MiniTable
        caption="Tasks"
        rows={tasks}
        getKey={(t) => t.id}
        empty="No tasks for this lead."
        columns={[
          { header: 'Task', cell: (t) => <span className="font-medium">{t.title}</span> },
          { header: 'Status', cell: (t) => <Status value={t.status} /> },
          { header: 'Due', cell: (t) => (t.dueDate ? formatDate(t.dueDate) : 'No date') },
          { header: 'Assigned to', cell: (t) => nameOf(t.assignedUserId) },
        ]}
      />
      <MiniTable
        caption="Appointments"
        rows={detail.appointments}
        getKey={(a) => a.id}
        empty="No appointments."
        columns={[
          {
            header: 'Appointment',
            cell: (a) => <span className="font-medium">{humanize(a.appointmentType)}</span>,
          },
          { header: 'When', cell: (a) => formatDateTime(a.scheduledStart) },
          { header: 'Channel', cell: (a) => humanize(a.channel) },
          { header: 'Status', cell: (a) => <Status value={a.status} /> },
          { header: 'With', cell: (a) => nameOf(a.userId) },
        ]}
      />
    </SectionCard>
  )
}

/** The partner who sent the lead, the fee, and any referral the team made to a partner. */
export function ReferralCard({
  detail,
  nameOf,
}: {
  detail: LeadDetail
  nameOf: (id: string | null | undefined) => string
}) {
  const { partner, outbound } = detail.referral
  const fees = detail.mortgage?.fees ?? []
  return (
    <SectionCard id="referral" title="Referral partner">
      {partner ? (
        <FieldGrid
          items={[
            { label: 'Referral partner', value: partner.fullName },
            { label: 'Company', value: partner.companyName },
            { label: 'Type', value: humanize(partner.partnerType) },
            { label: 'Contact', value: partner.email },
            {
              label: 'Fee',
              value: partner.referralFeeEnabled
                ? `${partner.referralFeeValue} (${humanize(partner.referralFeeType ?? '')})`
                : 'No fee',
            },
            { label: 'Portal access', value: humanize(partner.portalAccessStatus) },
          ]}
        />
      ) : (
        <p className="text-muted-foreground text-sm">This lead did not come from a referral partner.</p>
      )}
      {fees.length > 0 && (
        <MiniTable
          caption="Referral fees"
          rows={fees}
          getKey={(f) => f.id}
          empty=""
          columns={[
            { header: 'Fee', cell: (f) => <span className="font-medium tabular-nums">{usd(f.amount)}</span> },
            { header: 'Status', cell: (f) => <Status value={f.status} /> },
            { header: 'Triggered', cell: (f) => formatDate(f.triggeredAt) },
            { header: 'Paid', cell: (f) => (f.paidAt ? formatDate(f.paidAt) : 'Not yet') },
          ]}
        />
      )}
      {outbound.length > 0 && (
        <MiniTable
          caption="Referrals made to partners"
          rows={outbound}
          getKey={(r) => r.id}
          empty=""
          columns={[
            { header: 'Referred', cell: (r) => formatDate(r.referredAt) },
            { header: 'By', cell: (r) => nameOf(r.fromUserId) },
            { header: 'Outcome', cell: (r) => <Status value={r.outcome} /> },
          ]}
        />
      )}
    </SectionCard>
  )
}

const EVENT_ICON: Record<string, LucideIcon> = {
  CALL: PhoneIcon,
  EMAIL: MailIcon,
  SMS: MessageSquareIcon,
  APPOINTMENT: CalendarIcon,
  ASSIGNMENT: UserCheckIcon,
  STAGE_CHANGE: RepeatIcon,
  NOTE: ClipboardPenIcon,
}
const PAGE = 8

/** What has happened to the lead, newest first, with what was said in calls, emails and texts. */
export function TimelineCard({
  scope,
  lead,
  detail,
  nameOf,
  onAdd,
}: {
  scope: TenantLeads
  lead: LeadRecord
  detail: LeadDetail
  nameOf: (id: string | null | undefined) => string
  onAdd?: () => void
}) {
  const [showAll, setShowAll] = useState(false)
  const events = scope.events
    .filter((e) => e.leadId === lead.id)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  const shown = showAll ? events : events.slice(0, PAGE)
  const said = (sourceId: string | null | undefined) =>
    detail.interactions.find((i) => i.id === sourceId)?.detail ?? null
  return (
    <SectionCard
      id="timeline"
      title="Interaction history & timeline"
      action={
        onAdd && (
          <Button size="sm" variant="outline" onClick={onAdd}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            Add timeline entry
          </Button>
        )
      }
    >
      {events.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nothing has happened yet.</p>
      ) : (
        <ol className="flex flex-col" aria-label="Timeline">
          {shown.map((e) => {
            const Icon = EVENT_ICON[e.type] ?? ClipboardPenIcon
            const detailText = said(e.sourceId)
            return (
              <li key={e.id} className="flex gap-3 border-b py-3 last:border-b-0">
                <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-medium break-words">{e.summary}</span>
                  {detailText && (
                    <span className="text-muted-foreground text-sm break-words">{detailText}</span>
                  )}
                  <span className="text-muted-foreground text-xs">
                    {humanize(e.type)} · {e.actorUserId ? `By ${nameOf(e.actorUserId)}` : 'By the system'}
                  </span>
                </span>
                <time dateTime={e.occurredAt} className="text-muted-foreground shrink-0 text-xs">
                  {formatAgo(e.occurredAt)}
                </time>
              </li>
            )
          })}
        </ol>
      )}
      {events.length > PAGE && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${events.length}`}
        </Button>
      )}
    </SectionCard>
  )
}
