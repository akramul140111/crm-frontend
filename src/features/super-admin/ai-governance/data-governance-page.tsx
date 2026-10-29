'use client'

import {
  DatabaseIcon,
  EyeIcon,
  FileCheck2Icon,
  FlagIcon,
  LockIcon,
  LockOpenIcon,
  ShieldAlertIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { modelName } from '@/features/super-admin/ai-governance/ai-parts'
import {
  ProductBadges,
  makeBadge,
  num,
  optionsOf,
  sectionCrumbs,
} from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { BreakdownCard, LineTrendCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatDate } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import {
  behavioralRows,
  mortgageDataRows,
  realtorDataRows,
  type Classification,
  type DataRecordRow,
  type Sensitivity,
} from '@/mocks/admin-ops/ai'

export type DataVariant = 'behavioral' | 'mortgage' | 'realtor'

const CLASS_LABEL: Record<Classification, string> = {
  INTERNAL: 'Internal',
  CONFIDENTIAL: 'Confidential',
  RESTRICTED: 'Restricted',
}
const ClassBadge = makeBadge(CLASS_LABEL, { INTERNAL: 'neutral', CONFIDENTIAL: 'info', RESTRICTED: 'danger' })
const SENS_LABEL: Record<Sensitivity, string> = { LOW: 'Low', MODERATE: 'Moderate', HIGH: 'High' }
const SensBadge = makeBadge(SENS_LABEL, { LOW: 'success', MODERATE: 'warning', HIGH: 'danger' })
const STATUS_LABEL = {
  ACTIVE: 'In use',
  UNDER_REVIEW: 'Under review',
  RESTRICTED: 'Access restricted',
} as const
const StatusBadge = makeBadge(STATUS_LABEL, {
  ACTIVE: 'success',
  UNDER_REVIEW: 'warning',
  RESTRICTED: 'danger',
})

const MONTHS = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct']

const COPY: Record<
  DataVariant,
  {
    title: string
    description: string
    banner: string
    collection: string
    base: readonly DataRecordRow[]
    noun: string
  }
> = {
  behavioral: {
    title: 'Behavioral Data',
    collection: 'behavioral-data',
    base: behavioralRows,
    noun: 'data sets',
    description:
      'How behavioral data (engagement, scores, AI context) is collected, classified, used by AI models and kept. Common to both CRMs; the Product column shows which CRM a data set belongs to.',
    banner: 'Synthetic data only. This page governs the data sets, not individual people.',
  },
  mortgage: {
    title: 'Mortgage Data',
    collection: 'mortgage-data',
    base: mortgageDataRows,
    noun: 'mortgage data sets',
    description:
      'Governance of the Mortgage CRM data domain: borrowers, loan files, documents, underwriting and lender data. Kept separate from Realtor data.',
    banner:
      'Synthetic mortgage data. Underwriting decisions are human only: the AI may not make them. Realtor data is on its own page.',
  },
  realtor: {
    title: 'Realtor Data',
    collection: 'realtor-data',
    base: realtorDataRows,
    noun: 'real-estate data sets',
    description:
      'Governance of the Realtor CRM data domain: buyers, sellers, properties, showings, offers and transactions. Kept separate from Mortgage data.',
    banner: 'Synthetic property, lead and real-estate records. Mortgage data is on its own page.',
  },
}

/**
 * Data governance for one domain: what each data set holds, where it comes from, how sensitive it is, why it may be used,
 * who can read it, how long it is kept and which AI models use it. The three pages share this view but read different
 * data, so Mortgage and Realtor records never mix.
 */
export function DataGovernancePage({ crm, variant }: { crm: CrmModule; variant: DataVariant }) {
  const copy = COPY[variant]
  const data = useCollection<DataRecordRow>(copy.collection, copy.base)
  const [toRestrict, setToRestrict] = useState<DataRecordRow | null>(null)
  const rows = data.rows
  const trend = useMemo(
    () => MONTHS.map((label, i) => ({ label, processed: rows.reduce((n, r) => n + (r.trend[i] ?? 0), 0) })),
    [rows],
  )
  const byClass = (['RESTRICTED', 'CONFIDENTIAL', 'INTERNAL'] as const).map((c) => ({
    label: CLASS_LABEL[c],
    value: rows.filter((r) => r.classification === c).length,
  }))
  const categories = [...new Set(rows.map((r) => r.category))].map((value) => ({ value, label: value }))

  const review = (row: DataRecordRow) => {
    data.patch(row.id, {
      lastReviewedAt: data.now(),
      status: row.status === 'UNDER_REVIEW' ? 'ACTIVE' : row.status,
    })
    notify.success('Marked as reviewed', `${row.name} was reviewed in this session only.`)
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm} data-domain={variant}>
      <PageHeader
        title={copy.title}
        description={copy.description}
        crumbs={sectionCrumbs(crm, 'AI Models & Predictive Governance', copy.title)}
        badge={<CrmBadge crm={crm} />}
      />
      <Alert>
        <DatabaseIcon aria-hidden />
        <AlertDescription>{copy.banner}</AlertDescription>
      </Alert>
      <StatGrid>
        <StatCard label="Data sets" value={rows.length} hint="Governed here" icon={DatabaseIcon} />
        <StatCard
          label="Records"
          value={num(rows.reduce((n, r) => n + r.recordCount, 0))}
          hint="In the sample data"
          icon={FileCheck2Icon}
        />
        <StatCard
          label="High sensitivity"
          value={rows.filter((r) => r.sensitivity === 'HIGH').length}
          hint="Need the strictest access"
          icon={ShieldAlertIcon}
        />
        <StatCard
          label="Under review"
          value={rows.filter((r) => r.status === 'UNDER_REVIEW').length}
          hint="Waiting for a data review"
          icon={FlagIcon}
        />
      </StatGrid>
      <div className="grid gap-6 lg:grid-cols-2">
        <LineTrendCard
          title="Data processed"
          description="Records processed per month, all data sets on this page (sample data)."
          data={trend}
          series={[{ key: 'processed', label: 'Records processed', color: 'var(--chart-1)' }]}
          isMoney={false}
        />
        <BreakdownCard
          title="Data sets by classification"
          description="How many data sets are in each class."
          items={byClass}
          isMoney={false}
        />
      </div>
      <ResourceView<DataRecordRow>
        data={data}
        noun={copy.noun}
        caption={`${copy.title} data sets`}
        searchLabel="Search data sets"
        searchPlaceholder="Search by name, source, category or role"
        searchText={(r) => `${r.name} ${r.source} ${r.category} ${r.description} ${r.accessRoles.join(' ')}`}
        rowLabel={(r) => r.name}
        emptyIcon={DatabaseIcon}
        pageSize={7}
        sortValues={{
          name: (r) => r.name,
          records: (r) => r.recordCount,
          class: (r) => r.classification,
          sensitivity: (r) => r.sensitivity,
          reviewed: (r) => Date.parse(r.lastReviewedAt),
        }}
        initialSort={{ columnId: 'name', direction: 'asc' }}
        filters={[
          {
            id: 'class',
            label: 'Classification',
            allLabel: 'Any classification',
            options: optionsOf(CLASS_LABEL),
            predicate: (r, v) => r.classification === v,
          },
          {
            id: 'sensitivity',
            label: 'Sensitivity',
            allLabel: 'Any sensitivity',
            options: optionsOf(SENS_LABEL),
            predicate: (r, v) => r.sensitivity === v,
          },
          {
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: optionsOf(STATUS_LABEL),
            predicate: (r, v) => r.status === v,
          },
          {
            id: 'category',
            label: 'Category',
            allLabel: 'All categories',
            options: categories,
            predicate: (r, v) => r.category === v,
          },
        ]}
        exportColumns={[
          { header: 'Data set', value: (r) => r.name },
          { header: 'Source', value: (r) => r.source },
          { header: 'Classification', value: (r) => r.classification },
          { header: 'Sensitivity', value: (r) => r.sensitivity },
          { header: 'Records', value: (r) => r.recordCount },
          { header: 'Status', value: (r) => r.status },
        ]}
        exportName={`${copy.collection}.csv`}
        columns={(view) => [
          {
            id: 'name',
            header: 'Data set',
            sortable: true,
            className: 'whitespace-normal',
            cell: (r) => (
              <div className="flex min-w-0 flex-col">
                <button
                  type="button"
                  className="text-primary text-left underline-offset-4 hover:underline"
                  onClick={() => view.open(r)}
                >
                  {r.name}
                </button>
                <span className="text-muted-foreground font-mono text-xs">{r.source}</span>
              </div>
            ),
          },
          { id: 'category', header: 'Category', hideBelow: 'lg', cell: (r) => r.category },
          {
            id: 'class',
            header: 'Class',
            sortable: true,
            cell: (r) => <ClassBadge value={r.classification} />,
          },
          {
            id: 'sensitivity',
            header: 'Sensitivity',
            sortable: true,
            hideBelow: 'md',
            cell: (r) => <SensBadge value={r.sensitivity} />,
          },
          {
            id: 'records',
            header: 'Records',
            sortable: true,
            hideBelow: 'sm',
            className: 'tabular-nums',
            cell: (r) => num(r.recordCount),
          },
          ...(variant === 'behavioral'
            ? [
                {
                  id: 'product',
                  header: 'Product',
                  hideBelow: 'xl' as const,
                  cell: (r: DataRecordRow) => <ProductBadges products={r.products} />,
                },
              ]
            : []),
          { id: 'status', header: 'Status', cell: (r) => <StatusBadge value={r.status} /> },
        ]}
        actions={(row, view) => [
          { label: 'View details', icon: EyeIcon, onSelect: () => view.open(row) },
          { label: 'Mark as reviewed', icon: FileCheck2Icon, onSelect: () => review(row) },
          row.status === 'RESTRICTED'
            ? {
                label: 'Lift restriction',
                icon: LockOpenIcon,
                separated: true,
                onSelect: () => {
                  data.patch(row.id, { status: 'ACTIVE' })
                  notify.success('Restriction lifted', `${row.name} is in use again (this session only).`)
                },
              }
            : {
                label: 'Restrict access',
                icon: LockIcon,
                separated: true,
                destructive: true,
                onSelect: () => setToRestrict(row),
              },
          ...(row.status !== 'UNDER_REVIEW' && row.status !== 'RESTRICTED'
            ? [
                {
                  label: 'Flag for review',
                  icon: FlagIcon,
                  onSelect: () => {
                    data.patch(row.id, { status: 'UNDER_REVIEW' })
                    notify.info('Flagged for review', `${row.name} is waiting for a data review.`)
                  },
                },
              ]
            : []),
        ]}
        details={{
          title: (r) => (
            <>
              <span>{r.name}</span>
              <StatusBadge value={r.status} />
            </>
          ),
          description: (r) => `${r.category} · source ${r.source}`,
          body: (r) => (
            <>
              <p className="text-sm">{r.description}</p>
              <div className="flex flex-wrap gap-2">
                <ClassBadge value={r.classification} />
                <SensBadge value={r.sensitivity} />
                <ProductBadges products={r.products} />
              </div>
              <DetailList
                items={[
                  { label: 'Records (sample data)', value: num(r.recordCount) },
                  { label: 'Owner', value: r.owner },
                  { label: 'Why it may be used', value: r.consentBasis },
                  { label: 'Retention', value: r.retention },
                  { label: 'Last reviewed', value: formatDate(r.lastReviewedAt) },
                  { label: 'Source', value: <span className="font-mono text-xs">{r.source}</span> },
                ]}
              />
              <DetailsSection title="Who can read it">
                <div className="flex flex-wrap gap-2">
                  {r.accessRoles.map((role) => (
                    <Badge key={role} variant="secondary">
                      {role}
                    </Badge>
                  ))}
                </div>
              </DetailsSection>
              <DetailsSection title="AI models that use it">
                {r.usedByModels.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No AI model uses this data set.</p>
                ) : (
                  <ul className="text-sm">
                    {r.usedByModels.map((m) => (
                      <li key={m}>{modelName(m)}</li>
                    ))}
                  </ul>
                )}
              </DetailsSection>
              <DetailsSection title="Usage trend">
                <ul className="grid grid-cols-3 gap-2 text-sm sm:grid-cols-6">
                  {r.trend.map((n, i) => (
                    <li key={MONTHS[i]} className="flex flex-col">
                      <span className="text-muted-foreground text-xs">{MONTHS[i]}</span>
                      <span className="tabular-nums">{num(n)}</span>
                    </li>
                  ))}
                </ul>
              </DetailsSection>
              <Alert>
                <AlertDescription>
                  Retention periods are a sample policy, not a legal requirement. Changes here affect this tab
                  only.
                </AlertDescription>
              </Alert>
            </>
          ),
          footer: (r) => (
            <Button variant="outline" onClick={() => review(r)}>
              <FileCheck2Icon data-icon="inline-start" aria-hidden />
              Mark as reviewed
            </Button>
          ),
        }}
      />
      <ConfirmDialog
        open={toRestrict !== null}
        onOpenChange={(open) => !open && setToRestrict(null)}
        title={`Restrict access to ${toRestrict?.name ?? 'this data set'}?`}
        description={
          toRestrict
            ? `${toRestrict.usedByModels.length} AI model(s) use it. Restricting is simulated: only this tab changes.`
            : ''
        }
        confirmLabel="Restrict access"
        destructive
        onConfirm={() => {
          if (!toRestrict) return
          data.patch(toRestrict.id, { status: 'RESTRICTED' })
          notify.success('Access restricted', `${toRestrict.name} is restricted in this session only.`)
        }}
      />
    </div>
  )
}

export const BehavioralDataPage = ({ crm }: { crm: CrmModule }) => (
  <DataGovernancePage crm={crm} variant="behavioral" />
)
export const MortgageDataPage = ({ crm }: { crm: CrmModule }) => (
  <DataGovernancePage crm={crm} variant="mortgage" />
)
export const RealtorDataPage = ({ crm }: { crm: CrmModule }) => (
  <DataGovernancePage crm={crm} variant="realtor" />
)
