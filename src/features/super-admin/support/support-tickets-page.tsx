'use client'

import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ClockIcon,
  EyeIcon,
  FlagIcon,
  LifeBuoyIcon,
  UserCogIcon,
  WrenchIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { FormDialog } from '@/features/super-admin/admin-ops/form-dialog'
import { sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import {
  PriorityBadge,
  TicketStatusBadge,
  categoryOptions,
  isClosed,
  isOverdue,
  priorityOptions,
  requesterName,
  statusOptions,
  tenantOf,
} from '@/features/super-admin/support/support-parts'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import {
  SUPPORT_STAFF,
  escalationRows,
  messageRows,
  ticketRows,
  type EscalationRow,
  type TicketMessageRow,
  type TicketRow,
  type TicketStatus,
} from '@/mocks/admin-ops/support'

type Dialog = { row: TicketRow; mode: 'assign' | 'status' | 'escalate' }

/**
 * Support tickets from tenants and resellers, common to both CRMs. Assigning, changing status and escalating change this
 * tab only, and an escalation also appears on the Escalations page, linked to its ticket. Nothing is sent to a customer.
 */
export function SupportTicketsPage({ crm }: { crm: CrmModule }) {
  const tickets = useCollection<TicketRow>('support-tickets', ticketRows)
  const messages = useCollection<TicketMessageRow>('support-messages', messageRows)
  const escalations = useCollection<EscalationRow>('support-escalations', escalationRows)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const rows = tickets.rows
  const open = rows.filter((t) => !isClosed(t.status))

  const submit = (values: Record<string, unknown>) => {
    if (!dialog) return
    const { row, mode } = dialog
    if (mode === 'assign') {
      tickets.patch(row.id, { assignedToUserId: String(values.assignee) })
      notify.success('Ticket assigned', `${row.id} now belongs to ${userName(String(values.assignee))}.`)
    } else if (mode === 'status') {
      const status = String(values.status) as TicketStatus
      tickets.patch(row.id, { status, resolvedAt: isClosed(status) ? tickets.now() : null })
      notify.success('Status changed', `${row.id} is now ${humanize(status)}.`)
    } else {
      const level = String(values.level) as TicketRow['escalationLevel']
      tickets.patch(row.id, { status: 'ESCALATED', escalationLevel: level })
      if (!escalations.rows.some((e) => e.ticketId === row.id && e.status !== 'RESOLVED'))
        escalations.add({
          id: escalations.nextId('support_escalation'),
          ticketId: row.id,
          reason: String(values.reason).trim(),
          severity: row.priority,
          status: 'OPEN',
          level,
          assigneeUserId: row.assignedToUserId,
          escalatedAt: escalations.now(),
          slaDueAt: row.slaDueAt,
          history: [
            { at: row.openedAt, text: `Ticket opened by ${requesterName(row)}` },
            {
              at: escalations.now(),
              text: `Escalated to ${level === 'RESELLER' ? 'the reseller' : 'the platform team'}`,
            },
          ],
        })
      notify.success('Ticket escalated', 'It now appears on the Escalations page.')
    }
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Support Tickets"
        description="Tickets opened by tenants and resellers, with priority, status, who is handling them and their SLA. Common to both CRMs. Changes apply to this tab only."
        crumbs={sectionCrumbs(crm, 'Support', 'Support Tickets')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Tickets" value={rows.length} hint="Every status" icon={LifeBuoyIcon} />
        <StatCard label="Open" value={open.length} hint="Not resolved or closed" icon={WrenchIcon} />
        <StatCard
          label="Urgent or high"
          value={open.filter((t) => t.priority === 'URGENT' || t.priority === 'HIGH').length}
          hint="Among open tickets"
          icon={AlertTriangleIcon}
        />
        <StatCard
          label="Past SLA"
          value={open.filter(isOverdue).length}
          hint="Open, past their SLA time"
          icon={ClockIcon}
          valueClassName={open.some(isOverdue) ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Resolved"
          value={rows.filter((t) => isClosed(t.status)).length}
          hint="Resolved or closed"
          icon={CheckCircle2Icon}
        />
      </StatGrid>
      <ResourceView<TicketRow>
        data={tickets}
        noun="tickets"
        caption="Support tickets"
        searchLabel="Search tickets"
        searchPlaceholder="Search by subject, ticket, requester or tenant"
        searchText={(t) => `${t.subject} ${t.id} ${requesterName(t)} ${tenantOf(t)} ${t.category}`}
        rowLabel={(t) => t.id}
        emptyIcon={LifeBuoyIcon}
        dateFilter={{ label: 'Opened', value: (t) => t.openedAt }}
        sortValues={{
          opened: (t) => Date.parse(t.openedAt),
          subject: (t) => t.subject,
          priority: (t) => ['LOW', 'NORMAL', 'HIGH', 'URGENT'].indexOf(t.priority),
          status: (t) => t.status,
          id: (t) => t.id,
        }}
        initialSort={{ columnId: 'opened', direction: 'desc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: statusOptions,
            predicate: (t, v) => t.status === v,
          },
          {
            id: 'priority',
            label: 'Priority',
            allLabel: 'Any priority',
            options: priorityOptions,
            predicate: (t, v) => t.priority === v,
          },
          {
            id: 'category',
            label: 'Category',
            allLabel: 'All categories',
            options: categoryOptions,
            predicate: (t, v) => t.category === v,
          },
          {
            id: 'assignee',
            label: 'Assignee',
            allLabel: 'Anyone',
            options: [{ value: 'NONE', label: 'Unassigned' }, ...SUPPORT_STAFF],
            predicate: (t, v) => (v === 'NONE' ? t.assignedToUserId === null : t.assignedToUserId === v),
          },
        ]}
        exportColumns={[
          { header: 'Ticket', value: (t) => t.id },
          { header: 'Subject', value: (t) => t.subject },
          { header: 'Tenant', value: (t) => tenantOf(t) },
          { header: 'Priority', value: (t) => t.priority },
          { header: 'Status', value: (t) => t.status },
          { header: 'Opened', value: (t) => t.openedAt },
        ]}
        exportName="support-tickets.csv"
        columns={(view) => [
          {
            id: 'id',
            header: 'Ticket',
            sortable: true,
            cell: (t) => <span className="font-mono text-xs">{t.id.replace('support_ticket_', '#')}</span>,
          },
          {
            id: 'subject',
            header: 'Subject',
            sortable: true,
            className: 'whitespace-normal',
            cell: (t) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(t)}
                >
                  {t.subject}
                </button>
                <span className="text-muted-foreground text-xs">
                  {requesterName(t)} · {tenantOf(t)}
                </span>
              </div>
            ),
          },
          { id: 'category', header: 'Category', hideBelow: 'lg', cell: (t) => humanize(t.category) },
          {
            id: 'priority',
            header: 'Priority',
            sortable: true,
            cell: (t) => <PriorityBadge value={t.priority} />,
          },
          {
            id: 'status',
            header: 'Status',
            sortable: true,
            cell: (t) => <TicketStatusBadge value={t.status} />,
          },
          {
            id: 'assignee',
            header: 'Assignee',
            hideBelow: 'md',
            cell: (t) =>
              t.assignedToUserId ? (
                userName(t.assignedToUserId)
              ) : (
                <span className="text-muted-foreground">Unassigned</span>
              ),
          },
          {
            id: 'opened',
            header: 'Opened',
            sortable: true,
            hideBelow: 'xl',
            cell: (t) => formatDateTime(t.openedAt),
          },
        ]}
        actions={(t, view) => [
          { label: 'View ticket', icon: EyeIcon, onSelect: () => view.open(t) },
          {
            label: 'Assign',
            icon: UserCogIcon,
            separated: true,
            onSelect: () => setDialog({ row: t, mode: 'assign' }),
          },
          { label: 'Change status', icon: WrenchIcon, onSelect: () => setDialog({ row: t, mode: 'status' }) },
          {
            label: 'Escalate',
            icon: FlagIcon,
            disabled: isClosed(t.status),
            onSelect: () => setDialog({ row: t, mode: 'escalate' }),
          },
        ]}
        details={{
          title: (t) => (
            <>
              <span>{t.subject}</span>
              <TicketStatusBadge value={t.status} />
            </>
          ),
          description: (t) => `${t.id} · opened ${formatDateTime(t.openedAt)}`,
          body: (t) => {
            const thread = messages.rows
              .filter((m) => m.ticketId === t.id)
              .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
            const esc = escalations.rows.filter((e) => e.ticketId === t.id)
            return (
              <>
                <div className="flex flex-wrap gap-2">
                  <PriorityBadge value={t.priority} />
                  {isOverdue(t) && <StatusBadge tone="danger">Past SLA</StatusBadge>}
                  <Badge variant="secondary">{humanize(t.category)}</Badge>
                </div>
                <DetailList
                  items={[
                    { label: 'Requester', value: requesterName(t) },
                    { label: 'Tenant', value: tenantOf(t) },
                    {
                      label: 'Assignee',
                      value: t.assignedToUserId ? userName(t.assignedToUserId) : 'Unassigned',
                    },
                    { label: 'Escalation level', value: humanize(t.escalationLevel) },
                    {
                      label: 'First response',
                      value: t.firstResponseAt ? formatDateTime(t.firstResponseAt) : 'Not yet',
                    },
                    { label: 'SLA due', value: formatDateTime(t.slaDueAt) },
                    {
                      label: 'Resolved',
                      value: t.resolvedAt ? formatDateTime(t.resolvedAt) : 'Not resolved',
                    },
                  ]}
                />
                <DetailsSection title={`Messages (${thread.length})`}>
                  <ol className="flex flex-col gap-2" aria-label="Ticket messages">
                    {thread.map((m) => (
                      <li key={m.id} className="rounded-lg border p-3 text-sm">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {userName(m.authorUserId)}
                          {m.isInternal && <Badge variant="outline">Internal note</Badge>}
                        </p>
                        <p>{m.body}</p>
                        <p className="text-muted-foreground text-xs">{formatDateTime(m.createdAt)}</p>
                      </li>
                    ))}
                  </ol>
                  <Link
                    className="text-primary text-sm underline-offset-4 hover:underline"
                    href={`${crmPath(crm, '/super-admin/support-messages')}?ticket=${t.id}`}
                  >
                    Reply in Support Messages
                  </Link>
                </DetailsSection>
                <DetailsSection title={`Escalations (${esc.length})`}>
                  {esc.length === 0 ? (
                    <p className="text-muted-foreground text-sm">Not escalated.</p>
                  ) : (
                    <ul className="text-sm">
                      {esc.map((e) => (
                        <li key={e.id}>
                          {e.id}: {e.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </DetailsSection>
                <Alert>
                  <AlertDescription>
                    Mock tickets. Assignment, status changes and escalation change this tab only.
                  </AlertDescription>
                </Alert>
              </>
            )
          },
          footer: (t) => (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setDialog({ row: t, mode: 'assign' })}>
                Assign
              </Button>
              <Button variant="outline" onClick={() => setDialog({ row: t, mode: 'status' })}>
                Change status
              </Button>
            </div>
          ),
        }}
      />
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={
          dialog?.mode === 'assign'
            ? 'Assign ticket'
            : dialog?.mode === 'status'
              ? 'Change status'
              : 'Escalate ticket'
        }
        description={dialog ? dialog.row.subject : ''}
        fields={
          dialog?.mode === 'assign'
            ? [
                {
                  name: 'assignee',
                  label: 'Assign to',
                  type: 'select',
                  required: true,
                  options: SUPPORT_STAFF,
                },
              ]
            : dialog?.mode === 'status'
              ? [{ name: 'status', label: 'Status', type: 'select', required: true, options: statusOptions }]
              : [
                  {
                    name: 'level',
                    label: 'Escalate to',
                    type: 'select',
                    required: true,
                    options: [
                      { value: 'RESELLER', label: 'Reseller' },
                      { value: 'PLATFORM', label: 'Platform team' },
                    ],
                  },
                  {
                    name: 'reason',
                    label: 'Reason',
                    type: 'textarea',
                    required: true,
                    validate: (v) =>
                      String(v).trim().length < 10 ? 'Give a reason of at least 10 characters' : null,
                  },
                ]
        }
        initial={
          dialog?.mode === 'assign'
            ? { assignee: dialog.row.assignedToUserId ?? '' }
            : dialog?.mode === 'status'
              ? { status: dialog.row.status }
              : { level: 'PLATFORM', reason: '' }
        }
        submitLabel={
          dialog?.mode === 'assign' ? 'Assign' : dialog?.mode === 'status' ? 'Change status' : 'Escalate'
        }
        onSubmit={submit}
      />
    </div>
  )
}
