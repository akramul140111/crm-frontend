'use client'

import { DownloadIcon, SaveIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import {
  defaultParams,
  paramsText,
  savedParams,
  type ReportContext,
  type ReportSpec,
} from '@/features/team-admin/reports/report-registry'
import { OutputTable, ParamFields } from '@/features/team-admin/reports/reports-ui'
import type { ReportOutput, ReportParams } from '@/features/team-admin/reports/report-registry'

/**
 * A report, run. The parameters it asks for sit above the rows and the rows are worked out again whenever one changes, from
 * the data as it is now. It can be saved as it is today, and exported when the person may export.
 */
export function ReportViewer({
  spec,
  name,
  ctx,
  canSave,
  canExport,
  onClose,
  onSave,
  onExport,
}: {
  spec: ReportSpec | null
  name: string
  ctx: ReportContext
  canSave: boolean
  canExport: boolean
  onClose: () => void
  onSave: (spec: ReportSpec, params: ReportParams, output: ReportOutput) => void
  onExport: (spec: ReportSpec, params: ReportParams, output: ReportOutput) => void
}) {
  return (
    <Dialog open={spec !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        {spec && (
          <ViewerBody
            key={spec.id}
            spec={spec}
            name={name}
            ctx={ctx}
            canSave={canSave}
            canExport={canExport}
            onSave={onSave}
            onExport={onExport}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ViewerBody({
  spec,
  name,
  ctx,
  canSave,
  canExport,
  onSave,
  onExport,
}: {
  spec: ReportSpec
  name: string
  ctx: ReportContext
  canSave: boolean
  canExport: boolean
  onSave: (spec: ReportSpec, params: ReportParams, output: ReportOutput) => void
  onExport: (spec: ReportSpec, params: ReportParams, output: ReportOutput) => void
}) {
  const today = ctx.reports.today
  const [params, setParams] = useState<ReportParams>(() => defaultParams(today))
  const invalid = spec.params === 'RANGE' && params.to < params.from
  const output = useMemo(
    () => (invalid ? { columns: [], rows: [] } : spec.run(ctx, params)),
    [spec, ctx, params, invalid],
  )
  return (
    <>
      <DialogHeader>
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>
          {spec.summary} <Badge variant="outline">{paramsText(spec.params, params)}</Badge>
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-end gap-3">
        <ParamFields kind={spec.params} params={params} today={today} onChange={setParams} />
      </div>
      {invalid && (
        <p role="alert" className="text-destructive text-sm">
          The last day is before the first. Choose a range that runs forward.
        </p>
      )}
      <OutputTable output={output} caption={name} empty="Nothing to report for these choices." />
      <DialogFooter>
        {canSave && (
          <Button
            variant="outline"
            disabled={invalid || output.rows.length === 0}
            onClick={() => onSave(spec, params, output)}
          >
            <SaveIcon data-icon="inline-start" aria-hidden />
            Save this report
          </Button>
        )}
        {canExport && (
          <Button
            disabled={invalid || output.rows.length === 0}
            onClick={() => onExport(spec, params, output)}
          >
            <DownloadIcon data-icon="inline-start" aria-hidden />
            Export CSV
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

/** A kept report's rows: a column for each field, with the field's name written as a heading. */
export function SavedRowsTable({
  rows,
  caption,
  headerOf,
  valueOf,
}: {
  rows: ReadonlyArray<Record<string, unknown>>
  caption: string
  headerOf: (key: string) => string
  valueOf: (key: string, value: unknown) => string | number
}) {
  const keys = Object.keys(rows[0] ?? {}).filter((k) => k !== 'tenantId')
  return (
    <MiniTable<Record<string, unknown>>
      caption={caption}
      rows={rows}
      getKey={(r) => JSON.stringify(r)}
      empty="This report has no rows."
      columns={keys.map((k, i) => ({
        header: headerOf(k),
        cell: (r) => (i === 0 ? <span className="font-medium">{valueOf(k, r[k])}</span> : valueOf(k, r[k])),
        className: typeof rows[0]?.[k] === 'number' ? 'tabular-nums text-right' : undefined,
      }))}
    />
  )
}

export { savedParams }
