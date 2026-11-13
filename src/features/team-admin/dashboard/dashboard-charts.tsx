'use client'

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import type { CountPoint, TrendPoint } from '@/features/team-admin/dashboard/dashboard-data'
import { cn } from '@/lib/utils'

const TREND_CONFIG = { leads: { label: 'New leads', color: 'var(--chart-1)' } } satisfies ChartConfig
const STAGE_CONFIG = { count: { label: 'Leads', color: 'var(--chart-1)' } } satisfies ChartConfig
const SLICE_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]

function Empty({ children }: { children: string }) {
  return <p className="text-muted-foreground py-12 text-center text-sm">{children}</p>
}

/** New leads per month for the last six months. */
export function LeadTrendChart({ series, className }: { series: readonly TrendPoint[]; className?: string }) {
  const total = series.reduce((sum, p) => sum + p.leads, 0)
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Lead flow</CardTitle>
        <CardDescription>
          {total === 0
            ? 'No new leads in the last six months.'
            : `${total} new leads in the last six months.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <Empty>New leads will show here as they arrive.</Empty>
        ) : (
          <ChartContainer config={TREND_CONFIG} className="h-60 w-full">
            <AreaChart accessibilityLayer data={[...series]} margin={{ left: -16, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="team-admin-lead-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-leads)" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="var(--color-leads)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              <Area
                type="monotone"
                dataKey="leads"
                stroke="var(--color-leads)"
                strokeWidth={2}
                fill="url(#team-admin-lead-fill)"
              />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}

/** Open leads by pipeline stage, in pipeline order. */
export function PipelineChart({ stages, className }: { stages: readonly CountPoint[]; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Leads by pipeline stage</CardTitle>
        <CardDescription>Where the leads of this CRM are now, from first contact to closing.</CardDescription>
      </CardHeader>
      <CardContent>
        {stages.length === 0 ? (
          <Empty>No leads are in the pipeline yet.</Empty>
        ) : (
          <ChartContainer config={STAGE_CONFIG} className="h-60 w-full">
            <BarChart accessibilityLayer data={[...stages]} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="name"
                type="category"
                width={150}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)}
              />
              <XAxis type="number" allowDecimals={false} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
              <Bar dataKey="count" fill="var(--color-count)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}

/** Where the leads come from: a donut and a legend with the numbers, so colour is never the only signal. */
export function LeadSourcesChart({
  sources,
  className,
}: {
  sources: readonly CountPoint[]
  className?: string
}) {
  const total = sources.reduce((sum, s) => sum + s.count, 0)
  const config = Object.fromEntries(
    sources.map((s, i) => [s.name, { label: s.name, color: SLICE_COLORS[i % SLICE_COLORS.length] }]),
  ) satisfies ChartConfig
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Lead sources</CardTitle>
        <CardDescription>
          {total === 0 ? 'No leads yet.' : `${total} leads by where they came from.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <Empty>Connect a lead source to start receiving leads.</Empty>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <ChartContainer config={config} className="h-44 w-full">
              <PieChart accessibilityLayer>
                <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" />} />
                <Pie
                  data={[...sources]}
                  dataKey="count"
                  nameKey="name"
                  isAnimationActive={false}
                  innerRadius={48}
                  outerRadius={72}
                  strokeWidth={2}
                >
                  {sources.map((s, i) => (
                    <Cell key={s.name} fill={SLICE_COLORS[i % SLICE_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
            <ul className="flex w-full flex-col gap-1.5 text-sm">
              {sources.map((s, i) => (
                <li key={s.name} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={cn('size-2.5 shrink-0 rounded-full')}
                    style={{ backgroundColor: SLICE_COLORS[i % SLICE_COLORS.length] }}
                  />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {s.count} · {Math.round((s.count / total) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
