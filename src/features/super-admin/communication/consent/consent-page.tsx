'use client'

import {
  BanIcon,
  CheckCircle2Icon,
  EyeIcon,
  HourglassIcon,
  MailXIcon,
  SendIcon,
  ShieldCheckIcon,
  ShieldQuestionIcon,
  UserCheckIcon,
  UserXIcon,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import {
  AddDncDialog,
  RecordConsentDialog,
  RequestConsentDialog,
} from '@/features/super-admin/communication/consent/consent-dialogs'
import {
  SOURCE_LABEL,
  buildConsentRows,
  summarizeConsent,
  type ConsentRow,
} from '@/features/super-admin/communication/consent/consent-model'
import { ContactPanel } from '@/features/super-admin/communication/shared/contact-panel'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import {
  DateRangeFilter,
  EMPTY_RANGE,
  inRange,
  type DateRange,
} from '@/features/super-admin/communication/shared/date-range'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import {
  CONSENT_CHANNEL_LABEL,
  ConsentStateBadge,
  consentChannelOptions,
  consentStateOptions,
} from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import {
  CONSENT_CHANNELS,
  type ConsentChannel,
  type ConsentEvent,
  type ConsentRequest,
  type DncEntry,
  type EmailSuppression,
} from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import {
  consentRequestResolved,
  dncReleased,
  suppressionRemoved,
} from '@/redux/communication/communication-slice'
import type { ConsentState } from '@/redux/communication/rules'

const PAGE_SIZE = 7

const STATE_TONE = { SENT: 'info', COMPLETED: 'success', EXPIRED: 'neutral' } as const
const REQUEST_LABEL = { SENT: 'Requested', COMPLETED: 'Answered', EXPIRED: 'Expired' } as const

/**
 * Consent for each contact of one CRM, channel by channel. SMS, email, calls and call recording are separate: a
 * grant for one is never read as a grant for another, and a channel with no record shows as "No record", never as
 * consent. The history is append-only. This page records what staff enter and does not claim legal compliance.
 */
export function ConsentPage({
  crm,
  aboveTabs,
  onViewRequest,
}: {
  crm: CrmModule
  /** Something to show between the numbers and the tabs, such as a card for each channel. */
  aboveTabs?: React.ReactNode
  /** When given, every request in the Requests tab has a **View details** action that calls this. */
  onViewRequest?: (request: ConsentRequest) => void
}) {
  const { data, dispatch, stamp, contactName, contactOf } = useCommunication(crm)
  const { can } = useCommunicationScope()
  const canRecord = can('consent_record:create')
  const canAsk = can('communication:create')
  const canDnc = can('dnc_list:create')
  const canDncUpdate = can('dnc_list:update')
  const crumbs = useCommunicationCrumbs(crm, 'Consent & DNC')
  const paramContact = useSearchParams().get('contact')
  const now = communicationNow()
  const [channelSel, setChannelSel] = useState<string>(ALL)
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [record, setRecord] = useState<{
    contactId: string
    channel: ConsentChannel
    status: 'GRANTED' | 'REVOKED'
  } | null>(null)
  const [addDnc, setAddDnc] = useState(false)
  const [requestFor, setRequestFor] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{
    title: string
    description: string
    label: string
    run: () => void
  } | null>(null)
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE)

  const rows = useMemo(() => buildConsentRows(data, now), [data, now])
  const summary = useMemo(() => summarizeConsent(rows), [rows])
  const selectedContactId = picked === undefined ? paramContact : picked
  const selectedContact = selectedContactId ? contactOf(selectedContactId) : undefined

  const stateOf = (r: ConsentRow, state: string) =>
    channelSel === ALL
      ? CONSENT_CHANNELS.some((c) => r.states[c] === state)
      : r.states[channelSel as ConsentChannel] === state

  const contactsTable = useTableState({
    rows,
    searchText: (r) => `${r.contact.fullName} ${r.contact.email} ${r.contact.phone} ${r.contact.role}`,
    filterPredicates: {
      state: (r: ConsentRow, v: string) => stateOf(r, v),
      flag: (r: ConsentRow, v: string) => (v === 'DNC' ? r.dnc : r.suppressed),
    },
    initialFilters: { state: ALL, flag: ALL },
    sortValues: { name: (r: ConsentRow) => r.contact.fullName, role: (r: ConsentRow) => r.contact.role },
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const requestsTable = useTableState({
    rows: data.consentRequests,
    searchText: (r) => contactName(r.contactId),
    filterPredicates: { status: (r: ConsentRequest, v: string) => r.status === v },
    initialFilters: { status: ALL },
    sortValues: {
      sent: (r: ConsentRequest) => Date.parse(r.sentAt),
      contact: (r: ConsentRequest) => contactName(r.contactId),
    },
    initialSort: { columnId: 'sent', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const historyRows = useMemo(
    () => data.consentEvents.filter((e) => inRange(e.at, range)),
    [data.consentEvents, range],
  )
  const historyTable = useTableState({
    rows: historyRows,
    searchText: (e) => `${contactName(e.contactId)} ${e.note} ${SOURCE_LABEL[e.source]}`,
    filterPredicates: {
      channel: (e: ConsentEvent, v: string) => e.channel === v,
      status: (e: ConsentEvent, v: string) => e.status === v,
    },
    initialFilters: { channel: ALL, status: ALL },
    sortValues: {
      at: (e: ConsentEvent) => Date.parse(e.at),
      contact: (e: ConsentEvent) => contactName(e.contactId),
    },
    initialSort: { columnId: 'at', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })

  const history = selectedContactId
    ? data.consentEvents
        .filter((e) => e.contactId === selectedContactId)
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    : []

  const menuFor = (r: ConsentRow): RowAction[] =>
    [
      { label: 'View details and history', icon: EyeIcon, onSelect: () => setPicked(r.contact.id) },
      {
        label: 'Record consent',
        icon: UserCheckIcon,
        separated: true,
        onSelect: () => setRecord({ contactId: r.contact.id, channel: 'SMS', status: 'GRANTED' }),
      },
      {
        label: 'Withdraw consent',
        icon: UserXIcon,
        onSelect: () => setRecord({ contactId: r.contact.id, channel: 'SMS', status: 'REVOKED' }),
      },
      { label: 'Ask permission', icon: SendIcon, onSelect: () => setRequestFor(r.contact.id) },
    ].filter(
      (a) => a.label === 'View details and history' || (a.label === 'Ask permission' ? canAsk : canRecord),
    )

  const stateCell = (state: ConsentState) => <ConsentStateBadge state={state} />
  const contactColumns: Column<ConsentRow>[] = [
    {
      id: 'name',
      header: 'Contact',
      sortable: true,
      className: 'whitespace-normal',
      cell: (r) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setPicked(r.contact.id)}
          >
            {r.contact.fullName}
          </button>
          <span className="text-muted-foreground text-xs">{r.contact.role}</span>
        </div>
      ),
    },
    ...CONSENT_CHANNELS.map<Column<ConsentRow>>((channel) => ({
      id: channel,
      header: CONSENT_CHANNEL_LABEL[channel],
      hideBelow: channel === 'RECORDING' ? 'xl' : channel === 'CALL' ? 'lg' : undefined,
      cell: (r) => stateCell(r.states[channel]),
    })),
    {
      id: 'flags',
      header: 'Do not contact',
      hideBelow: 'md',
      cell: (r) =>
        r.dnc || r.suppressed ? (
          <span className="flex flex-wrap gap-1">
            {r.dnc && <StatusBadge tone="danger">Do-not-call</StatusBadge>}
            {r.suppressed && <StatusBadge tone="danger">Email suppressed</StatusBadge>}
          </span>
        ) : (
          <span className="text-muted-foreground text-xs">None</span>
        ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => <RowActionsMenu label={r.contact.fullName} actions={menuFor(r)} />,
    },
  ]

  const requestColumns: Column<ConsentRequest>[] = [
    { id: 'contact', header: 'Contact', sortable: true, cell: (r) => contactName(r.contactId) },
    {
      id: 'channels',
      header: 'Asked for',
      cell: (r) => r.channelsRequested.map((c) => CONSENT_CHANNEL_LABEL[c]).join(', '),
    },
    { id: 'via', header: 'Sent by', hideBelow: 'md', cell: (r) => (r.sentVia === 'SMS' ? 'Text' : 'Email') },
    {
      id: 'sent',
      header: 'Prepared',
      sortable: true,
      hideBelow: 'md',
      cell: (r) => formatDateTime(r.sentAt),
    },
    { id: 'expires', header: 'Expires', hideBelow: 'lg', cell: (r) => formatDate(r.expiresAt) },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => <StatusBadge tone={STATE_TONE[r.status]}>{REQUEST_LABEL[r.status]}</StatusBadge>,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => {
        const actions: RowAction[] = [
          ...(onViewRequest
            ? [{ label: 'View details', icon: EyeIcon, onSelect: () => onViewRequest(r) }]
            : []),
          ...(r.status === 'SENT' && canAsk
            ? [
                {
                  label: 'Mark as answered (simulate)',
                  icon: CheckCircle2Icon,
                  onSelect: () => {
                    dispatch(
                      consentRequestResolved({
                        crm,
                        id: r.id,
                        outcome: 'COMPLETED',
                        validUntil: new Date(communicationNow() + 365 * 86_400_000).toISOString(),
                        ...stamp(),
                      }),
                    )
                    notify.success(
                      'Request answered (simulated)',
                      'Consent was added to the history for the channels asked.',
                    )
                  },
                },
                {
                  label: 'Let it expire',
                  icon: HourglassIcon,
                  onSelect: () => {
                    dispatch(
                      consentRequestResolved({
                        crm,
                        id: r.id,
                        outcome: 'EXPIRED',
                        validUntil: '',
                        ...stamp(),
                      }),
                    )
                    notify.info('Request expired', 'No consent was recorded.')
                  },
                },
              ]
            : []),
        ]
        return actions.length > 0 ? (
          <RowActionsMenu label={`${contactName(r.contactId)} request`} actions={actions} />
        ) : null
      },
    },
  ]

  const historyColumns: Column<ConsentEvent>[] = [
    { id: 'at', header: 'When', sortable: true, cell: (e) => formatDateTime(e.at) },
    { id: 'contact', header: 'Contact', sortable: true, cell: (e) => contactName(e.contactId) },
    { id: 'channel', header: 'Channel', cell: (e) => CONSENT_CHANNEL_LABEL[e.channel] },
    {
      id: 'status',
      header: 'Change',
      cell: (e) => (
        <StatusBadge
          tone={e.status === 'GRANTED' ? 'success' : e.status === 'REVOKED' ? 'danger' : 'warning'}
        >
          {e.status === 'GRANTED' ? 'Granted' : e.status === 'REVOKED' ? 'Withdrawn' : 'Expired'}
        </StatusBadge>
      ),
    },
    { id: 'source', header: 'Source', hideBelow: 'md', cell: (e) => SOURCE_LABEL[e.source] },
    {
      id: 'by',
      header: 'Recorded by',
      hideBelow: 'lg',
      cell: (e) => (e.byUserId ? staffName(e.byUserId) : 'The contact or system'),
    },
    {
      id: 'note',
      header: 'Note',
      hideBelow: 'xl',
      className: 'max-w-72 whitespace-normal',
      cell: (e) => e.note,
    },
  ]

  const dncColumns: Column<DncEntry>[] = [
    { id: 'contact', header: 'Contact', cell: (d) => contactName(d.contactId) },
    { id: 'phone', header: 'Number', hideBelow: 'sm', cell: (d) => d.phone },
    { id: 'list', header: 'List', cell: (d) => humanize(d.listType) },
    { id: 'added', header: 'Added', hideBelow: 'md', cell: (d) => formatDate(d.addedAt) },
    {
      id: 'status',
      header: 'Status',
      cell: (d) => (
        <StatusBadge tone={d.status === 'ACTIVE' ? 'danger' : 'neutral'}>
          {d.status === 'ACTIVE' ? 'Active' : 'Released'}
        </StatusBadge>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (d) => {
        if (d.status !== 'ACTIVE' || !canDncUpdate) return null
        const external = d.listType !== 'INTERNAL'
        return (
          <RowActionsMenu
            label={`${contactName(d.contactId)} do-not-call entry`}
            actions={[
              {
                label: external ? 'Cannot release: kept by the list owner' : 'Release from internal list',
                icon: BanIcon,
                disabled: external,
                onSelect: () =>
                  setConfirm({
                    title: 'Release this contact?',
                    description: `${contactName(d.contactId)} will no longer be on the internal do-not-contact list. Calls and texts still need consent.`,
                    label: 'Release',
                    run: () => {
                      dispatch(dncReleased({ crm, id: d.id, ...stamp() }))
                      notify.success('Released', 'Removed from the internal list in this session only.')
                    },
                  }),
              },
            ]}
          />
        )
      },
    },
  ]

  const suppressionColumns: Column<EmailSuppression>[] = [
    { id: 'contact', header: 'Contact', cell: (s) => contactName(s.contactId) },
    {
      id: 'email',
      header: 'Address',
      hideBelow: 'sm',
      cell: (s) => <span className="break-all">{s.email}</span>,
    },
    { id: 'reason', header: 'Reason', cell: (s) => humanize(s.reason) },
    { id: 'added', header: 'Added', hideBelow: 'md', cell: (s) => formatDate(s.addedAt) },
    {
      id: 'status',
      header: 'Status',
      cell: (s) => (
        <StatusBadge tone={s.status === 'ACTIVE' ? 'danger' : 'neutral'}>
          {s.status === 'ACTIVE' ? 'Suppressed' : 'Removed'}
        </StatusBadge>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (s) =>
        s.status === 'ACTIVE' && canDncUpdate ? (
          <RowActionsMenu
            label={`${contactName(s.contactId)} suppression`}
            actions={[
              {
                label:
                  s.reason === 'HARD_BOUNCE'
                    ? 'Cannot remove: the address bounced'
                    : 'Remove from suppression',
                icon: MailXIcon,
                disabled: s.reason === 'HARD_BOUNCE',
                onSelect: () =>
                  setConfirm({
                    title: 'Remove this suppression?',
                    description: `${s.email} can be emailed again only if ${contactName(s.contactId)} also has email consent.`,
                    label: 'Remove',
                    run: () => {
                      dispatch(suppressionRemoved({ crm, id: s.id, ...stamp() }))
                      notify.success('Suppression removed', 'Changed in this session only.')
                    },
                  }),
              },
            ]}
          />
        ) : null,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Consent Management"
        description="Consent for each contact of this CRM, channel by channel, with an append-only history, requests, and the do-not-contact and email suppression lists."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
      />

      <Alert>
        <ShieldQuestionIcon aria-hidden />
        <AlertTitle>No record is not consent</AlertTitle>
        <AlertDescription>
          A contact with no consent on file for a channel is shown as &quot;No record&quot; and cannot be
          texted, emailed or called on it. This page records what staff enter. It does not decide whether
          consent is legally valid.
        </AlertDescription>
      </Alert>

      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Contacts" value={summary.contacts} hint="In this CRM" icon={ShieldCheckIcon} />
        <StatCard
          label="SMS consent granted"
          value={summary.smsGranted}
          hint="Can be texted"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="With a withdrawal"
          value={summary.withdrawn}
          hint="Opted out of a channel"
          icon={UserXIcon}
        />
        <StatCard
          label="Channels with no record"
          value={summary.noRecord}
          hint="Treated as no consent"
          icon={ShieldQuestionIcon}
        />
        <StatCard
          label="Requests open"
          value={summary.pending}
          hint="Channels being asked for"
          icon={HourglassIcon}
        />
      </StatGrid>

      {aboveTabs}

      <Tabs defaultValue="contacts" className="gap-4">
        <TabsList>
          <TabsTrigger value="contacts">Contacts</TabsTrigger>
          <TabsTrigger value="requests">Requests</TabsTrigger>
          <TabsTrigger value="lists">Do-not-contact lists</TabsTrigger>
          <TabsTrigger value="history">Audit history</TabsTrigger>
        </TabsList>

        <TabsContent value="contacts" className="flex flex-col gap-4">
          <FilterBar
            search={contactsTable.search}
            onSearchChange={contactsTable.setSearch}
            searchLabel="Search contacts"
            searchPlaceholder="Search by name, email, phone or role"
            canReset={contactsTable.isFiltered || channelSel !== ALL}
            onReset={() => {
              contactsTable.reset()
              setChannelSel(ALL)
            }}
          >
            <FilterSelect
              label="Channel"
              value={channelSel}
              onValueChange={(v) => {
                setChannelSel(v)
                contactsTable.setPage(1)
              }}
              allLabel="Any channel"
              options={consentChannelOptions}
            />
            <FilterSelect
              label="Consent state"
              value={contactsTable.filters.state}
              onValueChange={(v) => contactsTable.setFilter('state', v)}
              allLabel="Any state"
              options={consentStateOptions}
            />
            <FilterSelect
              label="Do-not-contact"
              value={contactsTable.filters.flag}
              onValueChange={(v) => contactsTable.setFilter('flag', v)}
              allLabel="With or without"
              options={[
                { value: 'DNC', label: 'On a do-not-call list' },
                { value: 'SUPPRESSED', label: 'Email suppressed' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={contactsTable.result.rows}
            columns={contactColumns}
            getRowId={(r) => r.contact.id}
            sort={contactsTable.sort}
            onSort={contactsTable.toggleSort}
            caption={`Consent by contact in the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`}
            empty={
              <EmptyResults
                icon={ShieldCheckIcon}
                title="No contacts match"
                description="Nothing matches the search and filters."
                onReset={
                  contactsTable.isFiltered || channelSel !== ALL
                    ? () => {
                        contactsTable.reset()
                        setChannelSel(ALL)
                      }
                    : undefined
                }
              />
            }
          />
          <TablePagination
            page={contactsTable.result.page}
            pageCount={contactsTable.result.pageCount}
            total={contactsTable.result.total}
            from={contactsTable.result.from}
            to={contactsTable.result.to}
            noun="contacts"
            onPageChange={contactsTable.setPage}
          />
        </TabsContent>

        <TabsContent value="requests" className="flex flex-col gap-4">
          <FilterBar
            search={requestsTable.search}
            onSearchChange={requestsTable.setSearch}
            searchLabel="Search requests"
            searchPlaceholder="Search by contact"
            canReset={requestsTable.isFiltered}
            onReset={requestsTable.reset}
          >
            <FilterSelect
              label="Request status"
              value={requestsTable.filters.status}
              onValueChange={(v) => requestsTable.setFilter('status', v)}
              allLabel="All statuses"
              options={[
                { value: 'SENT', label: 'Requested' },
                { value: 'COMPLETED', label: 'Answered' },
                { value: 'EXPIRED', label: 'Expired' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={requestsTable.result.rows}
            columns={requestColumns}
            getRowId={(r) => r.id}
            sort={requestsTable.sort}
            onSort={requestsTable.toggleSort}
            caption="Permission requests"
            empty={
              <EmptyResults
                icon={SendIcon}
                title="No requests"
                description="No permission request matches. Ask permission from the Contacts tab."
                onReset={requestsTable.isFiltered ? requestsTable.reset : undefined}
              />
            }
          />
          <TablePagination
            page={requestsTable.result.page}
            pageCount={requestsTable.result.pageCount}
            total={requestsTable.result.total}
            from={requestsTable.result.from}
            to={requestsTable.result.to}
            noun="requests"
            onPageChange={requestsTable.setPage}
          />
        </TabsContent>

        <TabsContent value="lists" className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Do-not-call and do-not-contact</CardTitle>
              <CardDescription>
                An active entry stops texts and calls to the number, whatever consent is on file. Federal and
                state lists are kept by their owners and cannot be released here.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <DataTable
                rows={data.dncEntries}
                columns={dncColumns}
                getRowId={(d) => d.id}
                caption="Do-not-call entries"
                empty={
                  <EmptyResults
                    icon={BanIcon}
                    title="No entries"
                    description="Nobody is on a do-not-call list."
                  />
                }
              />
              {canDnc && (
                <div>
                  <Button variant="outline" onClick={() => setAddDnc(true)}>
                    <BanIcon data-icon="inline-start" aria-hidden />
                    Add to internal list
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Email suppression</CardTitle>
              <CardDescription>
                Addresses that must not be emailed: bounces, unsubscribes and complaints. A hard bounce cannot
                be removed by hand.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                rows={data.suppressions}
                columns={suppressionColumns}
                getRowId={(s) => s.id}
                caption="Email suppression list"
                empty={
                  <EmptyResults
                    icon={MailXIcon}
                    title="No suppressed addresses"
                    description="No address is suppressed."
                  />
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="flex flex-col gap-4">
          <FilterBar
            search={historyTable.search}
            onSearchChange={historyTable.setSearch}
            searchLabel="Search consent history"
            searchPlaceholder="Search by contact, note or source"
            canReset={historyTable.isFiltered || range.from !== '' || range.to !== ''}
            onReset={() => {
              historyTable.reset()
              setRange(EMPTY_RANGE)
            }}
          >
            <FilterSelect
              label="History channel"
              value={historyTable.filters.channel}
              onValueChange={(v) => historyTable.setFilter('channel', v)}
              allLabel="All channels"
              options={consentChannelOptions}
            />
            <FilterSelect
              label="History change"
              value={historyTable.filters.status}
              onValueChange={(v) => historyTable.setFilter('status', v)}
              allLabel="All changes"
              options={[
                { value: 'GRANTED', label: 'Granted' },
                { value: 'REVOKED', label: 'Withdrawn' },
                { value: 'EXPIRED', label: 'Expired' },
              ]}
            />
            <DateRangeFilter value={range} onChange={setRange} label="Recorded" />
          </FilterBar>
          <DataTable
            rows={historyTable.result.rows}
            columns={historyColumns}
            getRowId={(e) => e.id}
            sort={historyTable.sort}
            onSort={historyTable.toggleSort}
            caption="Consent audit history"
            empty={
              <EmptyResults
                icon={ShieldCheckIcon}
                title="No history matches"
                description="Nothing matches the search, filters and dates."
              />
            }
          />
          <TablePagination
            page={historyTable.result.page}
            pageCount={historyTable.result.pageCount}
            total={historyTable.result.total}
            from={historyTable.result.from}
            to={historyTable.result.to}
            noun="changes"
            onPageChange={historyTable.setPage}
          />
        </TabsContent>
      </Tabs>

      <DetailsSheet
        open={selectedContact !== undefined}
        onOpenChange={(open) => !open && setPicked(null)}
        title={selectedContact?.fullName ?? ''}
        description={selectedContact?.role ?? ''}
        footer={
          selectedContact &&
          (canRecord || canAsk) && (
            <div className="flex flex-wrap gap-2">
              {canRecord && (
                <>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setRecord({ contactId: selectedContact.id, channel: 'SMS', status: 'GRANTED' })
                    }
                  >
                    Record consent
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setRecord({ contactId: selectedContact.id, channel: 'SMS', status: 'REVOKED' })
                    }
                  >
                    Withdraw consent
                  </Button>
                </>
              )}
              {canAsk && (
                <Button variant="outline" onClick={() => setRequestFor(selectedContact.id)}>
                  Ask permission
                </Button>
              )}
            </div>
          )
        }
      >
        {selectedContact && (
          <>
            <ContactPanel crm={crm} contactId={selectedContact.id} />
            <DetailsSection title="Consent history">
              <ol className="flex flex-col gap-2" aria-label="Consent history of this contact">
                {history.length === 0 && (
                  <li className="text-muted-foreground text-sm">
                    No consent has ever been recorded for this contact.
                  </li>
                )}
                {history.map((e) => (
                  <li key={e.id} className="rounded-lg border p-3 text-sm">
                    <p className="font-medium">
                      {CONSENT_CHANNEL_LABEL[e.channel]}{' '}
                      {e.status === 'GRANTED' ? 'granted' : e.status === 'REVOKED' ? 'withdrawn' : 'expired'}
                    </p>
                    <p className="text-muted-foreground">{e.note}</p>
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(e.at)} · {SOURCE_LABEL[e.source]}
                      {e.validUntil ? ` · valid until ${formatDate(e.validUntil)}` : ''}
                    </p>
                  </li>
                ))}
              </ol>
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <RecordConsentDialog
        crm={crm}
        contactId={record?.contactId ?? null}
        channel={record?.channel ?? 'SMS'}
        status={record?.status ?? 'GRANTED'}
        open={record !== null}
        onOpenChange={(open) => !open && setRecord(null)}
      />
      <AddDncDialog crm={crm} open={addDnc} onOpenChange={setAddDnc} />
      <RequestConsentDialog
        crm={crm}
        contactId={requestFor}
        open={requestFor !== null}
        onOpenChange={(open) => !open && setRequestFor(null)}
      />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm?.title ?? ''}
        description={confirm?.description ?? ''}
        confirmLabel={confirm?.label ?? 'Confirm'}
        onConfirm={() => confirm?.run()}
      />
    </div>
  )
}
