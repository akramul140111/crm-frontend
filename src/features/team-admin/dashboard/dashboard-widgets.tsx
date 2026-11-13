import {
  ArrowRightIcon,
  CalendarCheckIcon,
  CircleCheckIcon,
  HandshakeIcon,
  HouseIcon,
  BlocksIcon,
  CoinsIcon,
  KeyRoundIcon,
  PuzzleIcon,
  UserCheckIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { StatusBadge } from '@/components/admin/status-badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { initialsOf } from '@/features/auth/initials'
import type {
  ActivityItem,
  AttendanceToday,
  AttentionItem,
  StatusRow,
  TeamRow,
  Tone,
  UpcomingItem,
  CreditMeter,
  ModuleUse,
} from '@/features/team-admin/dashboard/dashboard-data'
import { formatMoney } from '@/features/team-admin/dashboard/dashboard-data'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { formatAgo, formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'

const TONE_FILL: Record<Tone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
  neutral: 'bg-primary',
}

/** A labelled bar. The numbers are always written beside it, so colour is never the only signal. */
function Meter({ pct, label, tone = 'neutral' }: { pct: number; label: string; tone?: Tone }) {
  const shown = Math.min(100, Math.max(0, pct))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown)}
      className="bg-muted h-2 w-full overflow-hidden rounded-full"
    >
      <div
        className={cn('h-full rounded-full transition-[width]', TONE_FILL[tone])}
        style={{ width: `${shown}%` }}
      />
    </div>
  )
}

/** The things that need a look today. Every row opens its page; a quiet day says so. */
export function AttentionPanel({ items, crm }: { items: readonly AttentionItem[]; crm: CrmModule }) {
  const open = items.filter((i) => i.count > 0)
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Needs your attention</CardTitle>
        <CardDescription>
          {open.length === 0
            ? 'Nothing is waiting on you.'
            : `${open.length} ${open.length === 1 ? 'thing' : 'things'} to look at today.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {open.length === 0 ? (
          <p className="text-success flex items-center gap-2 py-6 text-sm">
            <CircleCheckIcon className="size-5" aria-hidden />
            All clear. Tasks, escalations, billing and credits are in order.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {open.map((item) => (
              <li key={item.id}>
                <Link
                  href={crmPath(crm, item.href)}
                  className="hover:bg-muted focus-visible:ring-ring group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm outline-none focus-visible:ring-2"
                >
                  <span aria-hidden className={cn('size-2 shrink-0 rounded-full', TONE_FILL[item.tone])} />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  <Badge
                    variant={item.tone === 'danger' ? 'destructive' : 'secondary'}
                    className="tabular-nums"
                  >
                    {item.count}
                  </Badge>
                  <ArrowRightIcon
                    className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

/** Loan files by status (Mortgage) or listings by status (Realtor), with a bar sized against the largest. */
export function ProductPanel({
  title,
  rows,
  description,
}: {
  title: string
  rows: readonly StatusRow[]
  description: string
}) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  const total = rows.reduce((sum, r) => sum + r.count, 0)
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{total === 0 ? 'Nothing here yet.' : description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className={cn(row.count === 0 && 'text-muted-foreground')}>{row.label}</span>
                <span className="text-muted-foreground tabular-nums">
                  <span className="text-foreground font-medium">{row.count}</span>
                  {row.amount ? ` · ${formatMoney(row.amount)}` : ''}
                </span>
              </div>
              <Meter pct={(row.count / max) * 100} label={`${row.label}: ${row.count}`} tone="info" />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/** Each person's leads, conversions and tasks. */
export function TeamPanel({ rows }: { rows: readonly TeamRow[] }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Team at work</CardTitle>
        <CardDescription>Leads and tasks by person, busiest first.</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center text-sm">
            No one has leads or tasks assigned yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Converted</TableHead>
                <TableHead className="text-right">Open tasks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.userId}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback>{initialsOf(row.name)}</AvatarFallback>
                      </Avatar>
                      <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate font-medium">{row.name}</span>
                        <span className="text-muted-foreground truncate text-xs">{row.title}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.leads}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.converted}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.openTasks}
                    {row.overdueTasks > 0 && (
                      <StatusBadge tone="danger" className="ml-2">
                        {row.overdueTasks} overdue
                      </StatusBadge>
                    )}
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

const UPCOMING_ICON: Record<UpcomingItem['kind'], LucideIcon> = {
  appointment: CalendarCheckIcon,
  closing: HandshakeIcon,
  showing: KeyRoundIcon,
  'open-house': HouseIcon,
}

/** The next appointments, closings and showings, soonest first. */
export function UpcomingPanel({ items }: { items: readonly UpcomingItem[] }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Coming up</CardTitle>
        <CardDescription>Appointments and closings, soonest first.</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center text-sm">Nothing is scheduled.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => {
              const Icon = UPCOMING_ICON[item.kind]
              return (
                <li key={item.id} className="flex items-start gap-3">
                  <span className="bg-muted text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-sm font-medium">{item.title}</span>
                    <span className="text-muted-foreground truncate text-xs">{item.detail}</span>
                    <time dateTime={item.at} className="text-muted-foreground text-xs">
                      {formatDateTime(item.at)}
                    </time>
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

/** The latest things that happened to the account's leads. */
export function ActivityPanel({ items }: { items: readonly ActivityItem[] }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>The latest changes on your leads.</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center text-sm">No activity yet.</p>
        ) : (
          <ol className="border-border relative ml-1.5 flex flex-col gap-4 border-l pl-5">
            {items.map((item) => (
              <li key={item.id} className="relative flex flex-col leading-tight">
                <span
                  aria-hidden
                  className="bg-primary ring-card absolute top-1 -left-[1.6rem] size-2.5 rounded-full ring-4"
                />
                <span className="text-sm">{item.summary}</span>
                <span className="text-muted-foreground text-xs">
                  {item.actor} · {formatAgo(item.at)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

const NUMBER = new Intl.NumberFormat('en-US')

/**
 * The three credit wallets as cards: AI credits, SMS credits and voice call credits. Each gives what the period holds (the
 * plan's allowance plus what was bought), what has been used, what is left or how far over it is, and a bar. The numbers are
 * written out, so colour is never the only signal.
 */
export function CreditCards({ credits }: { credits: readonly CreditMeter[] }) {
  return (
    <section aria-label="Credits" className="grid gap-4 *:min-w-0 md:grid-cols-3">
      {credits.map((c) => (
        <Card key={c.id} data-slot="credit-card" data-tone={c.tone}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CoinsIcon className="text-primary size-4" aria-hidden />
              {c.label}
            </CardTitle>
            <CardDescription>This period, in {c.unit}.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-2xl leading-none font-semibold tabular-nums">
              {NUMBER.format(c.used)}
              <span className="text-muted-foreground text-sm font-normal">
                {' '}
                of {NUMBER.format(c.total)} used
              </span>
            </p>
            <Meter pct={c.usedPct} label={`${c.label} used`} tone={c.tone} />
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground tabular-nums">{Math.round(c.usedPct)}% used</span>
              <StatusBadge tone={c.tone}>{c.balanceText}</StatusBadge>
            </div>
          </CardContent>
        </Card>
      ))}
    </section>
  )
}

const MODULE_TONE: Record<ModuleUse['status'], Tone> = {
  Active: 'success',
  Trial: 'info',
  'Read only': 'warning',
}

/** The add-ons or the optional modules the organization uses, with how each is on and any cap on its use. */
export function ModulesPanel({
  title,
  description,
  modules,
  kind,
}: {
  title: string
  description: string
  modules: readonly ModuleUse[]
  kind: 'add-on' | 'optional'
}) {
  const Icon = kind === 'add-on' ? PuzzleIcon : BlocksIcon
  return (
    <Card data-slot="modules-panel" data-kind={kind}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="text-primary size-4" aria-hidden />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-3">
          {modules.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-medium">{m.name}</span>
                <span className="text-muted-foreground text-xs">
                  {m.source}
                  {m.cap ? ` · ${m.cap}` : ''}
                </span>
              </div>
              <StatusBadge tone={MODULE_TONE[m.status]}>{m.status}</StatusBadge>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/** Seats and today's attendance: how full the team is and who is in. */
export function UsagePanel({
  seats,
  attendance,
  showSeats,
  showAttendance,
}: {
  seats: { used: number; limit: number }
  attendance: AttendanceToday | null
  showSeats: boolean
  showAttendance: boolean
}) {
  const seatPct = seats.limit > 0 ? (seats.used / seats.limit) * 100 : 0
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Seats and team today</CardTitle>
        <CardDescription>How full the plan is and who is in.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {showSeats && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>Team seats</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {seats.used} of {seats.limit} in use
              </span>
            </div>
            <Meter pct={seatPct} label="Team seats in use" tone={seatPct >= 90 ? 'warning' : 'neutral'} />
          </div>
        )}
        {showAttendance && attendance && (
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-sm">
              <UserCheckIcon className="text-primary size-4" aria-hidden />
              Attendance, {formatDate(`${attendance.date}T00:00:00Z`)}
            </p>
            <div className="flex flex-wrap gap-2">
              <StatusBadge tone="success">{attendance.present} in</StatusBadge>
              <StatusBadge tone="warning">{attendance.late} late</StatusBadge>
              <StatusBadge tone="info">{attendance.onLeave} on leave</StatusBadge>
              <StatusBadge tone="danger">{attendance.absent} absent</StatusBadge>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
