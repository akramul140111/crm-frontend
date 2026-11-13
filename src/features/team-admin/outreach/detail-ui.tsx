import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** One headline figure of a detail page's top strip: an icon, a small label, the number and a note under it. */
export function Kpi({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: LucideIcon
  label: string
  value: React.ReactNode
  note?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="outreach-kpi">
      <span className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
        <p className="text-xl leading-tight font-semibold tabular-nums">{value}</p>
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
    </div>
  )
}

/** A bar filled to a share (0 to 100). It only draws; the number it stands for is written next to it. */
export function ShareBar({ value, className }: { value: number | null; className?: string }) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div aria-hidden className="bg-muted h-2 w-full overflow-hidden rounded-full">
      <div className={cn('bg-primary h-full rounded-full', className)} style={{ width: `${width}%` }} />
    </div>
  )
}

export interface BarSegment {
  key: string
  label: string
  count: number
  /** A background class from the theme tokens, such as `bg-success`. */
  tone: string
}

/**
 * One bar split into the parts of a whole, such as how many contacts granted, withdrew or never answered. Its text
 * alternative lists every part, because the colours alone say nothing to a screen reader.
 */
export function StackedBar({ segments, label }: { segments: readonly BarSegment[]; label: string }) {
  const total = segments.reduce((sum, s) => sum + s.count, 0)
  const spoken = segments.map((s) => `${s.count} ${s.label.toLowerCase()}`).join(', ')
  return (
    <div
      role="img"
      aria-label={`${label}: ${total === 0 ? 'no contacts' : spoken}`}
      className="bg-muted flex h-2.5 w-full overflow-hidden rounded-full"
    >
      {total > 0 &&
        segments
          .filter((s) => s.count > 0)
          .map((s) => (
            <span
              key={s.key}
              className={cn('h-full first:rounded-l-full last:rounded-r-full', s.tone)}
              style={{ width: `${(s.count / total) * 100}%` }}
            />
          ))}
    </div>
  )
}
