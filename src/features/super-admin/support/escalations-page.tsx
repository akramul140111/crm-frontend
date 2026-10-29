'use client'

import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ClockIcon,
  EyeIcon,
  FlagIcon,
  RotateCcwIcon,
  UserCogIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { FormDialog } from '@/features/super-admin/admin-ops/form-dialog'
import { optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import {
  ESCALATION_STATUS_LABEL,
  EscalationBadge,
  PriorityBadge,
  TicketStatusBadge,
  isOverdue,
  priorityOptions,
  requesterName,
  tenantOf,
} from '@/features/super-admin/support/support-parts'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { communicationNow } from '@/redux/communication/clock'
import {
  SUPPORT_STAFF,
  escalationRows,
  slaHours,
  ticketRows,
  type EscalationRow,
  type EscalationStatus,
  type TicketRow,
} from '@/mocks/admin-ops/support'

/**
 * Escalated support tickets, common to both CRMs. Every escalation is linked to its ticket, and the ticket status shown
 * here is the same one Support Tickets shows. SLA hours come from the ticket's own due time. Reassigning and changing
 * status change this tab only.
 */
export function EscalationsPage({ crm }: { crm: CrmModule }) {
  const escalations = useCollection<EscalationRow>('support-escalations', escalationRows)
  const tickets = useCollection<TicketRow>('support-tickets', ticketRows)
  const [dialog, setDialog] = useState<EscalationRow | null>(null)
  const rows = escalations.rows
  const ticketOf = (id: string) => tickets.rows.find((t) => t.id === id)
  const overdue = (e: EscalationRow) => e.status !== 'RESOLVED' && Date.parse(e.slaDueAt) < communicationNow()
  const live = rows.filter((e) => e.status !== 'RESOLVED')

  const setStatus = (e: EscalationRow, status: EscalationStatus, text: string) => {
    escalations.patch(e.id, { status, history: [...e.history, { at: escalations.now(), text }] })
    notify.success(text, `${e.id} changed in this session only.`)
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Escalations"
        description="Support tickets that moved up to the reseller or the platform team, with their level, severity and SLA. Common to both CRMs; every escalation is linked to its ticket."
        crumbs={sectionCrumbs(crm, 'Support', 'Escalations')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Escalations" value={rows.length} hint="Every status" icon={FlagIcon} />
        <StatCard
          label="Open"
          value={rows.filter((e) => e.status === 'OPEN').length}
          hint="Nobody has taken it"
          icon={AlertTriangleIcon}
        />
        <StatCard
          label="Acknowledged"
          value={rows.filter((e) => e.status === 'ACKNOWLEDGED').length}
          hint="Being worked on"
          icon={UserCogIcon}
        />
        <StatCard
          label="Past SLA"
          value={live.filter(overdue).length}
          hint="Not resolved in time"
          icon={ClockIcon}
          valueClassName={live.some(overdue) ? 'text-destructive' : undefined}
        />
        <StatCard
          label="High priority"
          value={live.filter((e) => e.severity === 'URGENT' || e.severity === 'HIGH').length}
          hint="Urgent or high, unresolved"
          icon={CheckCircle2Icon}
        />
      </StatGrid>
      <ResourceView<EscalationRow>
        data={escalations}
        noun="escalations"
        caption="Support escalations"
        searchLabel="Search escalations"
        searchPlaceholder="Search by reason, ticket or person"
        searchText={(e) =>
          `${e.id} ${e.reason} ${ticketOf(e.ticketId)?.subject ?? ''} ${e.assigneeUserId ? userName(e.assigneeUserId) : ''}`
        }
        rowLabel={(e) => e.id}
        emptyIcon={FlagIcon}
        dateFilter={{ label: 'Escalated', value: (e) => e.escalatedAt }}
        sortValues={{
          at: (e) => Date.parse(e.escalatedAt),
          severity: (e) => ['LOW', 'NORMAL', 'HIGH', 'URGENT'].indexOf(e.severity),
          status: (e) => e.status,
          sla: (e) => Date.parse(e.slaDueAt),
        }}
        initialSort={{ columnId: 'at', direction: 'desc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: optionsOf(ESCALATION_STATUS_LABEL),
            predicate: (e, v) => e.status === v,
          },
          {
            id: 'severity',
            label: 'Severity',
            allLabel: 'Any severity',
            options: priorityOptions,
            predicate: (e, v) => e.severity === v,
          },
          {
            id: 'level',
            label: 'Level',
            allLabel: 'Any level',
            options: [
              { value: 'RESELLER', label: 'Reseller' },
              { value: 'PLATFORM', label: 'Platform team' },
            ],
            predicate: (e, v) => e.level === v,
          },
          {
            id: 'sla',
            label: 'SLA',
            allLabel: 'Any SLA state',
            options: [
              { value: 'OVERDUE', label: 'Past SLA' },
              { value: 'ONTIME', label: 'Within SLA' },
            ],
            predicate: (e, v) => (v === 'OVERDUE') === overdue(e),
          },
        ]}
        exportColumns={[
          { header: 'Escalation', value: (e) => e.id },
          { header: 'Ticket', value: (e) => e.ticketId },
          { header: 'Reason', value: (e) => e.reason },
          { header: 'Severity', value: (e) => e.severity },
          { header: 'Status', value: (e) => e.status },
          { header: 'SLA due', value: (e) => e.slaDueAt },
        ]}
        exportName="support-escalations.csv"
        columns={(view) => [
          { id: 'at', header: 'Escalated', sortable: true, cell: (e) => formatDateTime(e.escalatedAt) },
          {
            id: 'reason',
            header: 'Escalation',
            className: 'whitespace-normal',
            cell: (e) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(e)}
                >
                  {e.reason}
                </button>
                <span className="text-muted-foreground text-xs">
                  {ticketOf(e.ticketId)?.subject ?? e.ticketId}
                </span>
              </div>
            ),
          },
          { id: 'level', header: 'Level', hideBelow: 'lg', cell: (e) => humanize(e.level) },
          {
            id: 'severity',
            header: 'Severity',
            sortable: true,
            cell: (e) => <PriorityBadge value={e.severity} />,
          },
          {
            id: 'assignee',
            header: 'Assignee',
            hideBelow: 'md',
            cell: (e) => (e.assigneeUserId ? userName(e.assigneeUserId) : 'Unassigned'),
          },
          {
            id: 'sla',
            header: 'SLA due',
            sortable: true,
            hideBelow: 'sm',
            cell: (e) => (
              <span className="flex flex-wrap items-center gap-2">
                {formatDateTime(e.slaDueAt)}
                {overdue(e) && <StatusBadge tone="danger">Past SLA</StatusBadge>}
              </span>
            ),
          },
          {
            id: 'status',
            header: 'Status',
            sortable: true,
            cell: (e) => <EscalationBadge value={e.status} />,
          },
        ]}
        actions={(e, view) => [
          { label: 'View escalation', icon: EyeIcon, onSelect: () => view.open(e) },
          {
            label: 'Reassign',
            icon: UserCogIcon,
            separated: true,
            disabled: e.status === 'RESOLVED',
            onSelect: () => setDialog(e),
          },
          ...(e.status === 'OPEN'
            ? [
                {
                  label: 'Acknowledge',
                  icon: CheckCircle2Icon,
                  onSelect: () => setStatus(e, 'ACKNOWLEDGED', 'Escalation acknowledged'),
                },
              ]
            : []),
          ...(e.status !== 'RESOLVED'
            ? [
                {
                  label: 'Mark resolved',
                  icon: CheckCircle2Icon,
                  onSelect: () => setStatus(e, 'RESOLVED', 'Escalation resolved'),
                },
              ]
            : [
                {
                  label: 'Reopen',
                  icon: RotateCcwIcon,
                  onSelect: () => setStatus(e, 'OPEN', 'Escalation reopened'),
                },
              ]),
        ]}
        details={{
          title: (e) => (
            <>
              <span>{e.id}</span>
              <EscalationBadge value={e.status} />
            </>
          ),
          description: (e) => e.reason,
          body: (e) => {
            const t = ticketOf(e.ticketId)
            return (
              <>
                <div className="flex flex-wrap gap-2">
                  <PriorityBadge value={e.severity} />
                  {overdue(e) && <StatusBadge tone="danger">Past SLA</StatusBadge>}
                </div>
                <DetailList
                  items={[
                    { label: 'Level', value: humanize(e.level) },
                    {
                      label: 'Assignee',
                      value: e.assigneeUserId ? userName(e.assigneeUserId) : 'Unassigned',
                    },
                    { label: 'Escalated', value: formatDateTime(e.escalatedAt) },
                    { label: 'SLA due', value: formatDateTime(e.slaDueAt) },
                    {
                      label: 'SLA given',
                      value: t ? `${slaHours(t.openedAt, t.slaDueAt)} hours from opening` : 'Unknown',
                    },
                  ]}
                />
                {t && (
                  <DetailsSection title="Linked ticket">
                    <DetailList
                      items={[
                        {
                          label: 'Ticket',
                          value: (
                            <Link
                              className="text-primary underline-offset-4 hover:underline"
                              href={`${crmPath(crm, '/super-admin/support-messages')}?ticket=${t.id}`}
                            >
                              {t.id}
                            </Link>
                          ),
                        },
                        { label: 'Subject', value: t.subject },
                        { label: 'Requester', value: `${requesterName(t)} (${tenantOf(t)})` },
                        { label: 'Ticket status', value: <TicketStatusBadge value={t.status} /> },
                        ...(isOverdue(t) ? [{ label: 'Ticket SLA', value: 'Past due' }] : []),
                      ]}
                    />
                  </DetailsSection>
                )}
                <DetailsSection title="History">
                  <ol className="flex flex-col gap-2" aria-label="Escalation history">
                    {e.history.map((h, i) => (
                      <li key={i} className="rounded-lg border p-3 text-sm">
                        <p>{h.text}</p>
                        <p className="text-muted-foreground text-xs">{formatDateTime(h.at)}</p>
                      </li>
                    ))}
                  </ol>
                </DetailsSection>
                <Alert>
                  <AlertDescription>
                    Mock records. Reassigning or resolving changes this tab only and notifies nobody.
                  </AlertDescription>
                </Alert>
              </>
            )
          },
        }}
      />
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Reassign escalation"
        description={dialog ? dialog.reason : ''}
        fields={[
          { name: 'assignee', label: 'Assign to', type: 'select', required: true, options: SUPPORT_STAFF },
        ]}
        initial={{ assignee: dialog?.assigneeUserId ?? '' }}
        submitLabel="Reassign"
        onSubmit={(values) => {
          if (!dialog) return
          const to = String(values.assignee)
          escalations.patch(dialog.id, {
            assigneeUserId: to,
            history: [...dialog.history, { at: escalations.now(), text: `Reassigned to ${userName(to)}` }],
          })
          notify.success('Escalation reassigned', `${userName(to)} now owns it.`)
        }}
      />
    </div>
  )
}
