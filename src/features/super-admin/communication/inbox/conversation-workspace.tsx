'use client'

import {
  CircleDotIcon,
  ClockIcon,
  InboxIcon,
  MailIcon,
  MessageSquareTextIcon,
  PlusIcon,
  UserXIcon,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ComposeDialog } from '@/features/super-admin/communication/inbox/compose-dialog'
import {
  UNASSIGNED,
  buildRows,
  previewOf,
  searchTextOf,
  type ConversationRow,
} from '@/features/super-admin/communication/inbox/inbox-model'
import { ThreadPanel } from '@/features/super-admin/communication/inbox/thread-panel'
import { ContactPanel } from '@/features/super-admin/communication/shared/contact-panel'
import { communicationCrumbs } from '@/features/super-admin/communication/shared/crumbs'
import { formatAgo, initials } from '@/features/super-admin/communication/shared/format'
import {
  CHANNEL_ICON,
  channelOptions,
  ConversationStatusBadge,
  conversationStatusOptions,
} from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import type { ConversationChannel, MessageChannel } from '@/mocks/communication/types'
import { conversationReadChanged } from '@/redux/communication/communication-slice'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 6

type Filters = { status: string; assignee: string; read: string; channel: string; inbox: string }
const INITIAL_FILTERS: Filters = { status: ALL, assignee: ALL, read: ALL, channel: ALL, inbox: ALL }

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Contact name A to Z' },
] as const

const filterPredicates = {
  status: (row: ConversationRow, value: string) => row.conversation.status === value,
  assignee: (row: ConversationRow, value: string) =>
    value === UNASSIGNED
      ? row.conversation.assigneeUserId === null
      : row.conversation.assigneeUserId === value,
  read: (row: ConversationRow, value: string) =>
    value === 'UNREAD' ? row.conversation.unread : !row.conversation.unread,
  channel: (row: ConversationRow, value: string) => row.conversation.channel === value,
  inbox: (row: ConversationRow, value: string) => row.conversation.inboxId === value,
}

export interface WorkspaceProps {
  crm: CrmModule
  title: string
  description: string
  /** The page name in the breadcrumb. */
  crumb: string
  /** Which channels this page lists. */
  channels: readonly ConversationChannel[]
  /** Only the conversations that sit in a shared team inbox. */
  teamOnly?: boolean
  /** Channels a new message can use; the button is hidden when empty. */
  composeChannels: readonly MessageChannel[]
  composeLabel: string
  noun: string
}

/**
 * The two-pane inbox shared by the SMS Inbox, Email Inbox and Team Inbox: a filtered list of conversations of one
 * CRM, and the open conversation beside it. Only this CRM's contacts and conversations are ever listed.
 */
export function ConversationWorkspace({
  crm,
  title,
  description,
  crumb,
  channels,
  teamOnly = false,
  composeChannels,
  composeLabel,
  noun,
}: WorkspaceProps) {
  const { data, dispatch } = useCommunication(crm)
  const paramId = useSearchParams().get('conversation')
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [composeOpen, setComposeOpen] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)
  const [sortKey, setSortKey] = useState<(typeof SORTS)[number]['value']>('newest')

  const allRows = useMemo(() => buildRows(data, channels, teamOnly), [data, channels, teamOnly])
  const sorted = useMemo(() => {
    const copy = [...allRows]
    if (sortKey === 'newest') copy.sort((a, b) => b.lastAt - a.lastAt)
    else if (sortKey === 'oldest') copy.sort((a, b) => a.lastAt - b.lastAt)
    else copy.sort((a, b) => a.contact.fullName.localeCompare(b.contact.fullName))
    return copy
  }, [allRows, sortKey])
  const table = useTableState({
    rows: sorted,
    searchText: searchTextOf,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues: {},
    pageSize: PAGE_SIZE,
  })

  const selectedId = picked === undefined ? paramId : picked
  const selected = allRows.find((r) => r.conversation.id === selectedId) ?? null

  const stats = useMemo(() => {
    const live = allRows.filter((r) => r.conversation.status !== 'ARCHIVED')
    return {
      open: live.filter((r) => r.conversation.status === 'OPEN').length,
      unread: live.filter((r) => r.conversation.unread).length,
      unassigned: live.filter(
        (r) => r.conversation.assigneeUserId === null && r.conversation.status !== 'RESOLVED',
      ).length,
      waiting: live.filter((r) => r.conversation.status === 'PENDING').length,
    }
  }, [allRows])

  const assigneeFilterOptions = useMemo(() => {
    const ids = [
      ...new Set(allRows.map((r) => r.conversation.assigneeUserId).filter((id): id is string => id !== null)),
    ]
    return [
      { value: UNASSIGNED, label: 'Unassigned' },
      ...ids.map((id) => ({ value: id, label: staffName(id) })),
    ]
  }, [allRows])

  const open = (row: ConversationRow) => {
    setPicked(row.conversation.id)
    if (row.conversation.unread)
      dispatch(conversationReadChanged({ crm, id: row.conversation.id, unread: false }))
  }

  const { rows, from, to, total, page, pageCount } = table.result
  const MainIcon = channels.length === 1 ? CHANNEL_ICON[channels[0]] : InboxIcon

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title={title}
        description={description}
        crumbs={communicationCrumbs(crm, crumb)}
        badge={<CrmBadge crm={crm} />}
        actions={
          composeChannels.length > 0 && (
            <Button onClick={() => setComposeOpen(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              {composeLabel}
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Open" value={stats.open} hint="Waiting for a reply from us" icon={MainIcon} />
        <StatCard label="Unread" value={stats.unread} hint="Not opened yet" icon={CircleDotIcon} />
        <StatCard label="Unassigned" value={stats.unassigned} hint="Nobody owns them yet" icon={UserXIcon} />
        <StatCard label="Waiting for contact" value={stats.waiting} hint="We replied last" icon={ClockIcon} />
      </StatGrid>

      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel={`Search ${noun}`}
        searchPlaceholder="Search by contact, subject or message"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={conversationStatusOptions}
        />
        <FilterSelect
          label="Assignee"
          value={table.filters.assignee}
          onValueChange={(v) => table.setFilter('assignee', v)}
          allLabel="Anyone"
          options={assigneeFilterOptions}
        />
        <FilterSelect
          label="Read state"
          value={table.filters.read}
          onValueChange={(v) => table.setFilter('read', v)}
          allLabel="Read and unread"
          options={[
            { value: 'UNREAD', label: 'Unread' },
            { value: 'READ', label: 'Read' },
          ]}
        />
        {channels.length > 1 && (
          <FilterSelect
            label="Channel"
            value={table.filters.channel}
            onValueChange={(v) => table.setFilter('channel', v)}
            allLabel="All channels"
            options={channelOptions.filter((o) => channels.includes(o.value))}
          />
        )}
        {teamOnly && (
          <FilterSelect
            label="Team inbox"
            value={table.filters.inbox}
            onValueChange={(v) => table.setFilter('inbox', v)}
            allLabel="All team inboxes"
            options={data.inboxes.map((i) => ({ value: i.id, label: i.name }))}
          />
        )}
        <FilterSelect
          label="Sort by"
          value={sortKey}
          onValueChange={(v) => setSortKey(v as typeof sortKey)}
          options={SORTS}
        />
      </FilterBar>

      <Card className="grid min-h-[34rem] grid-cols-[minmax(0,1fr)] gap-0 overflow-hidden py-0 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0',
            selected ? 'hidden lg:flex' : 'flex',
          )}
        >
          {rows.length === 0 ? (
            <div className="p-4">
              <EmptyResults
                icon={MessageSquareTextIcon}
                title={`No ${noun} match`}
                description="Nothing matches the search and filters."
                onReset={table.isFiltered ? table.reset : undefined}
              />
            </div>
          ) : (
            <ul className="flex flex-1 flex-col divide-y" aria-label={`List of ${noun}`}>
              {rows.map((row) => {
                const ChannelIcon = CHANNEL_ICON[row.conversation.channel]
                const isSelected = row.conversation.id === selectedId
                return (
                  <li key={row.conversation.id}>
                    <button
                      type="button"
                      onClick={() => open(row)}
                      aria-current={isSelected ? 'true' : undefined}
                      data-unread={row.conversation.unread || undefined}
                      className={cn(
                        'hover:bg-muted/60 focus-visible:ring-ring flex w-full items-start gap-3 p-3 text-left outline-none focus-visible:ring-2',
                        isSelected && 'bg-muted',
                      )}
                    >
                      <span
                        aria-hidden
                        className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-full text-xs font-medium"
                      >
                        {initials(row.contact.fullName)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-center justify-between gap-2">
                          <span
                            className={cn('truncate text-sm', row.conversation.unread && 'font-semibold')}
                          >
                            {row.contact.fullName}
                          </span>
                          <span className="text-muted-foreground shrink-0 text-xs">
                            {row.last ? formatAgo(row.last.at) : ''}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'text-muted-foreground truncate text-xs',
                            row.conversation.unread && 'text-foreground',
                          )}
                        >
                          {previewOf(row)}
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                          <ChannelIcon
                            aria-label={row.conversation.channel}
                            className="text-muted-foreground size-3.5"
                          />
                          <ConversationStatusBadge status={row.conversation.status} />
                          <span className="text-muted-foreground text-xs">
                            {staffName(row.conversation.assigneeUserId)}
                          </span>
                          {row.conversation.unread && (
                            <span className="bg-primary size-2 rounded-full" role="img" aria-label="Unread" />
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="border-t p-3">
            <TablePagination
              page={page}
              pageCount={pageCount}
              total={total}
              from={from}
              to={to}
              noun={noun}
              onPageChange={table.setPage}
            />
          </div>
        </div>

        <div className={cn('min-h-0 min-w-0 flex-col', selected ? 'flex' : 'hidden lg:flex')}>
          {selected ? (
            <ThreadPanel
              key={selected.conversation.id}
              crm={crm}
              row={selected}
              onBack={() => setPicked(null)}
              onOpenContact={() => setContactOpen(true)}
            />
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="flex max-w-xs flex-col items-center gap-2">
                {channels.includes('EMAIL') && channels.length === 1 ? (
                  <MailIcon aria-hidden className="text-muted-foreground size-8" />
                ) : (
                  <MessageSquareTextIcon aria-hidden className="text-muted-foreground size-8" />
                )}
                <p className="font-medium">Choose a conversation</p>
                <p className="text-muted-foreground text-sm">
                  Pick one from the list to read it, reply, assign it or add a note.
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>

      {composeChannels.length > 0 && (
        <ComposeDialog
          crm={crm}
          channels={composeChannels}
          open={composeOpen}
          onOpenChange={setComposeOpen}
          onStarted={(id) => setPicked(id)}
        />
      )}

      <DetailsSheet
        open={contactOpen && selected !== null}
        onOpenChange={setContactOpen}
        title={selected?.contact.fullName ?? ''}
        description={selected ? selected.contact.role : ''}
      >
        {selected && <ContactPanel crm={crm} contactId={selected.contact.id} />}
      </DetailsSheet>
    </div>
  )
}
