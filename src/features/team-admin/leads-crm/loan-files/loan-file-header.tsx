import { ArrowLeftIcon, CheckIcon, MailIcon, PhoneIcon, UserRoundIcon } from 'lucide-react'
import Link from 'next/link'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  MOCK_NOW,
  formatDate,
  humanize,
  initials,
} from '@/features/super-admin/platform-control/shared/format'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import {
  LOAN_STEPS,
  STEP_LABEL,
  STOPPED_STATUSES,
  statusLabel,
  type LoanFileRow,
} from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { usd } from '@/features/team-admin/people/users/format'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'

const DAY = 24 * 3600 * 1000

export const statusTone = (status: string): StatusTone =>
  status === 'CLOSED' || status === 'CLEAR_TO_CLOSE'
    ? 'success'
    : STOPPED_STATUSES.has(status)
      ? 'neutral'
      : 'info'

/** How far the expected closing is, in words: "in 12 days", "3 days ago", "today". Null when there is no date. */
export function closingIn(iso: string | null, now = MOCK_NOW): string | null {
  if (!iso) return null
  const days = Math.round((Date.parse(iso) - now) / DAY)
  if (Number.isNaN(days)) return null
  if (days === 0) return 'today'
  const n = Math.abs(days)
  return `${days > 0 ? 'in ' : ''}${n} ${n === 1 ? 'day' : 'days'}${days < 0 ? ' ago' : ''}`
}

function Kpi({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3" data-slot="loan-kpi">
      <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
      <dd className="text-xl leading-tight font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-muted-foreground text-xs">{note}</dd>}
    </div>
  )
}

/**
 * The top of a loan file's page: who the borrower is, the file number and status, the way back and to the lead, and the
 * figures a loan team looks at first (amount, rate, LTV, DTI, credit score and when it closes).
 */
export function LoanFileHero({
  file,
  lead,
  crm,
  loan,
  action,
}: {
  /** What can be done to the file, such as editing it, for a person who may. */
  action?: React.ReactNode
  file: LoanFileRow
  lead: LeadRecord | null
  crm: CrmModule
  loan: {
    losSystem: string | null
    losLoanNumber: string | null
    interestRatePercent: number | null
    rateType: string | null
    ltv: number | null
    cltv: number | null
    backEndDti: number | null
    frontEndDti: number | null
    qualifyingCreditScore: number | null
    applicationDate: string | null
  }
}) {
  const closing = file.closedAt
    ? { label: 'Closed', value: formatDate(file.closedAt), note: closingIn(file.closedAt) }
    : {
        label: 'Expected closing',
        value: file.expectedClosing ? formatDate(file.expectedClosing) : 'Not set',
        note: file.active ? closingIn(file.expectedClosing) : null,
      }
  return (
    <Card className="overflow-hidden py-0" data-slot="loan-hero">
      <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <Avatar className="size-14">
            <AvatarFallback className="bg-primary text-primary-foreground text-lg font-semibold">
              {initials(file.borrower)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-col gap-0.5">
              <h1 className="text-2xl leading-tight font-semibold break-words">{file.borrower}</h1>
              <p className="text-muted-foreground text-sm">
                Loan file <span className="text-foreground font-medium">{file.loanNumber}</span>
                {loan.losSystem ? ` · ${loan.losSystem} ${loan.losLoanNumber ?? ''}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={statusTone(file.status)}>{statusLabel(file.status)}</StatusBadge>
              <Badge variant="outline">{humanize(file.purpose)}</Badge>
              <Badge variant="outline">{humanize(file.loanType)}</Badge>
              <Badge variant="secondary">
                Step {file.milestoneNumber} of 7: {file.milestone}
              </Badge>
            </div>
            {lead && (lead.email || lead.phone) && (
              <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                {lead.email && (
                  <a
                    className="hover:text-foreground inline-flex items-center gap-1.5"
                    href={`mailto:${lead.email}`}
                  >
                    <MailIcon aria-hidden className="size-3.5" />
                    {lead.email}
                  </a>
                )}
                {lead.phone && (
                  <a
                    className="hover:text-foreground inline-flex items-center gap-1.5"
                    href={`tel:${lead.phone}`}
                  >
                    <PhoneIcon aria-hidden className="size-3.5" />
                    {lead.phone}
                  </a>
                )}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {action}
          <Link
            href={crmPath(crm, '/team-admin/loan-files')}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to loan files
          </Link>
          {lead && (
            <Link
              href={leadHref(crm, lead.id)}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <UserRoundIcon data-icon="inline-start" aria-hidden />
              Open lead
            </Link>
          )}
        </div>
      </div>
      <dl
        className="divide-border grid grid-cols-2 divide-x divide-y sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-6"
        aria-label="Loan figures"
      >
        <Kpi label="Loan amount" value={usd(file.amount)} />
        <Kpi
          label="Interest rate"
          value={loan.interestRatePercent == null ? 'Not set' : `${loan.interestRatePercent}%`}
          note={loan.rateType ? `${humanize(loan.rateType)} · illustrative` : undefined}
        />
        <Kpi
          label="LTV"
          value={loan.ltv == null ? 'Not set' : `${loan.ltv}%`}
          note={loan.cltv != null && loan.cltv !== loan.ltv ? `CLTV ${loan.cltv}%` : undefined}
        />
        <Kpi
          label="DTI"
          value={loan.backEndDti == null ? 'Not set' : `${loan.backEndDti}%`}
          note={loan.frontEndDti == null ? undefined : `Front end ${loan.frontEndDti}%`}
        />
        <Kpi
          label="Credit score"
          value={loan.qualifyingCreditScore ?? 'Not set'}
          note="Lowest of the borrowers"
        />
        <Kpi label={closing.label} value={closing.value} note={closing.note} />
      </dl>
    </Card>
  )
}

/**
 * The steps a loan file moves through as a row: the ones done, the one it is at and the ones to come. A file that stopped
 * (withdrawn, denied, suspended) is not on the line, so it says so instead.
 */
export function LoanFileStepper({ file, stoppedAt }: { file: LoanFileRow; stoppedAt: string | null }) {
  const index = LOAN_STEPS.indexOf(file.status as (typeof LOAN_STEPS)[number])
  const stopped = STOPPED_STATUSES.has(file.status)
  return (
    <div className="flex flex-col gap-3">
      {stopped && (
        <Alert>
          <AlertDescription>
            This file is {statusLabel(file.status).toLowerCase()}
            {stoppedAt ? ` since ${formatDate(stoppedAt)}` : ''}, so it is not moving through the steps.
          </AlertDescription>
        </Alert>
      )}
      <Card className="py-0">
        <ol
          aria-label="Loan progress"
          className="grid grid-cols-2 gap-px sm:grid-cols-4 lg:grid-cols-8"
          data-slot="loan-stepper"
        >
          {LOAN_STEPS.map((step, i) => {
            const done = !stopped && i < index
            const current = !stopped && i === index
            return (
              <li
                key={step}
                aria-current={current ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-2 px-3 py-3 text-xs font-medium',
                  current && 'bg-primary/10 text-foreground',
                  done && 'text-foreground',
                  !done && !current && 'text-muted-foreground',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'grid size-6 shrink-0 place-items-center rounded-full border text-xs tabular-nums',
                    done && 'bg-success text-primary-foreground border-transparent',
                    current && 'bg-primary text-primary-foreground border-transparent',
                  )}
                >
                  {done ? <CheckIcon className="size-3.5" /> : i + 1}
                </span>
                <span className="min-w-0 leading-tight">
                  {STEP_LABEL[step]}
                  {done && <span className="sr-only"> (done)</span>}
                  {current && <span className="sr-only"> (current step)</span>}
                </span>
              </li>
            )
          })}
        </ol>
      </Card>
    </div>
  )
}
