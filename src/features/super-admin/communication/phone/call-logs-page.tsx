'use client'

import {
  EyeIcon,
  PencilIcon,
  PhoneIcon,
  PhoneMissedIcon,
  PhoneOffIcon,
  TimerIcon,
  VoicemailIcon,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { BreakdownCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { summarizeCalls } from '@/features/super-admin/communication/phone/phone-model'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import {
  DateRangeFilter,
  EMPTY_RANGE,
  inRange,
  isBackwards,
  type DateRange,
} from '@/features/super-admin/communication/shared/date-range'
import { formatClock, formatDate, formatDateTime } from '@/features/super-admin/communication/shared/format'
import {
  CALL_DISPOSITION_LABEL,
  CallDispositionBadge,
  callDispositionOptions,
} from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import type { CallLog } from '@/mocks/communication/types'
import { callNoteSaved } from '@/redux/communication/communication-slice'

const PAGE_SIZE = 8

type Filters = { outcome: string; direction: string; assignee: string; recording: string }
const INITIAL_FILTERS: Filters = { outcome: ALL, direction: ALL, assignee: ALL, recording: ALL }

const filterPredicates = {
  outcome: (c: CallLog, v: string) => c.disposition === v,
  direction: (c: CallLog, v: string) => c.direction === v,
  assignee: (c: CallLog, v: string) => c.assigneeUserId === v,
  recording: (c: CallLog, v: string) => (v === 'WITH' ? c.recording !== null : c.recording === null),
}

/**
 * Call logs of one CRM: direction, assignee, outcome and recording details. The prototype records no audio, so a
 * recording shows only its details (length, the consent that covers it, and how long it is kept), never a player.
 */
export function CallLogsPage({ crm, extra }: { crm: CrmModule; extra?: React.ReactNode }) {
  const { data, dispatch, contactName, contactOf } = useCommunication(crm)
  const { canWork } = useCommunicationScope()
  const crumbs = useCommunicationCrumbs(crm, 'Call Logs & Recordings')
  const paramCall = useSearchParams().get('call')
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE)
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [editing, setEditing] = useState<CallLog | null>(null)
  const [noteDraft, setNoteDraft] = useState('')

  const inDates = useMemo(() => data.calls.filter((c) => inRange(c.startedAt, range)), [data.calls, range])
  const summary = useMemo(() => summarizeCalls(inDates), [inDates])
  const searchText = (c: CallLog) =>
    `${contactName(c.contactId)} ${staffName(c.assigneeUserId)} ${c.summary ?? ''} ${contactOf(c.contactId)?.phone ?? ''}`
  const sortValues = {
    started: (c: CallLog) => Date.parse(c.startedAt),
    contact: (c: CallLog) => contactName(c.contactId),
    duration: (c: CallLog) => c.durationSeconds,
    assignee: (c: CallLog) => staffName(c.assigneeUserId),
  }
  const table = useTableState({
    rows: inDates,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'started', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const assignees = useMemo(
    () =>
      [...new Set(data.calls.map((c) => c.assigneeUserId))].map((id) => ({
        value: id,
        label: staffName(id),
      })),
    [data.calls],
  )
  const outcomeBreakdown = (['CONNECTED', 'VOICEMAIL', 'NO_ANSWER', 'NOT_PLACED'] as const).map((d) => ({
    label: CALL_DISPOSITION_LABEL[d],
    value: inDates.filter((c) => c.disposition === d).length,
  }))

  const selectedId = picked === undefined ? paramCall : picked
  const selected = data.calls.find((c) => c.id === selectedId) ?? null
  const filtered = table.isFiltered || range.from !== '' || range.to !== ''
  const reset = () => {
    table.reset()
    setRange(EMPTY_RANGE)
  }

  const openNote = (call: CallLog) => {
    setEditing(call)
    setNoteDraft(call.summary ?? '')
  }
  const saveNote = () => {
    if (!editing) return
    dispatch(callNoteSaved({ crm, id: editing.id, summary: noteDraft }))
    notify.success('Call note saved', 'Saved in this session only.')
    setEditing(null)
  }

  const columns: Column<CallLog>[] = [
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      cell: (c) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setPicked(c.id)}
          >
            {contactName(c.contactId)}
          </button>
          <span className="text-muted-foreground text-xs">{contactOf(c.contactId)?.phone}</span>
        </div>
      ),
    },
    {
      id: 'direction',
      header: 'Direction',
      hideBelow: 'sm',
      cell: (c) => (c.direction === 'INBOUND' ? 'Inbound' : 'Outbound'),
    },
    {
      id: 'assignee',
      header: 'Assigned to',
      sortable: true,
      hideBelow: 'md',
      cell: (c) => staffName(c.assigneeUserId),
    },
    { id: 'outcome', header: 'Outcome', cell: (c) => <CallDispositionBadge disposition={c.disposition} /> },
    {
      id: 'duration',
      header: 'Duration',
      sortable: true,
      hideBelow: 'sm',
      className: 'tabular-nums',
      cell: (c) => (c.durationSeconds ? formatClock(c.durationSeconds) : '–'),
    },
    {
      id: 'started',
      header: 'Started',
      sortable: true,
      hideBelow: 'lg',
      cell: (c) => formatDateTime(c.startedAt),
    },
    {
      id: 'recording',
      header: 'Recording',
      hideBelow: 'xl',
      cell: (c) =>
        c.recording ? (
          <Badge variant="secondary">Details only</Badge>
        ) : (
          <span className="text-muted-foreground text-xs">None</span>
        ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (c) => (
        <RowActionsMenu
          label={`${contactName(c.contactId)} call`}
          actions={[
            { label: 'View details', icon: EyeIcon, onSelect: () => setPicked(c.id) },
            ...(canWork ? [{ label: 'Edit note', icon: PencilIcon, onSelect: () => openNote(c) }] : []),
          ]}
        />
      ),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Call Logs & Recordings"
        description="Every call of this CRM with its direction, assignee and outcome. Recordings show their details only: this prototype records and stores no audio."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
        actions={
          <ExportButton
            rows={table.filteredRows}
            filename={`${crm}-call-logs.csv`}
            columns={[
              { header: 'Contact', value: (c) => contactName(c.contactId) },
              { header: 'Direction', value: (c) => c.direction },
              { header: 'Assigned to', value: (c) => staffName(c.assigneeUserId) },
              { header: 'Outcome', value: (c) => CALL_DISPOSITION_LABEL[c.disposition] },
              { header: 'Duration (seconds)', value: (c) => c.durationSeconds },
              { header: 'Started', value: (c) => c.startedAt },
              { header: 'Simulated', value: (c) => c.simulated },
            ]}
          />
        }
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Total calls" value={summary.total} hint="In the date range" icon={PhoneIcon} />
        <StatCard label="Connected" value={summary.connected} hint="Someone answered" icon={PhoneIcon} />
        <StatCard
          label="Missed"
          value={summary.missed}
          hint="No answer or voicemail"
          icon={PhoneMissedIcon}
        />
        <StatCard
          label="Not placed"
          value={summary.notPlaced}
          hint="Stopped by consent or do-not-call"
          icon={PhoneOffIcon}
        />
        <StatCard
          label="Average talk time"
          value={formatClock(summary.averageSeconds)}
          hint="Connected calls"
          icon={TimerIcon}
        />
      </StatGrid>

      {extra}

      <BreakdownCard
        title="Calls by outcome"
        description="How the calls in the date range ended."
        items={outcomeBreakdown}
        isMoney={false}
        emptyText="No calls in this date range."
      />

      <div className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search call logs"
          searchPlaceholder="Search by contact, number, assignee or note"
          canReset={filtered}
          onReset={reset}
        >
          <FilterSelect
            label="Outcome"
            value={table.filters.outcome}
            onValueChange={(v) => table.setFilter('outcome', v)}
            allLabel="All outcomes"
            options={callDispositionOptions}
          />
          <FilterSelect
            label="Direction"
            value={table.filters.direction}
            onValueChange={(v) => table.setFilter('direction', v)}
            allLabel="Both directions"
            options={[
              { value: 'INBOUND', label: 'Inbound' },
              { value: 'OUTBOUND', label: 'Outbound' },
            ]}
          />
          <FilterSelect
            label="Assignee"
            value={table.filters.assignee}
            onValueChange={(v) => table.setFilter('assignee', v)}
            allLabel="Anyone"
            options={assignees}
          />
          <FilterSelect
            label="Recording"
            value={table.filters.recording}
            onValueChange={(v) => table.setFilter('recording', v)}
            allLabel="With or without"
            options={[
              { value: 'WITH', label: 'Has recording details' },
              { value: 'WITHOUT', label: 'No recording' },
            ]}
          />
          <DateRangeFilter value={range} onChange={setRange} label="Started" />
        </FilterBar>
        {isBackwards(range) && (
          <p role="alert" className="text-destructive text-sm">
            The start date is after the end date, so no call can match.
          </p>
        )}
        <DataTable
          rows={table.result.rows}
          columns={columns}
          getRowId={(c) => c.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={`Call logs of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`}
          empty={
            <EmptyResults
              icon={VoicemailIcon}
              title="No calls match"
              description="Nothing matches the search, filters and dates."
              onReset={filtered ? reset : undefined}
            />
          }
        />
        <TablePagination
          page={table.result.page}
          pageCount={table.result.pageCount}
          total={table.result.total}
          from={table.result.from}
          to={table.result.to}
          noun="calls"
          onPageChange={table.setPage}
        />
      </div>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setPicked(null)}
        title={
          selected && (
            <>
              <span>{contactName(selected.contactId)}</span>
              <CallDispositionBadge disposition={selected.disposition} />
            </>
          )
        }
        description={
          selected
            ? `${selected.direction === 'INBOUND' ? 'Inbound' : 'Outbound'} call · ${formatDate(selected.startedAt)}`
            : ''
        }
        footer={
          selected &&
          canWork && (
            <Button
              variant="outline"
              onClick={() => {
                setPicked(null)
                openNote(selected)
              }}
            >
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit note
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Call ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'Started', value: formatDateTime(selected.startedAt) },
                {
                  label: 'Duration',
                  value: selected.durationSeconds ? formatClock(selected.durationSeconds) : 'No talk time',
                },
                { label: 'Assigned to', value: staffName(selected.assigneeUserId) },
                { label: 'Number', value: contactOf(selected.contactId)?.phone },
                {
                  label: 'Source',
                  value: selected.simulated ? 'Practice dialer (simulated)' : 'Sample data (mock event)',
                },
              ]}
            />
            {selected.blockReason && (
              <Alert variant="destructive">
                <AlertTitle>Call not placed</AlertTitle>
                <AlertDescription>{BLOCK_REASON_LABEL[selected.blockReason]}.</AlertDescription>
              </Alert>
            )}
            <DetailsSection title="Note">
              <p className="text-sm">
                {selected.summary ?? <span className="text-muted-foreground">No note.</span>}
              </p>
            </DetailsSection>
            <DetailsSection title="Recording">
              {selected.recording ? (
                <>
                  <StatusBadge tone="neutral">Mock recording: details only</StatusBadge>
                  <DetailList
                    items={[
                      { label: 'Recording length', value: formatClock(selected.recording.durationSeconds) },
                      {
                        label: 'Disclosure played',
                        value: selected.recording.disclosurePlayed ? 'Yes' : 'No',
                      },
                      {
                        label: 'Consent record',
                        value: (
                          <span className="font-mono text-xs">
                            {selected.recording.consentEventId ?? 'None'}
                          </span>
                        ),
                      },
                      { label: 'Kept until', value: formatDate(selected.recording.retentionUntil) },
                    ]}
                  />
                  <p className="text-muted-foreground text-sm">
                    There is no audio to play. This prototype does not record or store calls.
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">
                  This call was not recorded. A call is only recorded with recording consent on file and a
                  disclosure played.
                </p>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <DetailsSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title="Edit call note"
        description={
          editing ? `${contactName(editing.contactId)} · ${formatDateTime(editing.startedAt)}` : ''
        }
        footer={<Button onClick={saveNote}>Save note</Button>}
      >
        <Textarea
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          aria-label="Call note"
          rows={5}
          placeholder="What was discussed?"
        />
      </DetailsSheet>
    </div>
  )
}
