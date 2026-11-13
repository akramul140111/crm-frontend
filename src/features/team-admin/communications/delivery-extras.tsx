'use client'

import {
  CoinsIcon,
  MailCheckIcon,
  MailWarningIcon,
  MousePointerClickIcon,
  SendIcon,
  SplitIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDate, formatPercent } from '@/features/super-admin/communication/shared/format'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { emailEngagement, smsUsage } from '@/features/team-admin/communications/delivery-model'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import type { CrmModule } from '@/lib/crm-module'

function Facts({ items }: { items: ReadonlyArray<{ label: string; value: React.ReactNode }> }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{item.label}</dt>
          <dd className="font-medium break-words">
            {item.value || <span className="text-muted-foreground">Not set</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Above the text delivery log: the credits the texts used, and how texts are sent from this CRM. */
export function SmsDeliveryExtras({ crm }: { crm: CrmModule }) {
  const { data } = useCommunication(crm)
  const usage = useMemo(() => smsUsage(data), [data])
  const s = data.settings
  const average = usage.sent === 0 ? 0 : usage.segments / usage.sent
  return (
    <>
      <StatGrid>
        <StatCard
          label="Credits used"
          value={usage.credits}
          hint="One credit for each part of a text (estimate)"
          icon={CoinsIcon}
        />
        <StatCard label="Texts sent" value={usage.sent} hint="Sent or delivered" icon={SendIcon} />
        <StatCard
          label="Parts per text"
          value={average === 0 ? 'None' : average.toFixed(1)}
          hint={usage.longest > 1 ? `Longest text: ${usage.longest} parts` : 'Every text fits in one part'}
          icon={SplitIcon}
        />
        <StatCard
          label="Not sent"
          value={usage.notSent}
          hint="Failed or stopped before sending"
          icon={MailWarningIcon}
          valueClassName={usage.notSent > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>
      <Card>
        <CardHeader>
          <CardTitle>How texts are sent</CardTitle>
          <CardDescription>
            Credits are worked out from the length of each text: up to 160 characters is one part, longer
            texts are cut into parts of 153. The sample logs do not record them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Facts
            items={[
              { label: 'Sender number', value: s.smsSenderNumber },
              { label: 'Sender name', value: s.senderName },
              {
                label: 'Texts per contact each week',
                value: `${s.frequencyCaps.smsPerContactPerWeek} at most`,
              },
              { label: 'Stop words', value: s.unsubscribe.optOutKeywords.join(', ') },
              { label: 'Stop words are honoured', value: s.unsubscribe.honorKeywords ? 'Yes' : 'No' },
              { label: 'Reply to a stop word', value: s.unsubscribe.confirmationReply },
              {
                label: 'Calling and texting hours',
                value: `${s.businessHours.start} to ${s.businessHours.end} (${s.businessHours.timezone})`,
              },
              { label: 'Text and email history kept', value: `${s.retention.messagesMonths} months` },
              { label: 'Delivery logs kept', value: `${s.retention.deliveryLogsMonths} months` },
            ]}
          />
        </CardContent>
      </Card>
    </>
  )
}

/** Above the email delivery log: opens, clicks and bounces, how email is sent, and the addresses that are suppressed. */
export function EmailDeliveryExtras({ crm }: { crm: CrmModule }) {
  const { data, contactName } = useCommunication(crm)
  const engagement = useMemo(() => emailEngagement(data.deliveryLogs), [data.deliveryLogs])
  const s = data.settings
  const providers = [
    ...new Set(
      data.deliveryLogs.filter((l) => l.channel === 'EMAIL' && l.provider).map((l) => l.provider as string),
    ),
  ]
  const suppressed = data.suppressions
  return (
    <>
      <StatGrid>
        <StatCard
          label="Opened"
          value={engagement.opened}
          hint={
            engagement.openRate === null
              ? 'No email delivered yet'
              : `${formatPercent(engagement.openRate)} of delivered (mock)`
          }
          icon={MailCheckIcon}
        />
        <StatCard
          label="Clicked"
          value={engagement.clicked}
          hint={
            engagement.clickRate === null
              ? 'No email delivered yet'
              : `${formatPercent(engagement.clickRate)} of delivered (mock)`
          }
          icon={MousePointerClickIcon}
        />
        <StatCard
          label="Hard bounces"
          value={engagement.hardBounces}
          hint="The address does not exist"
          icon={MailWarningIcon}
          valueClassName={engagement.hardBounces > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Soft bounces"
          value={engagement.softBounces}
          hint="Mailbox full or server busy"
          icon={MailWarningIcon}
          valueClassName={engagement.softBounces > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>
      <Card>
        <CardHeader>
          <CardTitle>How email is sent</CardTitle>
          <CardDescription>
            Opens and clicks are sample data: no mail provider is connected, so none was tracked.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <Facts
            items={[
              { label: 'From address', value: s.fromEmail },
              { label: 'Reply-to address', value: s.replyToEmail },
              { label: 'Sender name', value: s.senderName },
              { label: 'Provider', value: providers.map(humanize).join(', ') },
              {
                label: 'Emails per contact each week',
                value: `${s.frequencyCaps.emailPerContactPerWeek} at most`,
              },
              {
                label: 'Unsubscribed addresses are suppressed',
                value: s.unsubscribe.addEmailsToSuppression ? 'Yes' : 'No',
              },
              { label: 'Unsubscribe footer', value: s.unsubscribe.footerText },
              { label: 'Signature', value: s.signature },
              { label: 'Delivery logs kept', value: `${s.retention.deliveryLogsMonths} months` },
            ]}
          />
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">
              Suppressed addresses{' '}
              <Badge variant="secondary">
                {suppressed.filter((x) => x.status === 'ACTIVE').length} active
              </Badge>
            </h3>
            {suppressed.length === 0 ? (
              <p className="text-muted-foreground text-sm">No address is suppressed.</p>
            ) : (
              <Table aria-label="Suppressed addresses">
                <TableHeader>
                  <TableRow>
                    {['Contact', 'Address', 'Reason', 'Added', 'Status'].map((h) => (
                      <TableHead key={h} className="text-xs tracking-wide uppercase">
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppressed.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell className="font-medium">{contactName(x.contactId)}</TableCell>
                      <TableCell className="break-all">{x.email}</TableCell>
                      <TableCell>{humanize(x.reason)}</TableCell>
                      <TableCell>{formatDate(x.addedAt)}</TableCell>
                      <TableCell>{x.status === 'ACTIVE' ? 'Suppressed' : 'Removed'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
            Settings last updated by {staffName(s.updatedByUserId)}.
          </p>
        </CardContent>
      </Card>
    </>
  )
}
