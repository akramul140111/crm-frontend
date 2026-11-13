'use client'

import { MailIcon, MessageSquareIcon, PhoneCallIcon, PhoneIcon } from 'lucide-react'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { MOCK_NOW, humanize, initials } from '@/features/super-admin/platform-control/shared/format'
import type { LeadDetail } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import { flagLabel, LeadStatusBadge, TemperatureBadge } from '@/features/team-admin/leads-crm/leads/leads-ui'
import { sourceCategoryLabel } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'
import { useAppDispatch } from '@/redux/hooks'
import { followUpScheduled } from '@/redux/team-admin/leads-slice'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  )
}

/**
 * Who the lead is, what they want, and four ways to reach them. A way to reach them is off when the contact has no
 * working number or address, is on the do-not-call list, or has not given permission: the reason is shown.
 */
export function LeadDetailHeader({
  lead,
  scope,
  detail,
}: {
  lead: LeadRecord
  scope: TenantLeads
  detail: LeadDetail
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const agent = people.users.find((u) => u.id === lead.primaryAgentUserId)
  const source = scope.sources.find((s) => s.id === lead.sourceId)
  const flags = scope.flags.filter((f) => f.leadId === lead.id && f.status === 'OPEN')
  const canUpdate = people.can('lead:update')
  const { CALL, SMS, EMAIL } = detail.channels
  const amount = detail.mortgage?.loan.loanAmount ?? lead.estimatedValue
  const blocked = [
    !CALL.allowed && `Call: ${CALL.reason}`,
    !SMS.allowed && `Text: ${SMS.reason}`,
    !EMAIL.allowed && `Email: ${EMAIL.reason}`,
  ].filter((x): x is string => Boolean(x))

  return (
    <Card data-slot="lead-header">
      <CardContent className="flex flex-col gap-5 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <Avatar className="size-16">
              <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">
                {initials(lead.contactName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1>{lead.contactName}</h1>
                <TemperatureBadge temperature={lead.temperature} />
                <LeadStatusBadge status={lead.status} />
                {flags.map((f) => (
                  <StatusBadge key={f.id} tone="warning">
                    {flagLabel(f.flagType)}
                  </StatusBadge>
                ))}
              </div>
              <p className="text-muted-foreground text-sm">
                {humanize(lead.leadType)} · {humanize(lead.intent)}
                {amount != null &&
                  ` · ${lead.vertical === 'MORTGAGE' ? 'Loan amount requested' : 'Estimated value'}: ${usd(amount)}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Reach this lead">
            {SMS.allowed && lead.phone ? (
              <a className={buttonVariants({ variant: 'secondary', size: 'sm' })} href={`sms:${lead.phone}`}>
                <MessageSquareIcon data-icon="inline-start" aria-hidden />
                SMS
              </a>
            ) : (
              <Button variant="secondary" size="sm" disabled title={SMS.reason ?? undefined}>
                <MessageSquareIcon data-icon="inline-start" aria-hidden />
                SMS
              </Button>
            )}
            {EMAIL.allowed && lead.email ? (
              <a
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                href={`mailto:${lead.email}`}
              >
                <MailIcon data-icon="inline-start" aria-hidden />
                Email
              </a>
            ) : (
              <Button variant="secondary" size="sm" disabled title={EMAIL.reason ?? undefined}>
                <MailIcon data-icon="inline-start" aria-hidden />
                Email
              </Button>
            )}
            {CALL.allowed && lead.phone ? (
              <a className={buttonVariants({ size: 'sm' })} href={`tel:${lead.phone}`}>
                <PhoneIcon data-icon="inline-start" aria-hidden />
                Call now
              </a>
            ) : (
              <Button size="sm" disabled title={CALL.reason ?? undefined}>
                <PhoneIcon data-icon="inline-start" aria-hidden />
                Call now
              </Button>
            )}
            <Button
              size="sm"
              disabled={!CALL.allowed || !canUpdate}
              title={CALL.reason ?? undefined}
              onClick={() => {
                dispatch(
                  followUpScheduled({
                    leadId: lead.id,
                    at: new Date(MOCK_NOW + 5 * 60_000).toISOString(),
                    byUserId: people.actorId,
                  }),
                )
                notify.success('Call set', `${lead.contactName} is due a call in 5 minutes.`)
              }}
            >
              <PhoneCallIcon data-icon="inline-start" aria-hidden />
              Call in 5 min
            </Button>
          </div>
        </div>
        {blocked.length > 0 && (
          <p className="text-muted-foreground text-xs" data-slot="blocked-channels">
            Not available: {blocked.join(' · ')}.
          </p>
        )}
        <dl className="grid gap-x-6 gap-y-3 border-t pt-4 sm:grid-cols-2 2xl:grid-cols-4">
          <Field label="Email address">
            {lead.email ?? <span className="text-muted-foreground font-normal">None</span>}
          </Field>
          <Field label="Phone number">
            {lead.phone ?? <span className="text-muted-foreground font-normal">None</span>}
          </Field>
          <Field label="Lead source">
            {source ? `${source.name} (${sourceCategoryLabel(source.category)})` : 'Unknown source'}
          </Field>
          <Field label="Assigned agent">
            {agent ? fullName(agent) : <span className="text-destructive">Unassigned</span>}
          </Field>
        </dl>
      </CardContent>
    </Card>
  )
}
