'use client'

import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import type { LoginPoint, OverviewData } from '@/features/super-admin/platform-control/overview/overview'

const LOGINS_CONFIG = { logins: { label: 'Sign-ins', color: 'var(--chart-3)' } } satisfies ChartConfig
const ROLES_CONFIG = { count: { label: 'Users', color: 'var(--chart-2)' } } satisfies ChartConfig

/** Sign-ins over the chosen range: per day up to 30 days, per week beyond that. */
export function LoginsChart({ series, rangeDays }: { series: readonly LoginPoint[]; rangeDays: number }) {
  const total = series.reduce((sum, point) => sum + point.logins, 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-ins</CardTitle>
        <CardDescription>
          {total === 0
            ? `No sign-ins in the last ${rangeDays} days.`
            : `${total} sign-ins in the last ${rangeDays} days, ${rangeDays > 30 ? 'per week' : 'per day'}.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={LOGINS_CONFIG} className="h-56 w-full">
          <LineChart accessibilityLayer data={[...series]} margin={{ left: -16, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
            <Line type="monotone" dataKey="logins" stroke="var(--color-logins)" strokeWidth={2} dot={false} />
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

/** How many users hold each role in this CRM. */
export function RolesChart({ byRole }: { byRole: OverviewData['users']['byRole'] }) {
  const data = byRole.slice(0, 6)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Users by role</CardTitle>
        <CardDescription>The roles with the most users who can work in this CRM.</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">No users in this CRM yet.</p>
        ) : (
          <ChartContainer config={ROLES_CONFIG} className="h-56 w-full">
            <BarChart accessibilityLayer data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="role"
                type="category"
                width={130}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: string) => (value.length > 18 ? `${value.slice(0, 17)}…` : value)}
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
