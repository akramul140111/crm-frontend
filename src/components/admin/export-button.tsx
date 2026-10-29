'use client'

import { DownloadIcon } from 'lucide-react'
import { notify } from '@/components/admin/notify'
import { Button } from '@/components/ui/button'
import { downloadCsv, toCsv } from '@/lib/csv'

/**
 * Downloads the rows it is given as a CSV file made in the browser. It exports what the table shows after
 * the filters, not the whole dataset. Nothing is sent anywhere.
 */
export function ExportButton<T>({
  rows,
  columns,
  filename,
  label = 'Export CSV',
}: {
  rows: readonly T[]
  columns: ReadonlyArray<{ header: string; value: (row: T) => string | number | boolean | null | undefined }>
  filename: string
  label?: string
}) {
  return (
    <Button
      variant="outline"
      disabled={rows.length === 0}
      onClick={() => {
        downloadCsv(filename, toCsv(rows, columns))
        notify.success(
          'Export ready',
          `${rows.length} ${rows.length === 1 ? 'row' : 'rows'} saved to ${filename}.`,
        )
      }}
    >
      <DownloadIcon data-icon="inline-start" aria-hidden />
      {label}
    </Button>
  )
}
