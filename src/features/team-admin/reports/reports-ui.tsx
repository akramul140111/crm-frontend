'use client'

import { DownloadIcon } from 'lucide-react'
import { useCallback } from 'react'
import { notify } from '@/components/admin/notify'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { peopleCrumbs, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { PERIOD_LABEL, type PeriodKind } from '@/features/team-admin/reports/report-model'
import type { ParamKind, ReportOutput, ReportParams } from '@/features/team-admin/reports/report-registry'
import { downloadCsv, toCsv } from '@/lib/csv'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { auditLogged } from '@/redux/team-admin/reports-slice'

/** The crumbs of a Reports & Audit page. */
export const reportCrumbs = (people: TenantPeople, page: string) => [
  ...peopleCrumbs(people.crm, page).slice(0, 1),
  { label: 'Reports & Audit' },
  { label: page },
]

const PERIODS = Object.keys(PERIOD_LABEL) as PeriodKind[]

/** The period a page or a report is worked out over. */
export function PeriodSelect({
  id = 'report-period',
  value,
  onChange,
  label = 'Period',
}: {
  id?: string
  value: PeriodKind
  onChange: (value: PeriodKind) => void
  label?: string
}) {
  return (
    <Field className="w-44">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        className="w-full"
        value={value}
        onChange={(e) => onChange(e.target.value as PeriodKind)}
      >
        {PERIODS.map((p) => (
          <NativeSelectOption key={p} value={p}>
            {PERIOD_LABEL[p]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  )
}

/** The years a report can be run for: the current one and the four before it. */
export const yearsFrom = (today: string) =>
  Array.from({ length: 5 }, (_, i) => String(Number(today.slice(0, 4)) - i))

/** What a report asks for before it runs: a period, a day, a range, a month or a year. */
export function ParamFields({
  kind,
  params,
  today,
  onChange,
}: {
  kind: ParamKind
  params: ReportParams
  today: string
  onChange: (next: ReportParams) => void
}) {
  const set = (patch: Partial<ReportParams>) => onChange({ ...params, ...patch })
  if (kind === 'NONE') {
    return (
      <p className="text-muted-foreground text-sm">
        This report needs nothing more: it is worked out as of today.
      </p>
    )
  }
  if (kind === 'PERIOD') {
    return <PeriodSelect value={params.period} onChange={(period) => set({ period })} />
  }
  if (kind === 'YEAR') {
    return (
      <Field className="w-44">
        <FieldLabel htmlFor="report-year">Year</FieldLabel>
        <NativeSelect
          id="report-year"
          className="w-full"
          value={params.year}
          onChange={(e) => set({ year: e.target.value })}
        >
          {yearsFrom(today).map((y) => (
            <NativeSelectOption key={y} value={y}>
              {y}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    )
  }
  if (kind === 'MONTH') {
    return (
      <Field className="w-44">
        <FieldLabel htmlFor="report-month">Month</FieldLabel>
        <Input
          id="report-month"
          type="month"
          value={params.month}
          onChange={(e) => e.target.value && set({ month: e.target.value })}
        />
      </Field>
    )
  }
  if (kind === 'DATE') {
    return (
      <Field className="w-44">
        <FieldLabel htmlFor="report-date">Day</FieldLabel>
        <Input
          id="report-date"
          type="date"
          value={params.date}
          onChange={(e) => e.target.value && set({ date: e.target.value })}
        />
      </Field>
    )
  }
  return (
    <>
      <Field className="w-44">
        <FieldLabel htmlFor="report-from">From</FieldLabel>
        <Input
          id="report-from"
          type="date"
          value={params.from}
          onChange={(e) => e.target.value && set({ from: e.target.value })}
        />
      </Field>
      <Field className="w-44">
        <FieldLabel htmlFor="report-to">To</FieldLabel>
        <Input
          id="report-to"
          type="date"
          value={params.to}
          onChange={(e) => e.target.value && set({ to: e.target.value })}
        />
      </Field>
    </>
  )
}

const cellText = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === '' ? '-' : typeof v === 'number' ? v.toLocaleString('en-US') : v

/** A report's rows as a table, with numbers on the right. */
export function OutputTable({
  output,
  caption,
  empty = 'This report has no rows.',
}: {
  output: ReportOutput
  caption: string
  empty?: string
}) {
  return (
    <MiniTable<ReportOutput['rows'][number]>
      caption={caption}
      rows={output.rows}
      getKey={(r) => JSON.stringify(r)}
      empty={empty}
      columns={output.columns.map((c, i) => ({
        header: c.label,
        cell: (r) =>
          i === 0 ? <span className="font-medium">{cellText(r[c.key])}</span> : cellText(r[c.key]),
        className: c.numeric ? 'tabular-nums text-right' : undefined,
      }))}
    />
  )
}

/**
 * Exports a table of rows as a CSV file made in the browser, and writes the export in the audit log (documentation 1.6: a
 * bulk export of data is an audited action). Nothing is sent anywhere.
 */
export function useAuditedExport(people: TenantPeople) {
  const dispatch = useAppDispatch()
  return useCallback(
    (what: string, output: ReportOutput, filename: string) => {
      downloadCsv(
        filename,
        toCsv(
          output.rows,
          output.columns.map((c) => ({
            header: c.label,
            value: (r: ReportOutput['rows'][number]) => r[c.key],
          })),
        ),
      )
      dispatch(
        auditLogged({
          tenantId: people.tenantId,
          action: 'BULK_EXPORT',
          category: 'DATA_EXPORT',
          entityType: 'TENANT',
          entityId: people.tenantId,
          changes: [
            { field: 'export', oldValue: null, newValue: `${what} CSV (${output.rows.length} rows)` },
          ],
          byUserId: people.actorId,
          at: communicationNowIso(),
        }),
      )
      notify.success(
        'Export ready',
        `${output.rows.length} ${output.rows.length === 1 ? 'row' : 'rows'} saved to ${filename}.`,
      )
    },
    [dispatch, people.tenantId, people.actorId],
  )
}

/** A button that exports rows as a CSV file and writes the export in the audit log. */
export function ExportRowsButton({
  people,
  what,
  filename,
  columns,
  rows,
  label = 'Export CSV',
}: {
  people: TenantPeople
  what: string
  filename: string
  columns: ReportOutput['columns']
  rows: ReportOutput['rows']
  label?: string
}) {
  const run = useAuditedExport(people)
  return (
    <Button
      variant="outline"
      disabled={rows.length === 0}
      onClick={() => run(what, { columns, rows }, filename)}
    >
      <DownloadIcon data-icon="inline-start" aria-hidden />
      {label}
    </Button>
  )
}
