'use client'

import { MailIcon, SearchIcon, SlidersHorizontalIcon, StarIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterSelect } from '@/components/admin/filter-bar'
import { TablePagination } from '@/components/admin/table-pagination'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { previewOf, type ConversationRow } from '@/features/super-admin/communication/inbox/inbox-model'
import { SORTS, type SortKey, type useInbox } from '@/features/super-admin/communication/inbox/use-inbox'
import { initials } from '@/features/super-admin/communication/shared/format'
import { conversationStatusOptions } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import {
  groupByDay,
  listTime,
  type FolderDef,
} from '@/features/team-admin/communications/email/email-folders'
import { communicationNow } from '@/redux/communication/clock'
import { cn } from '@/lib/utils'

type Inbox = ReturnType<typeof useInbox>

/**
 * The middle column of the email page: a search box with a Filter button, then the emails of the folder under a heading for
 * each day, each with the sender, the time, the first words and a star.
 */
export function EmailList({
  inbox,
  folder,
  onToggleStar,
}: {
  inbox: Inbox
  folder: FolderDef
  onToggleStar: (row: ConversationRow) => void
}) {
  const { table, assigneeFilterOptions, sortKey, setSortKey, selectedId, open } = inbox
  const [showFilters, setShowFilters] = useState(false)
  const { rows, from, to, total, page, pageCount } = table.result
  const now = communicationNow()
  const groups = useMemo(() => groupByDay(rows, now), [rows, now])
  const { filters } = table

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-slot="email-list">
      <div className="flex items-center gap-2 border-b p-3">
        <InputGroup className="h-9 flex-1 rounded-lg">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={table.search}
            onChange={(e) => table.setSearch(e.target.value)}
            aria-label="Search emails"
            placeholder="Search"
          />
        </InputGroup>
        <Button
          variant={showFilters ? 'secondary' : 'outline'}
          className="h-9"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontalIcon data-icon="inline-start" aria-hidden />
          Filter
        </Button>
      </div>

      {showFilters && (
        <div className="bg-muted/40 grid gap-2 border-b p-3" role="group" aria-label="Filters">
          <FilterSelect
            label="Status"
            value={filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={conversationStatusOptions}
          />
          <FilterSelect
            label="Assignee"
            value={filters.assignee}
            onValueChange={(v) => table.setFilter('assignee', v)}
            allLabel="Anyone"
            options={assigneeFilterOptions}
          />
          <FilterSelect
            label="Read state"
            value={filters.read}
            onValueChange={(v) => table.setFilter('read', v)}
            allLabel="Read and unread"
            options={[
              { value: 'UNREAD', label: 'Unread' },
              { value: 'READ', label: 'Read' },
            ]}
          />
          <FilterSelect
            label="Sort by"
            value={sortKey}
            onValueChange={(v) => setSortKey(v as SortKey)}
            options={SORTS}
          />
          {table.isFiltered && (
            <Button variant="ghost" size="sm" className="self-start" onClick={table.reset}>
              Reset filters
            </Button>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyResults
            icon={MailIcon}
            title={
              table.isFiltered
                ? 'No emails match'
                : folder.label === 'Inbox'
                  ? 'Nothing here'
                  : 'Empty folder'
            }
            description={table.isFiltered ? 'Nothing matches the search and filters.' : folder.empty}
            onReset={table.isFiltered ? table.reset : undefined}
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h3 className="text-muted-foreground bg-muted/40 border-b px-4 py-1.5 text-xs font-medium">
                {group.label}
              </h3>
              <ul className="divide-y" aria-label={`Emails ${group.label}`}>
                {group.rows.map((row) => (
                  <Item
                    key={row.conversation.id}
                    row={row}
                    selected={row.conversation.id === selectedId}
                    now={now}
                    onOpen={() => open(row)}
                    onToggleStar={() => onToggleStar(row)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <div className="border-t p-3">
        <TablePagination
          page={page}
          pageCount={pageCount}
          total={total}
          from={from}
          to={to}
          noun="emails"
          onPageChange={table.setPage}
        />
      </div>
    </div>
  )
}

function Item({
  row,
  selected,
  now,
  onOpen,
  onToggleStar,
}: {
  row: ConversationRow
  selected: boolean
  now: number
  onOpen: () => void
  onToggleStar: () => void
}) {
  const { conversation, contact, last } = row
  const starred = conversation.starred === true
  return (
    <li
      className={cn(
        'relative flex items-start gap-3 border-l-4 p-3 pr-2',
        selected ? 'bg-primary/10 border-l-primary' : 'hover:bg-muted/50 border-l-transparent',
      )}
      data-unread={conversation.unread || undefined}
    >
      <Avatar size="lg">
        <AvatarFallback className="bg-muted text-muted-foreground text-xs font-semibold">
          {initials(contact.fullName)}
        </AvatarFallback>
      </Avatar>
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? 'true' : undefined}
        className="focus-visible:ring-ring flex min-w-0 flex-1 flex-col gap-0.5 rounded-md text-left outline-none focus-visible:ring-2"
      >
        <span className="flex items-center justify-between gap-2">
          <span className={cn('truncate text-sm', conversation.unread ? 'font-semibold' : 'font-medium')}>
            {contact.fullName}
          </span>
          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
            {last ? listTime(row.lastAt, now) : ''}
          </span>
        </span>
        {conversation.subject && (
          <span
            className={cn(
              'truncate text-xs',
              conversation.unread ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {conversation.subject}
          </span>
        )}
        <span className="text-muted-foreground line-clamp-2 text-xs">{previewOf(row)}</span>
        <span className="text-muted-foreground flex items-center gap-2 pt-0.5 text-xs">
          {conversation.unread && (
            <span role="img" aria-label="Unread" className="bg-primary size-2 rounded-full" />
          )}
          <span className="truncate">{staffName(conversation.assigneeUserId)}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onToggleStar}
        aria-label={starred ? `Remove the star from ${contact.fullName}` : `Star ${contact.fullName}`}
        aria-pressed={starred}
        className="focus-visible:ring-ring text-muted-foreground hover:text-foreground shrink-0 self-end rounded-md p-1 outline-none focus-visible:ring-2"
      >
        <StarIcon aria-hidden className={cn('size-4', starred && 'fill-warning text-warning')} />
      </button>
    </li>
  )
}
