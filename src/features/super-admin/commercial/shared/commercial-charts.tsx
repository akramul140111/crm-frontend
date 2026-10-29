'use client'

import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatMoneyWhole } from '@/features/super-admin/commercial/shared/format'

export interface SeriesSpec {
  key: string
  label: string
  /** A chart colour token, such as `var(--chart-3)`. */
  color: string
}

const money = (value: number | string) => formatMoneyWhole(Number(value))

function configOf(series: readonly SeriesSpec[]): ChartConfig {
  return Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }]))
}

interface SeriesChartProps {
  title: string
  description: string
  data: ReadonlyArray<Record<string, string | number>>
  series: readonly SeriesSpec[]
  emptyText?: string
  isMoney?: boolean
}

/** Lines over time, one per series. */
export function LineTrendCard({
  title,
  description,
  data,
  series,
  emptyText = 'Nothing to show for this range.',
  isMoney = true,
}: SeriesChartProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">{emptyText}</p>
        ) : (
          <ChartContainer config={configOf(series)} className="h-56 w-full">
            <LineChart accessibilityLayer data={[...data]} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={isMoney ? money : undefined}
              />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              {series.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  stroke={`var(--color-${s.key})`}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}

/** Columns per period, one column per series, side by side. */
export function ColumnsCard({
  title,
  description,
  data,
  series,
  emptyText = 'Nothing to show for this range.',
  isMoney = true,
}: SeriesChartProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">{emptyText}</p>
        ) : (
          <ChartContainer config={configOf(series)} className="h-56 w-full">
            <BarChart accessibilityLayer data={[...data]} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={isMoney ? money : undefined}
              />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              {series.map((s) => (
                <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} radius={4} />
              ))}
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}

export interface BreakdownItem {
  label: string
  value: number
}

/** A ranked breakdown as horizontal bars, each with its label and value. */
export function BreakdownCard({
  title,
  description,
  items,
  emptyText = 'Nothing to show for this range.',
  isMoney = true,
}: {
  title: string
  description: string
  items: readonly BreakdownItem[]
  emptyText?: string
  isMoney?: boolean
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 || total === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">{emptyText}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => {
              const percent = Math.round((item.value / total) * 100)
              return (
                <li key={item.label} className="flex flex-col gap-1">
                  <span className="flex justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{item.label}</span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {isMoney ? formatMoneyWhole(item.value) : item.value} ({percent}%)
                    </span>
                  </span>
                  <div
                    className="bg-muted h-2 overflow-hidden rounded-full"
                    role="progressbar"
                    aria-label={item.label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                  >
                    <div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
