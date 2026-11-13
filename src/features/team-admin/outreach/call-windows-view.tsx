'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { ClockIcon, GlobeIcon, SaveIcon, Undo2Icon, UsersIcon } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { SwitchField, TextField } from '@/components/admin/form-fields'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDateTime } from '@/features/super-admin/communication/shared/format'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { communicationsCrumbs } from '@/features/team-admin/communications/communication-scope'
import {
  WINDOW_LABEL,
  callRulesSchema,
  localClock,
  rulesToForm,
  windowState,
  type CallRulesInput,
  type CallRulesValues,
  type WindowState,
} from '@/features/team-admin/outreach/call-rules-model'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { communicationNow, communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { callRulesSaved, selectCallRules } from '@/redux/team-admin/call-rules-slice'

const DAY = 86_400_000
const TONE: Record<WindowState, StatusTone> = {
  OPEN: 'success',
  OUTSIDE_HOURS: 'warning',
  WEEKEND: 'neutral',
}

/**
 * The call window and the frequency caps of the organization: when a call or text may go out (read on the contact's own
 * clock) and how many texts, emails and AI calls one contact may get. Beside the form, who can be reached right now and how
 * close each contact is to the caps. Nothing is enforced outside this prototype.
 */
export function CallWindowsView({ people }: { people: TenantPeople }) {
  const dispatch = useAppDispatch()
  const rules = useAppSelector((state) => selectCallRules(state, people.tenantId))
  const { data } = useCommunication(people.crm)
  const canEdit = people.can('call_window_rule:update')
  const form = useForm<CallRulesInput, unknown, CallRulesValues>({
    resolver: zodResolver(callRulesSchema),
    defaultValues: rules ? rulesToForm(rules) : undefined,
  })
  const { isDirty } = form.formState

  useEffect(() => {
    if (rules) form.reset(rulesToForm(rules))
    // The form starts from the saved rules and is reset only when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules])

  const now = communicationNow()
  const rows = useMemo(() => {
    if (!rules) return []
    const conversationContact = new Map(data.conversations.map((c) => [c.id, c.contactId]))
    const since = now - 7 * DAY
    return data.contacts.map((contact) => {
      const sent = (channel: 'SMS' | 'EMAIL') =>
        data.messages.filter(
          (m) =>
            m.direction === 'OUTBOUND' &&
            (m.status === 'SENT' || m.status === 'DELIVERED') &&
            Date.parse(m.at) >= since &&
            conversationContact.get(m.conversationId) === contact.id &&
            data.conversations.find((c) => c.id === m.conversationId)?.channel === channel,
        ).length
      return {
        contact,
        clock: localClock(contact.timezone, now),
        state: windowState(rules.callWindow, contact.timezone, now),
        texts: sent('SMS'),
        emails: sent('EMAIL'),
      }
    })
  }, [data, rules, now])

  if (!rules) return null
  const open = rows.filter((r) => r.state === 'OPEN').length
  const atCap = rows.filter(
    (r) =>
      r.texts >= rules.frequencyCaps.smsPerContactPerWeek ||
      r.emails >= rules.frequencyCaps.emailPerContactPerWeek,
  ).length

  const save = (values: CallRulesValues) => {
    dispatch(
      callRulesSaved({
        tenantId: people.tenantId,
        callWindow: {
          start: values.start,
          end: values.end,
          basis: rules.callWindow.basis,
          weekendsAllowed: values.weekendsAllowed,
        },
        frequencyCaps: {
          ...rules.frequencyCaps,
          smsPerContactPerWeek: values.smsPerContactPerWeek,
          emailPerContactPerWeek: values.emailPerContactPerWeek,
          aiVoiceCallsPerContactPerMonth: values.aiVoiceCallsPerContactPerMonth,
        },
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      'Call window and caps saved',
      'Saved in this session only. Nothing is enforced outside this prototype.',
    )
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Call windows & frequency caps"
        description="When calls and texts may go out, read on each contact's own clock, and how often one contact may be reached. They guard every sequence, campaign and message of your organization."
        crumbs={communicationsCrumbs(people.crm, 'Call windows & frequency caps').map((c) =>
          c.label === 'Communications' ? { label: 'Outreach & Compliance' } : c,
        )}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      <StatGrid>
        <StatCard
          label="Call window"
          value={`${rules.callWindow.start} - ${rules.callWindow.end}`}
          hint={rules.callWindow.weekendsAllowed ? 'Every day' : 'Weekdays only'}
          valueClassName="text-xl whitespace-nowrap"
          icon={ClockIcon}
        />
        <StatCard
          label="Reachable now"
          value={`${open} of ${rows.length}`}
          hint="Contacts inside the window"
          icon={UsersIcon}
        />
        <StatCard
          label="Texts per contact"
          value={`${rules.frequencyCaps.smsPerContactPerWeek} a week`}
          hint={`Emails: ${rules.frequencyCaps.emailPerContactPerWeek} a week`}
          icon={GlobeIcon}
        />
        <StatCard
          label="At a cap"
          value={atCap}
          hint="Contacts that cannot get more this week"
          icon={UsersIcon}
          valueClassName={atCap > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <form
        onSubmit={form.handleSubmit(save)}
        noValidate
        aria-label="Call window and caps"
        className="flex flex-col gap-6"
      >
        {!canEdit && (
          <p className="text-muted-foreground bg-muted/50 rounded-lg border p-3 text-sm">
            Your role can read these rules but not change them.
          </p>
        )}
        <fieldset disabled={!canEdit} className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Call window</CardTitle>
              <CardDescription>
                Calls and texts are held outside these hours, in the time zone of the contact, not yours.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    control={form.control}
                    name="start"
                    label="Opens at"
                    description="24-hour time, such as 08:00"
                  />
                  <TextField
                    control={form.control}
                    name="end"
                    label="Closes at"
                    description="24-hour time, such as 20:00"
                  />
                </div>
                <SwitchField
                  control={form.control}
                  name="weekendsAllowed"
                  label="Allow Saturday and Sunday"
                  description="Off holds weekend calls and texts until Monday."
                />
                <p className="text-muted-foreground text-xs">
                  Read on the contact&apos;s own time zone. The sample data has this one basis.
                </p>
              </FieldGroup>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Frequency caps</CardTitle>
              <CardDescription>
                Counted over a rolling 7 days for texts and emails, and a month for AI calls.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <div className="grid gap-4 sm:grid-cols-3">
                  <TextField
                    control={form.control}
                    name="smsPerContactPerWeek"
                    label="Texts a week"
                    type="number"
                  />
                  <TextField
                    control={form.control}
                    name="emailPerContactPerWeek"
                    label="Emails a week"
                    type="number"
                  />
                  <TextField
                    control={form.control}
                    name="aiVoiceCallsPerContactPerMonth"
                    label="AI calls a month"
                    type="number"
                  />
                </div>
              </FieldGroup>
            </CardContent>
          </Card>
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground text-sm">
            {isDirty
              ? 'You have unsaved changes.'
              : `Last saved ${formatDateTime(rules.updatedAt)} by ${staffName(rules.updatedByUserId)}.`}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!isDirty || !canEdit}
              onClick={() => {
                form.reset(rulesToForm(rules))
                notify.info('Changes discarded', 'The form shows the saved rules again.')
              }}
            >
              <Undo2Icon data-icon="inline-start" aria-hidden />
              Discard changes
            </Button>
            <Button type="submit" disabled={!canEdit}>
              <SaveIcon data-icon="inline-start" aria-hidden />
              Save rules
            </Button>
          </div>
        </div>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>Who can be reached right now</CardTitle>
          <CardDescription>
            Each contact of your organization in this CRM, on their own clock, with the texts and emails they
            were sent in the last 7 days against the caps.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">No contacts in this CRM yet.</p>
          ) : (
            <Table aria-label="Contacts and the call window">
              <TableHeader>
                <TableRow>
                  {['Contact', 'Time zone', 'Their clock', 'Window', 'Texts (7 days)', 'Emails (7 days)'].map(
                    (h) => (
                      <TableHead key={h} className="text-xs tracking-wide uppercase">
                        {h}
                      </TableHead>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.contact.id}>
                    <TableCell className="font-medium">{r.contact.fullName}</TableCell>
                    <TableCell>{r.contact.timezone.replace('America/', '').replace('_', ' ')}</TableCell>
                    <TableCell className="tabular-nums">{r.clock.label}</TableCell>
                    <TableCell>
                      <StatusBadge tone={TONE[r.state]}>{WINDOW_LABEL[r.state]}</StatusBadge>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <span
                        className={
                          r.texts >= rules.frequencyCaps.smsPerContactPerWeek
                            ? 'text-warning font-medium'
                            : undefined
                        }
                      >
                        {r.texts} of {rules.frequencyCaps.smsPerContactPerWeek}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <span
                        className={
                          r.emails >= rules.frequencyCaps.emailPerContactPerWeek
                            ? 'text-warning font-medium'
                            : undefined
                        }
                      >
                        {r.emails} of {rules.frequencyCaps.emailPerContactPerWeek}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
