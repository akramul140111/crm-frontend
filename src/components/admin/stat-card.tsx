import { ArrowDownRightIcon, ArrowUpRightIcon, MoreVerticalIcon, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

/** How a figure moved: a percent, up or down, and what it is compared with ("vs last 30 days"). */
export interface StatTrend {
  /** The change in percent: positive is up, negative is down. */
  value: number
  /** What it is compared with. With it the trend reads as a line of text; without it, as a pill by the number. */
  label?: string
  /** For a figure that should fall, such as overdue items: a fall is shown as good and a rise as bad. */
  lowerIsBetter?: boolean
}

/** The words for a change in percent: "+100%", "-40%", "0%". */
export function trendText(value: number): string {
  const rounded = Math.round(Math.abs(value) * 10) / 10
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${rounded}%`
}

type Direction = 'up' | 'down' | 'flat'
const directionOf = (value: number): Direction => (value > 0 ? 'up' : value < 0 ? 'down' : 'flat')

/** Whether the change is good, bad or neither, which decides its colour. */
export function trendTone(t: StatTrend): 'good' | 'bad' | 'flat' {
  const d = directionOf(t.value)
  if (d === 'flat') return 'flat'
  return (d === 'up') !== Boolean(t.lowerIsBetter) ? 'good' : 'bad'
}

const TONE_TEXT = { good: 'text-success', bad: 'text-destructive', flat: 'text-muted-foreground' } as const
const TONE_PILL = {
  good: 'bg-success/10 text-success',
  bad: 'bg-destructive/10 text-destructive',
  flat: 'bg-muted text-muted-foreground',
} as const

/**
 * The line of a small chart through the values, smooth between the points, in a box of the given size. The values are spread
 * evenly from left to right and scaled so the lowest sits at the bottom and the highest at the top (a flat series runs
 * through the middle). Fewer than two values give no line.
 */
export function sparkPath(values: readonly number[], width: number, height: number, pad = 2): string {
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const x = (i: number) => (i / (values.length - 1)) * width
  const y = (v: number) => (span === 0 ? height / 2 : pad + (1 - (v - min) / span) * (height - pad * 2))
  let d = `M ${x(0).toFixed(1)} ${y(values[0]).toFixed(1)}`
  for (let i = 1; i < values.length; i++) {
    const mid = (x(i - 1) + x(i)) / 2
    d += ` C ${mid.toFixed(1)} ${y(values[i - 1]).toFixed(1)}, ${mid.toFixed(1)} ${y(values[i]).toFixed(1)}, ${x(i).toFixed(1)} ${y(values[i]).toFixed(1)}`
  }
  return d
}

const SPARK_W = 160
const SPARK_H = 64

/**
 * A line chart with a soft fill under it, in the colour of the text around it. It sits in the bottom right corner of the
 * card and runs to its edges. Decorative: the numbers carry the meaning.
 */
function Sparkline({ values, className }: { values: readonly number[]; className?: string }) {
  const id = useId()
  const line = sparkPath(values, SPARK_W, SPARK_H, 6)
  if (!line) return null
  return (
    <svg
      aria-hidden
      data-slot="stat-spark"
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      preserveAspectRatio="none"
      className={cn('pointer-events-none absolute right-0 bottom-0 h-14 w-1/3 max-w-36', className)}
      fill="none"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.32" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={`${line} L ${SPARK_W} ${SPARK_H} L 0 ${SPARK_H} Z`} fill={`url(#${id})`} stroke="none" />
      <path
        d={line}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

/**
 * One headline number: a round icon and the label along the top with an optional badge at the far end, the figure under
 * them, how it moved (a line such as "12.5% vs last 30 days", or a pill by the number), and optionally a line of text, a
 * chart in the bottom right corner, a link to its report and a menu. A row of them takes the theme's colours in turn for the
 * icon, so a row of figures is colourful without being loud.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  badge,
  trend,
  spark,
  action,
  actions,
  className,
  valueClassName,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: LucideIcon
  /** A small status at the far end of the top line, such as an "Active" badge. */
  badge?: React.ReactNode
  trend?: StatTrend
  /** Values over time for the chart: it follows the trend's colour, or the theme's green when there is no trend. */
  spark?: readonly number[]
  /** A link under the figure, such as "View report". */
  action?: { label: string; href: string }
  /** Entries of the menu in the corner. It takes the place of the badge. */
  actions?: ReadonlyArray<{ label: string; onSelect: () => void }>
  className?: string
  /** Colours the number, for example red for a failure. */
  valueClassName?: string
}) {
  const tone = trend ? trendTone(trend) : null
  const direction = trend ? directionOf(trend.value) : 'flat'
  const Arrow = direction === 'down' ? ArrowDownRightIcon : ArrowUpRightIcon
  const hasChart = spark !== undefined && spark.length > 1
  return (
    <Card
      className={cn(
        'ring-card relative gap-0 rounded-md bg-none py-0 shadow-none transition-shadow hover:shadow-md',
        className,
      )}
      data-slot="stat-card"
    >
      <CardContent className="p-4">
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-5">
          <p data-slot="stat-label" className="text-foreground min-w-0 text-base leading-snug font-medium">
            {label}
          </p>
          {(Icon || (actions && actions.length > 0)) && (
            <div className="flex items-center gap-1">
              {actions && actions.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Options for ${label}`}
                        className="text-muted-foreground size-7"
                      />
                    }
                  >
                    <MoreVerticalIcon aria-hidden className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-40">
                    <DropdownMenuGroup>
                      {actions.map((a) => (
                        <DropdownMenuItem key={a.label} onClick={a.onSelect}>
                          {a.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {Icon && (
                <span
                  aria-hidden
                  data-slot="stat-icon"
                  className="grid size-9 shrink-0 place-items-center rounded-lg shadow-xs"
                >
                  <Icon className="size-5" />
                </span>
              )}
            </div>
          )}
          <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p
              data-slot="stat-value"
              className={cn('text-3xl leading-none font-semibold tabular-nums', valueClassName)}
              style={valueClassName ? undefined : { color: 'var(--tone-text)' }}
            >
              {value}
            </p>
            {trend && !trend.label && tone && (
              <span
                data-slot="stat-trend"
                className={cn(
                  'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium',
                  TONE_PILL[tone],
                )}
              >
                {direction !== 'flat' && <Arrow aria-hidden className="size-3" />}
                {trendText(trend.value)}
              </span>
            )}
            {badge && <span className="ml-auto">{badge}</span>}
          </div>
          {trend?.label && tone && (
            <p
              data-slot="stat-trend"
              className={cn(
                'col-span-2 -mt-2 flex flex-wrap items-center gap-x-1 text-sm',
                hasChart && 'pr-1/3',
              )}
            >
              <span className={cn('inline-flex items-center gap-0.5 font-medium', TONE_TEXT[tone])}>
                {direction !== 'flat' && <Arrow aria-hidden className="size-3.5" />}
                {trendText(trend.value)}
              </span>
              <span className="text-muted-foreground">{trend.label}</span>
            </p>
          )}
          {hint && (
            <p className={cn('text-muted-foreground col-span-2 -mt-2 text-sm', hasChart && 'pr-1/3')}>
              {hint}
            </p>
          )}
        </div>
        {action && (
          <div className="mt-3 flex justify-end">
            <Link href={action.href} className="text-primary text-sm font-semibold hover:underline">
              {action.label}
            </Link>
          </div>
        )}
      </CardContent>
      {hasChart && <Sparkline values={spark} className={tone ? TONE_TEXT[tone] : 'text-success'} />}
    </Card>
  )
}

/** A responsive row of stat cards. */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-4', className)} data-slot="stat-grid">
      {children}
    </div>
  )
}
