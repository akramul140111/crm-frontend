'use client'

import { ClockIcon, GaugeIcon } from 'lucide-react'
import Link from 'next/link'
import { PageHeader } from '@/components/admin/page-header'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDateTime } from '@/features/super-admin/communication/shared/format'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { communicationsCrumbs } from '@/features/team-admin/communications/communication-scope'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { useAppSelector } from '@/redux/hooks'
import { selectCallRules } from '@/redux/team-admin/call-rules-slice'

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

/**
 * The second tab of the Calls page: when a call or text may go out and how often one contact may be reached, as the
 * organization set them. They are changed in Communication Settings, not here.
 */
export function CallsSettings({ people }: { people: TenantPeople }) {
  const rules = useAppSelector((state) => selectCallRules(state, people.tenantId))
  const canEdit = people.can('call_window_rule:update')
  const settings = `${crmPath(people.crm, '/team-admin/communication-settings')}?view=windows`
  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Call settings"
        description="When a call or text may go out, read on the contact's own clock, and how often one contact may be reached. A dialing session checks every call against them."
        crumbs={communicationsCrumbs(people.crm, 'Calls')}
        badge={<CrmBadge crm={people.crm} />}
        actions={
          canEdit && (
            <Link href={settings} className={buttonVariants({ variant: 'outline' })}>
              Change call windows
            </Link>
          )
        }
      />
      {!rules ? (
        <p className="text-muted-foreground text-sm">This organization has no call settings on record.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2">
                <ClockIcon aria-hidden className="text-primary size-5" />
                Call window
              </CardTitle>
              <CardDescription>
                Calls and texts go out only between these hours, on the clock of the contact.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4" aria-label="Call window">
                <Fact label="From" value={rules.callWindow.start} />
                <Fact label="Until" value={rules.callWindow.end} />
                <Fact
                  label="Weekends"
                  value={
                    <Badge variant="secondary">
                      {rules.callWindow.weekendsAllowed ? 'Allowed' : 'Not allowed'}
                    </Badge>
                  }
                />
                <Fact
                  label="Read on"
                  value={<span className="text-sm font-medium">The contact&apos;s time zone</span>}
                />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2">
                <GaugeIcon aria-hidden className="text-primary size-5" />
                Frequency limits
              </CardTitle>
              <CardDescription>
                The most one contact may be reached, counted over a rolling window.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-3 gap-4" aria-label="Frequency limits">
                <Fact label="Texts a week" value={rules.frequencyCaps.smsPerContactPerWeek} />
                <Fact label="Emails a week" value={rules.frequencyCaps.emailPerContactPerWeek} />
                <Fact label="AI calls a month" value={rules.frequencyCaps.aiVoiceCallsPerContactPerMonth} />
              </dl>
            </CardContent>
          </Card>
          <p className="text-muted-foreground text-sm lg:col-span-2">
            Last changed by {staffName(rules.updatedByUserId)} on {formatDateTime(rules.updatedAt)}.
            {canEdit ? '' : ' Your role can read these settings but not change them.'}
          </p>
        </div>
      )}
    </div>
  )
}
