import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { RateLimitAction, RateLimitEvent, RateLimitPolicy } from '@/mocks/platform-control/types'

const TONE: Record<RateLimitAction, StatusTone> = {
  BLOCKED: 'danger',
  THROTTLED: 'warning',
  WARNED: 'neutral',
}

/** The latest rate-limit events of the CRM, newest first. */
export function RecentEvents({
  events,
  policies,
  limit = 8,
}: {
  events: readonly RateLimitEvent[]
  policies: readonly RateLimitPolicy[]
  limit?: number
}) {
  const names = new Map(policies.map((policy) => [policy.id, policy.name]))
  const rows = [...events].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, limit)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent limit events</CardTitle>
        <CardDescription>
          Requests that hit a limit. Blocked and throttled ones count as violations.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">No events yet.</p>
        ) : (
          <Table>
            <TableCaption className="sr-only">Recent rate-limit events</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Policy</TableHead>
                <TableHead className="hidden md:table-cell">Tenant</TableHead>
                <TableHead className="hidden sm:table-cell">Requests</TableHead>
                <TableHead>Action</TableHead>
                <TableHead className="hidden lg:table-cell">Client IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((event) => (
                <TableRow key={event.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(event.occurredAt)}</TableCell>
                  <TableCell>{names.get(event.policyId) ?? event.policyId}</TableCell>
                  <TableCell className="hidden md:table-cell">{tenantName(event.tenantId)}</TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">
                    {event.observed} of {event.limit}
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={TONE[event.action]}>{humanize(event.action)}</StatusBadge>
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs lg:table-cell">{event.clientIp}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
