'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import {
  violationsPerHour,
  utilizationPct,
} from '@/features/super-admin/platform-control/rate-limits/metrics'
import type { RateLimitEvent, RateLimitPolicy } from '@/mocks/platform-control/types'

const UTILIZATION_CONFIG = {
  utilization: { label: 'Utilization (%)', color: 'var(--chart-3)' },
} satisfies ChartConfig
const VIOLATIONS_CONFIG = {
  violations: { label: 'Violations', color: 'var(--chart-4)' },
} satisfies ChartConfig

/** The five fullest active policies, as a bar chart of how full their current window is. */
export function UtilizationChart({ policies }: { policies: readonly RateLimitPolicy[] }) {
  const data = policies
    .filter((policy) => policy.status === 'ACTIVE')
    .map((policy) => ({ name: policy.name, utilization: Math.round(utilizationPct(policy)) }))
    .sort((a, b) => b.utilization - a.utilization)
    .slice(0, 5)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Current utilization</CardTitle>
        <CardDescription>
          The five active policies closest to their limit in the current window.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">No active policies to chart.</p>
        ) : (
          <ChartContainer config={UTILIZATION_CONFIG} className="h-60 w-full">
            <BarChart accessibilityLayer data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="name"
                type="category"
                width={140}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: string) => (value.length > 20 ? `${value.slice(0, 19)}…` : value)}
              />
              <XAxis type="number" domain={[0, 100]} tickFormatter={(value: number) => `${value}%`} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
              <Bar dataKey="utilization" fill="var(--color-utilization)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}

/** Blocked and throttled requests per hour over the last 24 hours. */
export function ViolationsChart({ events }: { events: readonly RateLimitEvent[] }) {
  const data = violationsPerHour(events)
  const total = data.reduce((sum, bucket) => sum + bucket.violations, 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Violations in the last 24 hours</CardTitle>
        <CardDescription>
          {total === 0
            ? 'No requests were blocked or slowed down.'
            : `${total} requests were blocked or slowed down.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={VIOLATIONS_CONFIG} className="h-60 w-full">
          <BarChart accessibilityLayer data={data} margin={{ left: -16, right: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={3} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
            <Bar dataKey="violations" fill="var(--color-violations)" radius={3} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
