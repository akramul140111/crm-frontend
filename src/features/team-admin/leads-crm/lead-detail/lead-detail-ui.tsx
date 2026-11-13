import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Card, CardAction, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { cn } from '@/lib/utils'

/** A titled card of the lead's page. `id` lets the heading label the section for screen readers. */
export function SectionCard({
  id,
  title,
  description,
  action,
  children,
  className,
}: {
  id: string
  title: string
  description?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card aria-labelledby={id} className={className} data-slot="lead-section" role="region">
      <CardHeader className="border-b">
        <h2 id={id} className="font-heading text-base">
          {title}
        </h2>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  )
}

/** Small uppercase labels over their values, in a grid: the layout of the sections in the design. */
export function FieldGrid({
  items,
  className,
}: {
  items: ReadonlyArray<{ label: string; value: React.ReactNode }>
  className?: string
}) {
  return (
    <dl
      className={cn('grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4', className)}
      data-slot="field-grid"
    >
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{item.label}</dt>
          <dd className="text-sm font-medium break-words">
            {item.value === null || item.value === undefined || item.value === '' ? (
              <span className="text-muted-foreground font-normal">Not set</span>
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export interface MiniColumn<T> {
  header: string
  cell: (row: T) => React.ReactNode
  className?: string
}

/** A small read-only table for a section. Says so when there is nothing to show. */
export function MiniTable<T>({
  caption,
  columns,
  rows,
  getKey,
  empty,
}: {
  caption: string
  columns: ReadonlyArray<MiniColumn<T>>
  rows: readonly T[]
  getKey: (row: T) => string
  empty: string
}) {
  if (rows.length === 0) return <p className="text-muted-foreground text-sm">{empty}</p>
  return (
    <Table aria-label={caption}>
      <TableHeader>
        <TableRow>
          {columns.map((c) => (
            <TableHead key={c.header} className={cn('text-xs tracking-wide uppercase', c.className)}>
              {c.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={getKey(row)}>
            {columns.map((c) => (
              <TableCell key={c.header} className={cn('whitespace-normal', c.className)}>
                {c.cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

const GOOD = new Set([
  'COMPLETED',
  'CLEARED',
  'APPROVED',
  'RECEIVED',
  'VERIFIED',
  'CLEAR',
  'PASS',
  'ELIGIBLE',
  'ACCEPTED',
  'ACTIVE',
  'APPROVE_ELIGIBLE',
  'DONE',
  'WAIVED',
  'CONFIRMED',
  'CLOSED',
  'SIGNED',
  'SOLD',
  'LOW',
  'ASSIGNED',
])
const WARN = new Set([
  'PENDING',
  'OPEN',
  'IN_REVIEW',
  'REQUESTED',
  'SUBMITTED',
  'IN_PROGRESS',
  'SCHEDULED',
  'SUGGESTED',
  'MEDIUM',
  'PENDING_REVIEW',
  'DRAFT',
  'NEW',
  'UNDER_CONTRACT',
  'SENT',
])
const BAD = new Set([
  'REJECTED',
  'FAILED',
  'MISSING',
  'FLAGGED',
  'BLOCKED',
  'HIGH',
  'OVERDUE',
  'DENIED',
  'CANCELLED',
  'WITHDRAWN',
  'EXPIRED',
  'SUSPENDED',
  'DECLINED',
  'NO_SHOW',
])

/** The colour a status reads in: green when it is good, amber when it waits, red when it is wrong. */
export const toneOf = (status: string): StatusTone =>
  GOOD.has(status) ? 'success' : WARN.has(status) ? 'warning' : BAD.has(status) ? 'danger' : 'neutral'

/** A status as a coloured dot and words. */
export const Status = ({ value }: { value: string }) => (
  <StatusBadge tone={toneOf(value)}>{humanize(value)}</StatusBadge>
)
