'use client'

import {
  AlertTriangleIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  EyeIcon,
  HeartHandshakeIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SkipForwardIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import {
  AddFollowUpDialog,
  FollowUpActionDialog,
  PlaybookDialog,
  type FollowUpAction,
} from '@/features/super-admin/communication/follow-up/follow-up-dialogs'
import {
  CHANNEL_OPTIONS,
  TERMS,
  displayStatus,
  summarizeFollowUps,
  todayKey,
} from '@/features/super-admin/communication/follow-up/follow-up-model'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { formatDate, formatDateTime } from '@/features/super-admin/communication/shared/format'
import {
  CHANNEL_ICON,
  ConsentStateBadge,
  FollowUpBadge,
  followUpOptions,
} from '@/features/super-admin/communication/shared/labels'
import { staffName, staffOfTenant } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import type { FollowUp } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import { followUpChanged } from '@/redux/communication/communication-slice'
import { consentState } from '@/redux/communication/rules'

const PAGE_SIZE = 7

type Filters = { status: string; channel: string; assignee: string; step: string }
const INITIAL_FILTERS: Filters = { status: ALL, channel: ALL, assignee: ALL, step: ALL }

const CHANNEL_CONSENT = { SMS: 'SMS', EMAIL: 'EMAIL', CALL: 'CALL' } as const

/**
 * Post-closing and long-term follow-up for one CRM. A closed file moves into a schedule of timed follow-ups, and
 * the CRMs use their own words and steps: a Mortgage CRM has closed loans and retention, a Realtor CRM has closed
 * transactions and past-client nurture. Completing a follow-up here only records it: nothing is sent.
 */
export function FollowUpPage({ crm }: { crm: CrmModule }) {
  const { data, dispatch, stamp, contactName, contactOf } = useCommunication(crm)
  const { can } = useCommunicationScope()
  const canUpdate = can('workflow_automation:update')
  const crumbs = useCommunicationCrumbs(crm, 'Post-closing follow-up')
  const terms = TERMS[crm]
  const today = todayKey(communicationNow())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [actionTarget, setActionTarget] = useState<{ followUp: FollowUp; action: FollowUpAction } | null>(
    null,
  )
  const [addOpen, setAddOpen] = useState(false)
  const [playbookOpen, setPlaybookOpen] = useState(false)

  const playbook = data.playbooks[0]
  const table = useTableState({
    rows: data.followUps,
    searchText: (f) =>
      `${contactName(f.contactId)} ${f.label} ${f.recordLabel} ${staffName(f.assigneeUserId)}`,
    filterPredicates: {
      status: (f: FollowUp, v: string) => displayStatus(f, today) === v,
      channel: (f: FollowUp, v: string) => f.channel === v,
      assignee: (f: FollowUp, v: string) => f.assigneeUserId === v,
      step: (f: FollowUp, v: string) => f.stepKey === v,
    },
    initialFilters: INITIAL_FILTERS,
    sortValues: {
      due: (f: FollowUp) => Date.parse(f.dueOn),
      contact: (f: FollowUp) => contactName(f.contactId),
      step: (f: FollowUp) => f.label,
      assignee: (f: FollowUp) => staffName(f.assigneeUserId),
    },
    initialSort: { columnId: 'due', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const summary = useMemo(() => summarizeFollowUps(data.followUps, today), [data.followUps, today])
  const selected = data.followUps.find((f) => f.id === selectedId) ?? null
  const assigneeOptions = useMemo(
    () =>
      [...new Set(data.followUps.map((f) => f.assigneeUserId))].map((id) => ({
        value: id,
        label: staffName(id),
      })),
    [data.followUps],
  )
  const stepOptions = useMemo(
    () => (playbook ? playbook.steps.map((s) => ({ value: s.key, label: s.label })) : []),
    [playbook],
  )
  const history = useMemo(
    () =>
      data.followUps
        .flatMap((f) => f.history.map((h) => ({ ...h, followUp: f })))
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
        .slice(0, 15),
    [data.followUps],
  )
  const templateName = (id: string | null) => data.templates.find((t) => t.id === id)?.name ?? 'No template'

  const reopen = (f: FollowUp) => {
    dispatch(followUpChanged({ crm, id: f.id, change: { type: 'reopen' }, ...stamp() }))
    notify.success('Follow-up reopened', `${f.label} is scheduled again.`)
  }
  const reassign = (f: FollowUp, userId: string) => {
    dispatch(
      followUpChanged({
        crm,
        id: f.id,
        change: { type: 'reassign', assigneeUserId: userId, toName: staffName(userId) },
        ...stamp(),
      }),
    )
    notify.success('Follow-up reassigned', `${f.label} now belongs to ${staffName(userId)}.`)
  }

  const menuFor = (f: FollowUp): RowAction[] => {
    const actions: RowAction[] = [
      { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(f.id) },
    ]
    if (f.status === 'SCHEDULED') {
      actions.push({
        label: 'Mark completed',
        icon: CheckCircle2Icon,
        separated: true,
        onSelect: () => setActionTarget({ followUp: f, action: 'complete' }),
      })
      actions.push({
        label: 'Reschedule',
        icon: CalendarClockIcon,
        onSelect: () => setActionTarget({ followUp: f, action: 'reschedule' }),
      })
      actions.push({
        label: 'Skip',
        icon: SkipForwardIcon,
        onSelect: () => setActionTarget({ followUp: f, action: 'skip' }),
      })
    } else actions.push({ label: 'Reopen', icon: RotateCcwIcon, separated: true, onSelect: () => reopen(f) })
    return canUpdate ? actions : actions.filter((a) => a.label === 'View details')
  }

  const columns: Column<FollowUp>[] = [
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      className: 'whitespace-normal',
      cell: (f) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setSelectedId(f.id)}
          >
            {contactName(f.contactId)}
          </button>
          <span className="text-muted-foreground line-clamp-1 text-xs">{f.recordLabel}</span>
        </div>
      ),
    },
    {
      id: 'step',
      header: 'Follow-up',
      sortable: true,
      className: 'whitespace-normal',
      cell: (f) => {
        const Icon = CHANNEL_ICON[f.channel]
        return (
          <span className="flex items-center gap-2">
            <Icon aria-label={f.channel} className="text-muted-foreground size-3.5 shrink-0" />
            {f.label}
          </span>
        )
      },
    },
    { id: 'due', header: 'Due', sortable: true, cell: (f) => formatDate(f.dueOn) },
    {
      id: 'assignee',
      header: 'Assigned to',
      sortable: true,
      hideBelow: 'md',
      cell: (f) => staffName(f.assigneeUserId),
    },
    { id: 'status', header: 'Status', cell: (f) => <FollowUpBadge status={displayStatus(f, today)} /> },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (f) => (
        <RowActionsMenu label={`${f.label} for ${contactName(f.contactId)}`} actions={menuFor(f)} />
      ),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Post-Closing & Long-Term Follow-Up"
        description={`${terms.intro} Closed files of the other CRM are kept apart.`}
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
        actions={
          canUpdate && (
            <Button onClick={() => setAddOpen(true)} disabled={!playbook}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add follow-up
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Upcoming"
          value={summary.upcoming}
          hint="Scheduled, not due yet"
          icon={CalendarClockIcon}
        />
        <StatCard
          label="Overdue"
          value={summary.overdue}
          hint="Past the due date"
          icon={AlertTriangleIcon}
          valueClassName={summary.overdue ? 'text-destructive' : undefined}
        />
        <StatCard label="Completed" value={summary.completed} hint="Done" icon={CheckCircle2Icon} />
        <StatCard
          label="Skipped"
          value={summary.skipped}
          hint="Not needed or not allowed"
          icon={SkipForwardIcon}
        />
      </StatGrid>

      <Tabs defaultValue="followups" className="gap-4">
        <TabsList>
          <TabsTrigger value="followups">Follow-ups</TabsTrigger>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="followups" className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search follow-ups"
            searchPlaceholder={`Search by contact, step or ${terms.record}`}
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={followUpOptions}
            />
            <FilterSelect
              label="Step"
              value={table.filters.step}
              onValueChange={(v) => table.setFilter('step', v)}
              allLabel="All steps"
              options={stepOptions}
            />
            <FilterSelect
              label="Channel"
              value={table.filters.channel}
              onValueChange={(v) => table.setFilter('channel', v)}
              allLabel="All channels"
              options={CHANNEL_OPTIONS}
            />
            <FilterSelect
              label="Assignee"
              value={table.filters.assignee}
              onValueChange={(v) => table.setFilter('assignee', v)}
              allLabel="Anyone"
              options={assigneeOptions}
            />
          </FilterBar>
          <DataTable
            rows={table.result.rows}
            columns={columns}
            getRowId={(f) => f.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Follow-ups of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`}
            empty={
              <EmptyResults
                icon={HeartHandshakeIcon}
                title="No follow-ups match"
                description="Nothing matches the search and filters."
                onReset={table.isFiltered ? table.reset : undefined}
              />
            }
          />
          <TablePagination
            page={table.result.page}
            pageCount={table.result.pageCount}
            total={table.result.total}
            from={table.result.from}
            to={table.result.to}
            noun="follow-ups"
            onPageChange={table.setPage}
          />
        </TabsContent>

        <TabsContent value="schedule">
          {playbook ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {playbook.name}
                  <StatusBadge tone={playbook.status === 'ACTIVE' ? 'success' : 'info'}>
                    {playbook.status === 'ACTIVE' ? 'Active' : 'Paused'}
                  </StatusBadge>
                </CardTitle>
                <CardDescription>{playbook.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <ol className="flex flex-col gap-2" aria-label="Schedule steps">
                  {playbook.steps.map((s, index) => {
                    const Icon = CHANNEL_ICON[s.channel]
                    return (
                      <li key={s.id} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                        <Icon aria-hidden className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {index + 1}. {s.label} · {s.offsetDays} days after closing
                          </span>
                          <span className="text-muted-foreground">
                            {s.channel === 'CALL' ? 'Creates a task' : templateName(s.templateId)}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ol>
                {canUpdate && (
                  <div>
                    <Button variant="outline" onClick={() => setPlaybookOpen(true)}>
                      <PencilIcon data-icon="inline-start" aria-hidden />
                      Edit schedule
                    </Button>
                  </div>
                )}
                <Alert>
                  <AlertDescription>
                    {crm === 'mortgage'
                      ? 'The three steps (referral ask, refinance check-in, annual review) come from the retention playbook in the sample data.'
                      : 'The Realtor steps are an assumption: the sample data only names the Past Client Nurture stage and the monthly market update.'}
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>
          ) : (
            <EmptyResults title="No schedule" description="This CRM has no post-closing schedule yet." />
          )}
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Recent history</CardTitle>
              <CardDescription>The latest changes to follow-ups of this CRM, newest first.</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="flex flex-col divide-y" aria-label="Follow-up history">
                {history.map((h, index) => (
                  <li key={`${h.followUp.id}-${index}`} className="flex flex-col gap-0.5 py-3 text-sm">
                    <span>
                      <button
                        type="button"
                        className="text-primary underline-offset-4 hover:underline"
                        onClick={() => setSelectedId(h.followUp.id)}
                      >
                        {h.followUp.label}
                      </button>{' '}
                      for {contactName(h.followUp.contactId)}: {h.text}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {h.byUserId ? staffName(h.byUserId) : 'System'} · {formatDateTime(h.at)}
                    </span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.label}</span>
              <FollowUpBadge status={displayStatus(selected, today)} />
            </>
          )
        }
        description={selected ? `${contactName(selected.contactId)} · ${selected.recordLabel}` : ''}
        footer={
          selected &&
          canUpdate &&
          (selected.status === 'SCHEDULED' ? (
            <Button
              onClick={() => {
                const f = selected
                setSelectedId(null)
                setActionTarget({ followUp: f, action: 'complete' })
              }}
            >
              <CheckCircle2Icon data-icon="inline-start" aria-hidden />
              Mark completed
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => {
                reopen(selected)
                setSelectedId(null)
              }}
            >
              <RotateCcwIcon data-icon="inline-start" aria-hidden />
              Reopen
            </Button>
          ))
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                {
                  label: `Closed ${terms.record === 'closed loan' ? 'loan' : 'transaction'} on`,
                  value: formatDate(selected.closedOn),
                },
                { label: 'Due', value: formatDate(selected.dueOn) },
                { label: 'Channel', value: CHANNEL_OPTIONS.find((o) => o.value === selected.channel)?.label },
                {
                  label: 'Template',
                  value: selected.channel === 'CALL' ? 'Creates a task' : templateName(selected.templateId),
                },
                { label: 'Contact phone', value: contactOf(selected.contactId)?.phone },
                { label: 'Contact email', value: contactOf(selected.contactId)?.email },
              ]}
            />
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">
                Consent for{' '}
                {selected.channel === 'CALL' ? 'calls' : selected.channel === 'SMS' ? 'SMS' : 'email'}
              </span>
              <ConsentStateBadge
                state={consentState(
                  data,
                  selected.contactId,
                  CHANNEL_CONSENT[selected.channel],
                  communicationNow(),
                )}
              />
            </div>
            <FilterSelect
              label="Assigned to"
              value={selected.assigneeUserId}
              onValueChange={(v) => reassign(selected, v)}
              options={(() => {
                const contact = contactOf(selected.contactId)
                const options = contact ? staffOfTenant(contact.tenantId, crm) : []
                return options.some((o) => o.value === selected.assigneeUserId)
                  ? options
                  : [
                      { value: selected.assigneeUserId, label: staffName(selected.assigneeUserId) },
                      ...options,
                    ]
              })()}
            />
            {selected.note && (
              <DetailsSection title="Note">
                <p className="text-sm">{selected.note}</p>
              </DetailsSection>
            )}
            <DetailsSection title="History">
              <ol className="flex flex-col gap-2" aria-label="History of this follow-up">
                {selected.history.map((h, index) => (
                  <li key={index} className="rounded-lg border p-3 text-sm">
                    <p>{h.text}</p>
                    <p className="text-muted-foreground text-xs">
                      {h.byUserId ? staffName(h.byUserId) : 'System'} · {formatDateTime(h.at)}
                    </p>
                  </li>
                ))}
              </ol>
            </DetailsSection>
            <Alert>
              <CalendarCheckIcon aria-hidden />
              <AlertDescription>
                Completing a follow-up records it only. Nothing is sent to the contact.
              </AlertDescription>
            </Alert>
          </>
        )}
      </DetailsSheet>

      <FollowUpActionDialog
        crm={crm}
        followUp={actionTarget?.followUp ?? null}
        action={actionTarget?.action ?? null}
        onClose={() => setActionTarget(null)}
      />
      {playbook && (
        <AddFollowUpDialog crm={crm} playbook={playbook} open={addOpen} onOpenChange={setAddOpen} />
      )}
      <PlaybookDialog
        crm={crm}
        playbook={playbook ?? null}
        open={playbookOpen}
        onOpenChange={setPlaybookOpen}
      />
    </div>
  )
}
