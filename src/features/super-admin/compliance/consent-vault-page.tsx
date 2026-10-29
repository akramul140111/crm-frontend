'use client'

import {
  CheckCircle2Icon,
  ClockIcon,
  EyeIcon,
  HistoryIcon,
  ShieldCheckIcon,
  UserXIcon,
  VaultIcon,
} from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { DetailList } from '@/components/admin/detail-list'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { makeBadge, num, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { consentVaultRows, type ConsentVaultRow } from '@/mocks/admin-ops/compliance'

const STATUS = { GRANTED: 'Granted', REVOKED: 'Withdrawn', EXPIRED: 'Expired' } as const
const StatusBadge = makeBadge(STATUS, { GRANTED: 'success', REVOKED: 'danger', EXPIRED: 'warning' })
const CHANNELS = [...new Set(consentVaultRows.map((r) => r.channel))].map((value) => ({
  value,
  label: humanize(value),
}))
const SOURCES = [...new Set(consentVaultRows.map((r) => r.source))].map((value) => ({
  value,
  label: humanize(value),
}))
const TENANTS = [...new Set(consentVaultRows.map((r) => r.tenantId))].map((value) => ({
  value,
  label: tenantName(value),
}))

/**
 * The platform consent vault: every consent record across tenants, read only. The vault is append-only, so a
 * withdrawal or expiry is a later record that supersedes the earlier one, and nothing here edits or deletes a record.
 * It records what was captured; it does not decide whether a consent is legally valid.
 */
export function ConsentVaultPage({ crm }: { crm: CrmModule }) {
  const data = useCollection<ConsentVaultRow>('consent-vault', consentVaultRows)
  const rows = data.rows
  const count = (s: ConsentVaultRow['status']) => rows.filter((r) => r.status === s).length

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Consent Vault"
        description="Every consent record captured on the platform, with its channel, source, time and the disclosure it was given under. Common to both CRMs and read only: the vault is append-only."
        crumbs={sectionCrumbs(crm, 'Compliance and Audit Logs', 'Consent Vault')}
        badge={<CrmBadge crm={crm} />}
      />
      <Alert>
        <VaultIcon aria-hidden />
        <AlertDescription>
          Synthetic records. Nothing here grants or withdraws consent, and a status is not a legal opinion.
          Consent for one contact is managed by the team that owns the contact.
        </AlertDescription>
      </Alert>
      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Consent records" value={num(rows.length)} hint="Every status" icon={VaultIcon} />
        <StatCard
          label="Granted"
          value={num(count('GRANTED'))}
          hint="Currently on record"
          icon={CheckCircle2Icon}
        />
        <StatCard label="Withdrawn" value={count('REVOKED')} hint="Opted out" icon={UserXIcon} />
        <StatCard label="Expired" value={count('EXPIRED')} hint="Past their end date" icon={ClockIcon} />
        <StatCard
          label="Expiring in 30 days"
          value={rows.filter((r) => r.expiresSoon).length}
          hint="Granted, ending soon"
          icon={ShieldCheckIcon}
        />
      </StatGrid>
      <ResourceView<ConsentVaultRow>
        data={data}
        noun="consent records"
        caption="Consent vault records"
        searchLabel="Search consent records"
        searchPlaceholder="Search by record, contact, lead or tenant"
        searchText={(r) =>
          `${r.id} ${r.contactId} ${r.leadId ?? ''} ${tenantName(r.tenantId)} ${r.channel} ${r.source}`
        }
        rowLabel={(r) => r.id}
        emptyIcon={VaultIcon}
        dateFilter={{ label: 'Captured', value: (r) => r.capturedAt }}
        sortValues={{
          at: (r) => Date.parse(r.capturedAt),
          channel: (r) => r.channel,
          status: (r) => r.status,
          tenant: (r) => tenantName(r.tenantId),
        }}
        initialSort={{ columnId: 'at', direction: 'desc' }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: optionsOf(STATUS),
            predicate: (r, v) => r.status === v,
          },
          {
            id: 'channel',
            label: 'Channel',
            allLabel: 'All channels',
            options: CHANNELS,
            predicate: (r, v) => r.channel === v,
          },
          {
            id: 'source',
            label: 'Source',
            allLabel: 'All sources',
            options: SOURCES,
            predicate: (r, v) => r.source === v,
          },
          {
            id: 'tenant',
            label: 'Tenant',
            allLabel: 'All tenants',
            options: TENANTS,
            predicate: (r, v) => r.tenantId === v,
          },
        ]}
        exportColumns={[
          { header: 'Record', value: (r) => r.id },
          { header: 'Tenant', value: (r) => tenantName(r.tenantId) },
          { header: 'Contact', value: (r) => r.contactId },
          { header: 'Channel', value: (r) => r.channel },
          { header: 'Status', value: (r) => r.status },
          { header: 'Source', value: (r) => r.source },
          { header: 'Captured', value: (r) => r.capturedAt },
        ]}
        exportName="consent-vault.csv"
        columns={(view) => [
          { id: 'at', header: 'Captured', sortable: true, cell: (r) => formatDateTime(r.capturedAt) },
          {
            id: 'id',
            header: 'Record',
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(r)}
                >
                  {r.id}
                </button>
                <span className="text-muted-foreground text-xs">{r.contactId}</span>
              </div>
            ),
          },
          {
            id: 'tenant',
            header: 'Tenant',
            sortable: true,
            hideBelow: 'lg',
            cell: (r) => tenantName(r.tenantId),
          },
          { id: 'channel', header: 'Scope', sortable: true, cell: (r) => humanize(r.channel) },
          { id: 'source', header: 'Source', hideBelow: 'md', cell: (r) => humanize(r.source) },
          { id: 'status', header: 'Status', sortable: true, cell: (r) => <StatusBadge value={r.status} /> },
        ]}
        actions={(row, view) => [
          { label: 'View record and history', icon: EyeIcon, onSelect: () => view.open(row) },
        ]}
        details={{
          title: (r) => (
            <>
              <span className="font-mono text-base">{r.id}</span>
              <StatusBadge value={r.status} />
            </>
          ),
          description: (r) => `${humanize(r.channel)} consent · ${tenantName(r.tenantId)}`,
          body: (r, view) => {
            const chain = view.data.rows
              .filter((x) => x.contactId === r.contactId && x.channel === r.channel)
              .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))
            return (
              <>
                <DetailList
                  items={[
                    {
                      label: 'Synthetic contact',
                      value: <span className="font-mono text-xs">{r.contactId}</span>,
                    },
                    { label: 'Synthetic lead', value: r.leadId ?? 'None' },
                    { label: 'Scope', value: humanize(r.channel) },
                    { label: 'Source', value: humanize(r.source) },
                    { label: 'Captured', value: formatDateTime(r.capturedAt) },
                    { label: 'Valid until', value: r.validUntil ? formatDate(r.validUntil) : 'No end date' },
                    { label: 'Disclosure version', value: r.disclosureVersionId ?? 'None' },
                    { label: 'Replaces', value: r.supersedesConsentId ?? 'Nothing' },
                    {
                      label: 'Record hash',
                      value: <span className="font-mono text-xs">{r.hashPrefix}...</span>,
                    },
                  ]}
                />
                <DetailsSection title="History for this contact and channel">
                  <ol className="flex flex-col gap-2" aria-label="Consent history">
                    {chain.map((c) => (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                      >
                        <span>
                          {formatDateTime(c.capturedAt)} · {humanize(c.source)}
                        </span>
                        <StatusBadge value={c.status} />
                      </li>
                    ))}
                  </ol>
                </DetailsSection>
                <Alert>
                  <HistoryIcon aria-hidden />
                  <AlertDescription>
                    Read only. A later record supersedes this one; this one is never edited or deleted.
                  </AlertDescription>
                </Alert>
              </>
            )
          },
        }}
      />
    </div>
  )
}
