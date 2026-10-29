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
import { OUTCOME_LABEL } from '@/features/super-admin/platform-control/call-routing/routing'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { RoutingEvent, RoutingOutcome, RoutingRule } from '@/mocks/platform-control/types'

const TONE: Record<RoutingOutcome, StatusTone> = {
  ANSWERED: 'success',
  ESCALATED: 'warning',
  VOICEMAIL: 'neutral',
  ABANDONED: 'danger',
}

/** The latest calls routed in the CRM, newest first. */
export function RoutingActivity({
  events,
  rules,
  limit = 8,
}: {
  events: readonly RoutingEvent[]
  rules: readonly RoutingRule[]
  limit?: number
}) {
  const names = new Map(rules.map((rule) => [rule.id, rule.name]))
  const rows = [...events].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, limit)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent routing activity</CardTitle>
        <CardDescription>
          The latest calls and where each one went. Sample records: no calls are made.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">No calls have been routed yet.</p>
        ) : (
          <Table>
            <TableCaption className="sr-only">Recent call routing activity</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Rule</TableHead>
                <TableHead className="hidden sm:table-cell">Caller</TableHead>
                <TableHead className="hidden md:table-cell">Answered by</TableHead>
                <TableHead className="hidden sm:table-cell">Wait</TableHead>
                <TableHead>Outcome</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((event) => (
                <TableRow key={event.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(event.occurredAt)}</TableCell>
                  <TableCell>{names.get(event.ruleId) ?? event.ruleId}</TableCell>
                  <TableCell className="hidden font-mono text-xs sm:table-cell">{event.caller}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {event.routedToUserId ? userName(event.routedToUserId) : 'Nobody'}
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{event.waitSeconds} sec</TableCell>
                  <TableCell>
                    <StatusBadge tone={TONE[event.outcome]}>{OUTCOME_LABEL[event.outcome]}</StatusBadge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
