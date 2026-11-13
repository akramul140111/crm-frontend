'use client'

import { PhoneIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { useCommunicationCrumbs } from '@/features/super-admin/communication/shared/scope'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import {
  CALL_STATUS_LABEL,
  CALL_STATUS_TONE,
  dialRows,
  milestoneOf,
  statusOf,
  type DialRow,
} from '@/features/team-admin/communications/calls/dialer-model'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

const PAGE_SIZE = 10

/** The address of the dial session of a contact: the Calls page with `?session=<id>`. */
export const sessionHref = (crm: CrmModule, contactId: string) =>
  `${crmPath(crm, '/team-admin/calls')}?session=${contactId}`

/**
 * The first tab of the Calls page: the contacts of the CRM as a list to call, each with a link that starts a dialing
 * session, who owns the contact, how the last call went and where the contact stands. Nothing is dialed from the list.
 */
export function DialerList({ crm }: { crm: CrmModule }) {
  const { data } = useCommunication(crm)
  const crumbs = useCommunicationCrumbs(crm, 'Calls')
  const rows = useMemo(() => dialRows(data.contacts, data.calls), [data.contacts, data.calls])
  const table = useTableState({
    rows,
    searchText: (r) =>
      `${r.contact.fullName} ${r.contact.email} ${r.contact.phone} ${staffName(r.contact.ownerUserId)} ${milestoneOf(r.contact)}`,
    filterPredicates: { status: (r: DialRow, v: string) => statusOf(r) === v },
    initialFilters: { status: ALL },
    sortValues: { name: (r: DialRow) => r.contact.fullName },
    initialSort: null,
    pageSize: PAGE_SIZE,
  })
  const { result } = table

  const columns: Column<DialRow>[] = [
    {
      id: 'session',
      header: 'Dial list',
      cell: (r) => (
        <Link
          href={sessionHref(crm, r.contact.id)}
          className="text-primary font-medium whitespace-nowrap underline-offset-4 hover:underline"
        >
          Start Dialing Session →
        </Link>
      ),
    },
    {
      id: 'name',
      header: 'Name',
      sortable: true,
      cell: (r) => <span className="font-medium">{r.contact.fullName}</span>,
    },
    {
      id: 'email',
      header: 'Email',
      hideBelow: 'xl',
      cell: (r) => <span className="break-all">{r.contact.email}</span>,
    },
    {
      id: 'phone',
      header: 'Phone',
      className: 'whitespace-nowrap tabular-nums',
      cell: (r) => r.contact.phone,
    },
    { id: 'owner', header: 'Assign to', hideBelow: 'lg', cell: (r) => staffName(r.contact.ownerUserId) },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => (
        <StatusBadge tone={CALL_STATUS_TONE[statusOf(r)]}>{CALL_STATUS_LABEL[statusOf(r)]}</StatusBadge>
      ),
    },
    { id: 'milestone', header: 'Milestone', hideBelow: 'lg', cell: (r) => milestoneOf(r.contact) },
    {
      id: 'action',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-14 text-center',
      cell: (r) => (
        <Link
          href={sessionHref(crm, r.contact.id)}
          aria-label={`Open a dialing session with ${r.contact.fullName}`}
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
        >
          <PhoneIcon aria-hidden />
        </Link>
      ),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Calls"
        description="Pick a contact to open a dialing session. Calls are simulated: no call is placed, no microphone is used and nothing is recorded."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
      />
      <Card className="overflow-hidden py-0">
        <CardContent className="flex flex-col gap-4 p-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search contacts"
            searchPlaceholder="Search contacts..."
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={Object.keys(CALL_STATUS_LABEL).map((s) => ({ value: s, label: CALL_STATUS_LABEL[s] }))}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(r) => r.contact.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Contacts to call"
            empty={
              <EmptyResults
                icon={PhoneIcon}
                title={rows.length === 0 ? 'No contacts yet' : 'No contacts match'}
                description={
                  rows.length === 0
                    ? 'Contacts of this CRM will be listed here.'
                    : 'Nothing matches the search and filters.'
                }
                onReset={table.isFiltered ? table.reset : undefined}
              />
            }
          />
          <TablePagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            from={result.from}
            to={result.to}
            noun="contacts"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>
    </div>
  )
}
