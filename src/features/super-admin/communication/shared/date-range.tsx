'use client'

import { Input } from '@/components/ui/input'

export interface DateRange {
  from: string
  to: string
}

export const EMPTY_RANGE: DateRange = { from: '', to: '' }

/** Whether a time falls inside a range of days (both ends included). An empty end is open. */
export function inRange(iso: string, range: DateRange): boolean {
  const day = iso.slice(0, 10)
  if (range.from && day < range.from) return false
  if (range.to && day > range.to) return false
  return true
}

/** A range with the start after the end, which can match nothing. */
export const isBackwards = (range: DateRange) => range.from !== '' && range.to !== '' && range.from > range.to

/** "From" and "To" date boxes for filtering by day. */
export function DateRangeFilter({
  value,
  onChange,
  label,
}: {
  value: DateRange
  onChange: (range: DateRange) => void
  /** What the dates filter, for the accessible names: "Started", "Sent". */
  label: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="date"
        className="w-40"
        value={value.from}
        max={value.to || undefined}
        onChange={(e) => onChange({ ...value, from: e.target.value })}
        aria-label={`${label} from`}
      />
      <span aria-hidden className="text-muted-foreground text-sm">
        to
      </span>
      <Input
        type="date"
        className="w-40"
        value={value.to}
        min={value.from || undefined}
        onChange={(e) => onChange({ ...value, to: e.target.value })}
        aria-label={`${label} to`}
      />
    </div>
  )
}
