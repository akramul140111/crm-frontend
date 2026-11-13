'use client'

import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import {
  UNASSIGNED,
  buildRows,
  searchTextOf,
  type ConversationRow,
} from '@/features/super-admin/communication/inbox/inbox-model'
import { useCommunicationScope } from '@/features/super-admin/communication/shared/scope'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import type { ConversationChannel } from '@/mocks/communication/types'
import { conversationReadChanged } from '@/redux/communication/communication-slice'

export const PAGE_SIZE = 6

export const INITIAL_FILTERS = { status: ALL, assignee: ALL, read: ALL, channel: ALL, inbox: ALL }

export const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Contact name A to Z' },
] as const
export type SortKey = (typeof SORTS)[number]['value']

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

/**
 * The state of an inbox of one CRM whatever it looks like: the conversations of the channels it lists, searched, filtered,
 * sorted and paged, the headline counts, who the conversations can be filtered by, and which one is open. Opening a
 * conversation marks it read.
 */
export function useInbox({
  crm,
  channels,
  teamOnly,
  pageSize = PAGE_SIZE,
  rowFilter,
}: {
  crm: CrmModule
  channels: readonly ConversationChannel[]
  teamOnly: boolean
  /** How many conversations a page of the list holds. */
  pageSize?: number
  /** Keeps only some conversations in the list, such as the ones of a folder. The headline counts still see all. */
  rowFilter?: (row: ConversationRow) => boolean
}) {
  const { data, dispatch } = useCommunication(crm)
  const { canWork } = useCommunicationScope()
  const paramId = useSearchParams().get('conversation')
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [sortKey, setSortKey] = useState<SortKey>('newest')

  const allRows = useMemo(() => buildRows(data, channels, teamOnly), [data, channels, teamOnly])
  const sorted = useMemo(() => {
    const copy = rowFilter ? allRows.filter(rowFilter) : [...allRows]
    if (sortKey === 'newest') copy.sort((a, b) => b.lastAt - a.lastAt)
    else if (sortKey === 'oldest') copy.sort((a, b) => a.lastAt - b.lastAt)
    else copy.sort((a, b) => a.contact.fullName.localeCompare(b.contact.fullName))
    return copy
  }, [allRows, sortKey, rowFilter])
  const table = useTableState({
    rows: sorted,
    searchText: searchTextOf,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues: {},
    pageSize,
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

  return {
    data,
    canWork,
    allRows,
    table,
    sortKey,
    setSortKey,
    stats,
    assigneeFilterOptions,
    selectedId,
    selected,
    setPicked,
    open,
  }
}
