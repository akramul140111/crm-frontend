'use client'

import { HashIcon, MessageSquareTextIcon, UsersIcon } from 'lucide-react'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { communicationsCrumbs } from '@/features/team-admin/communications/communication-scope'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { leadSources } from '@/mocks/modules/lead-management'
import { marketingCampaigns, smsKeywords, type SmsKeyword } from '@/mocks/modules/marketing'

/** The keywords of one organization, with the campaign each belongs to and where its leads are counted. */
export function keywordRows(tenantId: string) {
  return smsKeywords
    .filter((k) => k.tenantId === tenantId)
    .map((k) => ({
      keyword: k,
      campaign: marketingCampaigns.find((c) => c.id === k.campaignId)?.name ?? null,
      source: leadSources.find((s) => s.id === k.leadSourceId)?.name ?? k.leadSourceId,
    }))
}
export type KeywordRow = ReturnType<typeof keywordRows>[number]

/**
 * Keyword lead capture ("Text HOME to 55501"): the keywords of the organization, the short code, the auto-reply a contact
 * gets, the campaign it belongs to and how many leads it has brought in. Read only: keywords are set up with the SMS provider.
 */
export function KeywordsView({ people }: { people: TenantPeople }) {
  const rows = useMemo(() => keywordRows(people.tenantId), [people.tenantId])
  const table = useTableState({
    rows,
    searchText: (r) => `${r.keyword.keyword} ${r.keyword.shortCode} ${r.campaign ?? ''} ${r.source}`,
    filterPredicates: { status: (r: KeywordRow, v: string) => r.keyword.status === v },
    initialFilters: { status: ALL },
    sortValues: {
      keyword: (r: KeywordRow) => r.keyword.keyword,
      leads: (r: KeywordRow) => r.keyword.leadsCapturedCount,
    },
    initialSort: { columnId: 'leads', direction: 'desc' },
    pageSize: 8,
  })
  const columns: Column<KeywordRow>[] = [
    {
      id: 'keyword',
      header: 'Keyword',
      sortable: true,
      cell: (r) => (
        <span className="flex flex-col">
          <span className="font-medium">{r.keyword.keyword}</span>
          <span className="text-muted-foreground text-xs">Text to {r.keyword.shortCode}</span>
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => (
        <StatusBadge tone={r.keyword.status === 'ACTIVE' ? 'success' : 'neutral'}>
          {r.keyword.status === 'ACTIVE' ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    { id: 'campaign', header: 'Campaign', hideBelow: 'md', cell: (r) => r.campaign ?? 'None' },
    { id: 'source', header: 'Lead source', hideBelow: 'lg', cell: (r) => r.source },
    {
      id: 'reply',
      header: 'Auto-reply',
      hideBelow: 'xl',
      cell: (r) => (
        <span className="text-muted-foreground line-clamp-2 max-w-sm text-sm">
          {r.keyword.autoReplyTemplate}
        </span>
      ),
    },
    {
      id: 'leads',
      header: 'Leads captured',
      sortable: true,
      className: 'tabular-nums',
      cell: (r) => r.keyword.leadsCapturedCount,
    },
  ]
  const active = rows.filter((r) => r.keyword.status === 'ACTIVE').length
  const captured = rows.reduce((sum, r) => sum + r.keyword.leadsCapturedCount, 0)
  const { result } = table

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="SMS keywords"
        description="Keywords people text to a short code to opt in and ask for something, such as 'Text HOME to 55501'. Each one replies automatically and counts the leads it brings in."
        crumbs={communicationsCrumbs(people.crm, 'SMS keywords').map((c) =>
          c.label === 'Communications' ? { label: 'Outreach & Compliance' } : c,
        )}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />
      <StatGrid>
        <StatCard label="Keywords" value={rows.length} hint="Set up for your organization" icon={HashIcon} />
        <StatCard label="Active" value={active} hint="Taking new texts" icon={MessageSquareTextIcon} />
        <StatCard label="Leads captured" value={captured} hint="Across all keywords" icon={UsersIcon} />
      </StatGrid>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search keywords"
        searchPlaceholder="Search by keyword, short code or campaign"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'INACTIVE', label: 'Inactive' },
          ]}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(r) => r.keyword.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="SMS keywords"
        empty={
          <EmptyResults
            icon={HashIcon}
            title={rows.length === 0 ? 'No keywords yet' : 'No keywords match'}
            description={
              rows.length === 0
                ? 'Keywords are set up with the SMS provider and appear here.'
                : 'Nothing matches the search and filters.'
            }
            onReset={table.isFiltered ? table.reset : undefined}
          />
        }
      />
    </div>
  )
}

export type { SmsKeyword }
