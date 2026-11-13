'use client'

import {
  BanIcon,
  EyeIcon,
  FileCheck2Icon,
  PencilIcon,
  PlusIcon,
  ScanSearchIcon,
  ShieldCheckIcon,
  UserCheckIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { communicationsCrumbs } from '@/features/team-admin/communications/communication-scope'
import { FieldGrid, MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import {
  ownsVersion,
  usageOf,
  vaultChannelLabel,
  type Disclosure,
} from '@/features/team-admin/outreach/disclosure-model'
import { DisclosureFormDialog } from '@/features/team-admin/outreach/disclosure-form-dialog'
import { useDisclosures } from '@/features/team-admin/outreach/use-disclosures'
import {
  ConsentRecordDialog,
  DisclosureDialog,
  ReleaseRequestDialog,
  ScrubJobDialog,
} from '@/features/team-admin/outreach/vault-dialogs'
import {
  disclosureRows,
  releaseRows,
  scrubRows,
  vaultRows,
  type ReleaseRow,
  type VaultRow,
} from '@/features/team-admin/outreach/vault-model'
import { Status } from '@/features/team-admin/outreach/vault-status'
import type { DncScrubJob } from '@/mocks/modules/compliance'

/**
 * The compliance records behind consent and do-not-call: the Consent Vault (append-only), the disclosure versions, the
 * requests to release a contact from a do-not-call list, and the bulk scrub jobs. Every row has **View details**. The vault,
 * the releases and the scrubs are read only (the vault is written by the system when a contact answers, and a federal or
 * state release is decided by the platform); the organization's own disclosure versions can be added and edited by a person
 * with `consent_disclosure:create` and `consent_disclosure:update`.
 */
export function VaultView() {
  const scope = useTenantLeads()
  return scope ? <VaultContent scope={scope} /> : null
}

function VaultContent({ scope }: { scope: TenantLeads }) {
  const contactIds = useMemo(() => new Set(scope.allLeads.map((l) => l.contactId)), [scope.allLeads])
  const people = scope.people
  const disclosures = useDisclosures(scope)
  const [record, setRecord] = useState<VaultRow | null>(null)
  const [release, setRelease] = useState<ReleaseRow | null>(null)
  const [scrub, setScrub] = useState<DncScrubJob | null>(null)
  const [viewing, setViewing] = useState<Disclosure | null>(null)
  const [form, setForm] = useState<{ version: Disclosure | null } | null>(null)

  const vault = useMemo(
    () => vaultRows(people.tenantId, contactIds, disclosures.all),
    [people, contactIds, disclosures.all],
  )
  const releases = useMemo(() => releaseRows(people.tenantId, contactIds), [people, contactIds])
  const scrubs = useMemo(() => scrubRows(people.tenantId), [people.tenantId])
  const versions = useMemo(() => disclosureRows(people.tenantId, disclosures.all), [people, disclosures.all])

  const table = useTableState({
    rows: vault,
    searchText: (r) =>
      `${r.contactName} ${vaultChannelLabel(r.record.channel)} ${r.record.source} ${r.version} ${r.record.sourceReference ?? ''}`,
    filterPredicates: {
      status: (r: VaultRow, v: string) => r.record.status === v,
      channel: (r: VaultRow, v: string) => r.record.channel === v,
      source: (r: VaultRow, v: string) => r.record.source === v,
    },
    initialFilters: { status: ALL, channel: ALL, source: ALL },
    sortValues: {
      contact: (r: VaultRow) => r.contactName,
      captured: (r: VaultRow) => Date.parse(r.record.capturedAt),
    },
    initialSort: null,
    pageSize: 8,
  })

  const columns: Column<VaultRow>[] = [
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      cell: (r) => (
        <span className="flex flex-col">
          <button
            type="button"
            className="text-primary text-left font-medium underline-offset-4 hover:underline"
            onClick={() => setRecord(r)}
          >
            {r.contactName}
          </button>
          <span className="text-muted-foreground text-xs">{r.record.leadId}</span>
        </span>
      ),
    },
    { id: 'channel', header: 'Channel', cell: (r) => vaultChannelLabel(r.record.channel) },
    { id: 'status', header: 'Status', cell: (r) => <Status value={r.record.status} /> },
    { id: 'source', header: 'Source', hideBelow: 'lg', cell: (r) => humanize(r.record.source) },
    {
      id: 'captured',
      header: 'Captured',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (r) => formatDateTime(r.record.capturedAt),
    },
    {
      id: 'until',
      header: 'Valid until',
      hideBelow: 'xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (r) => (r.record.validUntil ? formatDate(r.record.validUntil) : 'No end date'),
    },
    { id: 'version', header: 'Disclosure', hideBelow: 'xl', cell: (r) => r.version },
    {
      id: 'proof',
      header: 'Proof',
      hideBelow: '2xl',
      cell: (r) => (
        <span className="text-muted-foreground flex flex-col text-xs">
          <span>{r.record.ipAddress ?? 'No address'}</span>
          <span className="font-mono">{r.record.recordHash.slice(0, 12)}</span>
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={`${r.contactName} ${vaultChannelLabel(r.record.channel)} consent`}
          actions={[{ label: 'View details', icon: EyeIcon, onSelect: () => setRecord(r) }]}
        />
      ),
    },
  ]
  const { result } = table
  const count = (status: string) => vault.filter((r) => r.record.status === status).length
  const sources = [...new Set(vault.map((r) => r.record.source))]
  const channels = [...new Set(vault.map((r) => r.record.channel))]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Consent vault & compliance records"
        description="The permanent record of consent for your contacts in this CRM, the disclosure texts they agreed to, and the do-not-call release requests and bulk scrubs of your organization."
        crumbs={communicationsCrumbs(people.crm, 'Consent vault').map((c) =>
          c.label === 'Communications' ? { label: 'Outreach & Compliance' } : c,
        )}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />
      <Alert>
        <ShieldCheckIcon aria-hidden />
        <AlertTitle>The vault is never edited</AlertTitle>
        <AlertDescription>
          A withdrawal or an expiry is a new row that replaces the old one. Nothing here is legal advice: it
          shows what was recorded.
        </AlertDescription>
      </Alert>
      <StatGrid>
        <StatCard
          label="Consent events"
          value={vault.length}
          hint="Every row of the vault"
          icon={FileCheck2Icon}
        />
        <StatCard label="Granted" value={count('GRANTED')} hint="Permission given" icon={UserCheckIcon} />
        <StatCard
          label="Withdrawn or expired"
          value={count('REVOKED') + count('EXPIRED')}
          hint="No longer valid"
          icon={BanIcon}
          valueClassName={count('REVOKED') + count('EXPIRED') > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Release requests waiting"
          value={releases.filter((r) => r.request.status === 'PENDING').length}
          hint="Decided by the platform"
          icon={ScanSearchIcon}
        />
      </StatGrid>

      <Tabs defaultValue="vault" className="gap-6">
        <TabsList aria-label="Compliance records">
          <TabsTrigger value="vault">Consent vault</TabsTrigger>
          <TabsTrigger value="versions">Disclosure versions</TabsTrigger>
          <TabsTrigger value="releases">Release requests</TabsTrigger>
          <TabsTrigger value="scrubs">Bulk scrubs</TabsTrigger>
        </TabsList>

        <TabsContent value="vault" className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search the consent vault"
            searchPlaceholder="Search by contact, channel, source or disclosure"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={['GRANTED', 'REVOKED', 'EXPIRED'].map((s) => ({ value: s, label: humanize(s) }))}
            />
            <FilterSelect
              label="Channel"
              value={table.filters.channel}
              onValueChange={(v) => table.setFilter('channel', v)}
              allLabel="All channels"
              options={channels.map((c) => ({ value: c, label: vaultChannelLabel(c) }))}
            />
            <FilterSelect
              label="Source"
              value={table.filters.source}
              onValueChange={(v) => table.setFilter('source', v)}
              allLabel="Any source"
              options={sources.map((s) => ({ value: s, label: humanize(s) }))}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(r) => r.record.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Consent vault"
            empty={
              <EmptyResults
                icon={FileCheck2Icon}
                title={vault.length === 0 ? 'No consent events' : 'No events match'}
                description={
                  vault.length === 0
                    ? 'Consent given by your contacts appears here.'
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
            noun="events"
            onPageChange={table.setPage}
          />
        </TabsContent>

        <TabsContent value="versions" className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-muted-foreground max-w-prose text-sm">
              Every consent event records the version of the disclosure the contact agreed to, and how long
              that consent holds. Platform versions are shared and cannot be changed here; add a version of
              your own to use different text.
            </p>
            {disclosures.mayCreate && (
              <Button className="shrink-0" onClick={() => setForm({ version: null })}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                Add version
              </Button>
            )}
          </div>
          <ul className="grid gap-4 md:grid-cols-2" aria-label="Disclosure versions">
            {versions.map((v) => {
              const owned = ownsVersion(v, people.tenantId)
              return (
                <li key={v.id} className="bg-card flex flex-col gap-3 rounded-xl border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">{v.version}</h3>
                    <Status value={v.status} />
                  </div>
                  <p className="text-muted-foreground line-clamp-3 text-sm">{v.summary}</p>
                  <FieldGrid
                    className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
                    items={[
                      { label: 'Channels', value: v.channels.map(vaultChannelLabel).join(', ') },
                      { label: 'Holds for', value: `${v.validityMonths} months` },
                      { label: 'Effective from', value: formatDate(v.effectiveFrom) },
                      {
                        label: 'Effective to',
                        value: v.effectiveTo ? formatDate(v.effectiveTo) : 'No end date',
                      },
                      { label: 'Owner', value: v.tenantId === null ? 'Platform' : 'Your organization' },
                      { label: 'Published by', value: staffName(v.publishedByUserId) },
                      {
                        label: 'Used by',
                        value: `${usageOf(v.id, people.tenantId).total} of your consent records`,
                      },
                    ]}
                  />
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`View details of ${v.version}`}
                      onClick={() => setViewing(v)}
                    >
                      <EyeIcon data-icon="inline-start" aria-hidden />
                      View details
                    </Button>
                    {disclosures.mayUpdate && (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${v.version}`}
                        disabled={!owned}
                        onClick={() => setForm({ version: v })}
                      >
                        <PencilIcon data-icon="inline-start" aria-hidden />
                        Edit
                      </Button>
                    )}
                    {disclosures.mayUpdate && !owned && (
                      <span className="text-muted-foreground text-xs">Owned by the platform</span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </TabsContent>

        <TabsContent value="releases" className="flex flex-col gap-4">
          <p className="text-muted-foreground text-sm">
            A person who asks to call a contact on a do-not-call list sends a release request. The platform
            decides it: a federal or state listing is not released by anyone in your organization.
          </p>
          <MiniTable
            caption="Do-not-call release requests"
            rows={releases}
            getKey={(r) => r.request.id}
            empty="No release requests."
            columns={[
              {
                header: 'Contact',
                cell: (r) => (
                  <span className="flex flex-col">
                    <span className="font-medium">{r.contactName}</span>
                    <span className="text-muted-foreground text-xs">
                      {r.entry ? `${humanize(r.entry.listType)} list · ${r.entry.phone}` : 'Entry removed'}
                    </span>
                  </span>
                ),
              },
              { header: 'Reason', cell: (r) => r.request.reason },
              { header: 'Status', cell: (r) => <Status value={r.request.status} /> },
              { header: 'Asked by', cell: (r) => staffName(r.request.requestedByUserId) },
              { header: 'Asked', cell: (r) => formatDate(r.request.requestedAt) },
              { header: 'Decision', cell: (r) => r.request.decisionNote ?? 'Waiting' },
              {
                header: 'Decided',
                cell: (r) =>
                  r.request.reviewedAt
                    ? `${staffName(r.request.reviewedByUserId)}, ${formatDate(r.request.reviewedAt)}`
                    : 'Not yet',
              },
              {
                header: 'Action',
                className: 'w-20 text-center',
                cell: (r) => (
                  <RowActionsMenu
                    label={`${r.contactName} release request`}
                    actions={[{ label: 'View details', icon: EyeIcon, onSelect: () => setRelease(r) }]}
                  />
                ),
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="scrubs" className="flex flex-col gap-4">
          <p className="text-muted-foreground text-sm">
            A bulk scrub checks your whole contact list against the federal and state do-not-call lists and
            your own.
          </p>
          <MiniTable
            caption="Bulk scrub jobs"
            rows={scrubs}
            getKey={(j) => j.id}
            empty="No scrub has been run."
            columns={[
              { header: 'Started', cell: (j) => formatDateTime(j.startedAt) },
              { header: 'Run by', cell: (j) => staffName(j.requestedByUserId) },
              { header: 'Lists checked', cell: (j) => j.listsChecked.map(humanize).join(', ') },
              { header: 'Records', cell: (j) => j.totalRecords, className: 'tabular-nums' },
              { header: 'Flagged', cell: (j) => j.flaggedCount, className: 'tabular-nums' },
              { header: 'Status', cell: (j) => <Status value={j.status} /> },
              {
                header: 'Finished',
                cell: (j) => (j.completedAt ? formatDateTime(j.completedAt) : 'Not finished'),
              },
              {
                header: 'Action',
                className: 'w-20 text-center',
                cell: (j) => (
                  <RowActionsMenu
                    label={`bulk scrub of ${formatDate(j.startedAt)}`}
                    actions={[{ label: 'View details', icon: EyeIcon, onSelect: () => setScrub(j) }]}
                  />
                ),
              },
            ]}
          />
        </TabsContent>
      </Tabs>

      <ConsentRecordDialog
        row={record}
        versions={disclosures.all}
        open={record !== null}
        onOpenChange={(open) => !open && setRecord(null)}
      />
      <DisclosureDialog
        version={viewing}
        tenantId={people.tenantId}
        canEdit={disclosures.mayUpdate}
        onEdit={(v) => {
          setViewing(null)
          setForm({ version: v })
        }}
        open={viewing !== null}
        onOpenChange={(open) => !open && setViewing(null)}
      />
      <ReleaseRequestDialog
        row={release}
        open={release !== null}
        onOpenChange={(open) => !open && setRelease(null)}
      />
      <ScrubJobDialog job={scrub} open={scrub !== null} onOpenChange={(open) => !open && setScrub(null)} />
      <DisclosureFormDialog
        version={form?.version ?? null}
        disclosures={disclosures}
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
      />
    </div>
  )
}
