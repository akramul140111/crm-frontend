'use client'

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MicOffIcon,
  PauseIcon,
  PhoneCallIcon,
  PhoneIcon,
  PhoneOffIcon,
  XIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { DIAL_KEYS } from '@/features/super-admin/communication/phone/phone-model'
import { formatAgo, formatClock, formatDateTime } from '@/features/super-admin/communication/shared/format'
import {
  CALL_DISPOSITION_LABEL,
  CHANNEL_LABEL,
  CallDispositionBadge,
  ConsentStateBadge,
} from '@/features/super-admin/communication/shared/labels'
import { useCommunicationScope } from '@/features/super-admin/communication/shared/scope'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import {
  KEY_LETTERS,
  neighbours,
  milestoneOf,
  type DialRow,
} from '@/features/team-admin/communications/calls/dialer-model'
import { sessionHref } from '@/features/team-admin/communications/calls/dialer-list'
import { DIAL_OUTCOMES, useDialCall } from '@/features/team-admin/communications/calls/use-dial-call'
import { localClock, windowState, WINDOW_LABEL } from '@/features/team-admin/outreach/call-rules-model'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import { communicationNow } from '@/redux/communication/clock'
import { useAppSelector } from '@/redux/hooks'
import { selectCallRules } from '@/redux/team-admin/call-rules-slice'
import { consentState } from '@/redux/communication/rules'
import { cn } from '@/lib/utils'

/** A big round-cornered key of the dial pad, with its letters under it. */
function Key({ value, onPress }: { value: string; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={`Digit ${value}`}
      className="hover:bg-muted focus-visible:ring-ring bg-card flex size-14 flex-col items-center justify-center justify-self-center rounded-full border text-xl leading-none font-medium outline-none focus-visible:ring-2"
    >
      {value}
      {KEY_LETTERS[value] && (
        <span className="text-muted-foreground mt-0.5 text-xs tracking-wider">{KEY_LETTERS[value]}</span>
      )}
    </button>
  )
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <span className="text-muted-foreground text-sm">
      {label}: <span className="text-foreground font-semibold tabular-nums">{value}</span>
    </span>
  )
}

/**
 * The dial session of one contact, as a console: the number and the call button on top, the hold, mute and hang up
 * buttons and the dial pad on the left, the contact and their activity in the middle with the outcome of the call under
 * it, and the call note and the contact's calls on the right. A practice only: no call is placed and nothing is recorded.
 */
export function DialSession({
  crm,
  people,
  rows,
  contactId,
}: {
  crm: CrmModule
  people: TenantPeople
  rows: readonly DialRow[]
  contactId: string
}) {
  const scope = useCommunicationScope()
  const { data, contactOf } = useCommunication(crm)
  const rules = useAppSelector((state) => selectCallRules(state, people.tenantId))
  const contact = contactOf(contactId)
  const close = crmPath(crm, '/team-admin/calls')
  if (!contact) {
    return (
      <Alert>
        <PhoneIcon aria-hidden />
        <AlertTitle>Contact not found</AlertTitle>
        <AlertDescription>
          This contact is not in this CRM.{' '}
          <Link className="text-primary underline-offset-4 hover:underline" href={close}>
            Back to the list
          </Link>
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <Console
      key={contact.id}
      crm={crm}
      rows={rows}
      contact={contact}
      scope={scope}
      windowRules={rules?.callWindow}
      data={data}
    />
  )
}

type ConsoleProps = {
  crm: CrmModule
  rows: readonly DialRow[]
  contact: NonNullable<ReturnType<ReturnType<typeof useCommunication>['contactOf']>>
  scope: ReturnType<typeof useCommunicationScope>
  windowRules:
    { start: string; end: string; basis: 'LEAD_LOCAL_TIME_ZONE'; weekendsAllowed: boolean } | undefined
  data: ReturnType<typeof useCommunication>['data']
}

function Console({ crm, rows, contact, scope, windowRules, data }: ConsoleProps) {
  const call = useDialCall({ crm, contact })
  const now = communicationNow()
  const place = neighbours(rows, contact.id)
  const calls = useMemo(
    () =>
      data.calls
        .filter((c) => c.contactId === contact.id)
        .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)),
    [data.calls, contact.id],
  )
  const activities = useMemo(() => {
    const conversations = new Map(data.conversations.map((c) => [c.id, c]))
    const fromCalls = calls.map((c) => ({
      id: c.id,
      at: c.startedAt,
      title: `${c.direction === 'INBOUND' ? 'Inbound' : 'Outbound'} call · ${CALL_DISPOSITION_LABEL[c.disposition]}`,
      text: c.summary,
    }))
    const fromMessages = data.messages.flatMap((m) => {
      const conversation = conversations.get(m.conversationId)
      return conversation && conversation.contactId === contact.id
        ? [
            {
              id: m.id,
              at: m.at,
              title: `${m.direction === 'INBOUND' ? 'Received' : 'Sent'} ${CHANNEL_LABEL[conversation.channel].toLowerCase()}`,
              text: m.body,
            },
          ]
        : []
    })
    return [...fromCalls, ...fromMessages].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  }, [calls, data.conversations, data.messages, contact.id])

  const inCall = call.phase !== 'idle'
  const connected = call.phase === 'connected'
  const wrapup = call.phase === 'wrapup'
  const canCall = scope.canWork && !inCall
  const open = windowRules ? windowState(windowRules, contact.timezone, now) : null
  const close = crmPath(crm, '/team-admin/calls')

  return (
    <Card className="overflow-hidden py-0" data-slot="dial-session">
      <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b px-5 py-2.5">
        <div className="flex items-center gap-3 text-sm">
          <Badge variant="outline">
            <span aria-hidden className="bg-warning size-2 rounded-full" />
            Practice
          </Badge>
          <span className="text-muted-foreground tabular-nums">
            {new Date(now).toISOString().slice(11, 16)} UTC
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <Stat label="Duration" value={`${formatClock(call.talked + (inCall ? call.elapsed : 0))} min`} />
          <Stat label="Contacts" value={place ? `${place.position} of ${place.total}` : '1'} />
          <Stat label="Calls" value={call.logged} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <h2 className="text-primary font-heading flex items-center gap-2 text-xl">
          <PhoneCallIcon aria-hidden className="size-5" />
          Dial Session
        </h2>
        <Link
          href={close}
          aria-label="Close the dialing session"
          className={buttonVariants({ variant: 'outline', size: 'icon' })}
        >
          <XIcon aria-hidden />
        </Link>
      </div>

      {!scope.canWork && (
        <div className="px-5 pb-4">
          <Alert>
            <PhoneIcon aria-hidden />
            <AlertTitle>Read only</AlertTitle>
            <AlertDescription>Your role can read calls but not place them.</AlertDescription>
          </Alert>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4 border-b px-5 pb-4">
        <div className="flex min-w-60 flex-col gap-1.5">
          <label className="text-muted-foreground text-xs" htmlFor="dial-number">
            Phone
          </label>
          <div className="flex">
            <output
              id="dial-number"
              aria-label="Number to call"
              data-testid="dial-display"
              className="bg-input/30 flex h-10 min-w-0 flex-1 items-center rounded-l-lg border px-3 text-base tabular-nums"
            >
              {contact.phone}
            </output>
            <Button
              className="h-10 rounded-l-none"
              onClick={call.start}
              disabled={!canCall}
              aria-label="Call (practice)"
            >
              <PhoneIcon aria-hidden />
              Call
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-muted-foreground text-xs">Call consent</span>
          <span className="flex h-10 items-center">
            <ConsentStateBadge state={consentState(data, contact.id, 'CALL', now)} />
          </span>
        </div>
        {open && (
          <div className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-xs">Call window</span>
            <span className="flex h-10 items-center gap-2 text-sm">
              <StatusBadge tone={open === 'OPEN' ? 'success' : 'warning'}>{WINDOW_LABEL[open]}</StatusBadge>
              <span className="text-muted-foreground tabular-nums">
                {localClock(contact.timezone, now).label} there
              </span>
            </span>
          </div>
        )}
        <div className="ml-auto flex items-center gap-2" role="group" aria-label="Move along the list">
          {place?.previous ? (
            <Link
              href={sessionHref(crm, place.previous)}
              aria-label="Previous contact"
              className={buttonVariants({ variant: 'outline', size: 'icon' })}
            >
              <ChevronLeftIcon aria-hidden />
            </Link>
          ) : (
            <Button variant="outline" size="icon" disabled aria-label="Previous contact">
              <ChevronLeftIcon aria-hidden />
            </Button>
          )}
          {place?.next ? (
            <Link
              href={sessionHref(crm, place.next)}
              aria-label="Next contact"
              className={buttonVariants({ variant: 'default', size: 'icon' })}
            >
              <ChevronRightIcon aria-hidden />
            </Link>
          ) : (
            <Button size="icon" disabled aria-label="Next contact">
              <ChevronRightIcon aria-hidden />
            </Button>
          )}
        </div>
      </div>

      {call.block && !inCall && (
        <div className="px-5 pt-4">
          <Alert variant="destructive">
            <AlertTitle>This call would be stopped</AlertTitle>
            <AlertDescription>
              {BLOCK_REASON_LABEL[call.block]}. Pressing Call logs it as not placed.
            </AlertDescription>
          </Alert>
        </div>
      )}

      <div className="grid gap-0 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-3 border-b p-5 lg:border-r xl:border-b-0">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={call.held ? 'default' : 'outline'}
              aria-pressed={call.held}
              disabled={!connected}
              onClick={call.toggleHold}
            >
              <PauseIcon data-icon="inline-start" aria-hidden />
              Hold
            </Button>
            <Button
              variant={call.muted ? 'default' : 'outline'}
              aria-pressed={call.muted}
              disabled={!connected}
              onClick={call.toggleMute}
            >
              <MicOffIcon data-icon="inline-start" aria-hidden />
              Mute
            </Button>
          </div>
          <Button
            variant="outline"
            className="text-destructive justify-start"
            disabled={!connected}
            onClick={call.end}
          >
            <PhoneOffIcon data-icon="inline-start" aria-hidden />
            Hang up the call
          </Button>
          <Button variant="outline" className="justify-start" disabled={!connected} onClick={call.skipMinute}>
            Skip 1 minute (practice)
          </Button>
          <Link
            href={close}
            className={cn(buttonVariants({ variant: 'outline' }), 'text-destructive justify-start')}
          >
            <XIcon data-icon="inline-start" aria-hidden />
            End Dialing Session
          </Link>

          <p role="timer" aria-label="Call length" className="text-center text-3xl tabular-nums">
            {formatClock(call.elapsed)}
          </p>
          <p
            className="text-muted-foreground min-h-5 text-center text-sm tabular-nums"
            aria-label="Keys pressed"
          >
            {call.keys || ' '}
          </p>
          <div className="grid grid-cols-3 gap-y-3" role="group" aria-label="Dial pad">
            {DIAL_KEYS.map((key) => (
              <Key key={key} value={key} onPress={() => call.press(key)} />
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-col border-b xl:border-r xl:border-b-0">
          <Tabs defaultValue="interaction" className="min-h-0 flex-1 gap-0">
            <div className="px-5 pt-4">
              <TabsList>
                <TabsTrigger value="interaction">Interaction</TabsTrigger>
                <TabsTrigger value="activities">Activities</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="interaction" className="flex flex-col gap-4 p-5">
              <div>
                <h3 className="font-heading text-xl">{contact.fullName}</h3>
                <p className="text-muted-foreground text-sm">
                  {contact.role} · {milestoneOf(contact)}
                </p>
              </div>
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {[
                  [
                    'Email',
                    <span key="e" className="break-all">
                      {contact.email}
                    </span>,
                  ],
                  ['Phone', contact.phone],
                  ['Assigned to', staffName(contact.ownerUserId)],
                  ['Time zone', contact.timezone],
                  ['Calls with this contact', calls.length],
                  [
                    'Last call',
                    calls[0] ? (
                      <span key="l" className="inline-flex items-center gap-2">
                        <CallDispositionBadge disposition={calls[0].disposition} />
                        {formatAgo(calls[0].startedAt)}
                      </span>
                    ) : (
                      'No call yet'
                    ),
                  ],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex flex-col gap-0.5">
                    <dt className="text-muted-foreground text-xs">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              {call.phase === 'connected' && (
                <p className="text-muted-foreground text-sm">
                  Simulated call in progress. No audio.{call.held ? ' On hold.' : ''}
                  {call.muted ? ' Muted.' : ''}
                </p>
              )}
            </TabsContent>
            <TabsContent value="activities" className="p-5">
              <ul className="flex flex-col divide-y" aria-label="Activities">
                {activities.length === 0 && (
                  <li className="text-muted-foreground text-sm">
                    Nothing has happened with this contact yet.
                  </li>
                )}
                {activities.map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5 py-3 text-sm">
                    <span className="font-medium">{a.title}</span>
                    {a.text && <span className="text-muted-foreground line-clamp-2">{a.text}</span>}
                    <span className="text-muted-foreground text-xs">{formatDateTime(a.at)}</span>
                  </li>
                ))}
              </ul>
            </TabsContent>
          </Tabs>

          <div className="mt-auto flex flex-col gap-3 border-t p-5">
            <div role="group" aria-label="Call outcome" className="flex flex-wrap justify-center gap-2">
              {DIAL_OUTCOMES.map((o) => (
                <Button
                  key={o.value}
                  variant={call.outcome === o.value && wrapup ? 'default' : 'outline'}
                  aria-pressed={call.outcome === o.value && wrapup}
                  disabled={!wrapup}
                  onClick={() => call.setOutcome(o.value)}
                >
                  {o.label}
                </Button>
              ))}
            </div>
            <div className="flex justify-center">
              <Button disabled={!wrapup} onClick={call.save}>
                Save call log
              </Button>
            </div>
            <p className="text-muted-foreground text-center text-xs">
              {wrapup
                ? 'Choose how the call went, add a note and save it.'
                : 'End the call, then choose how it went. Simulated: nothing is sent or recorded.'}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4 p-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="call-note" className="text-sm font-medium">
              Call Note
            </label>
            <Textarea
              id="call-note"
              value={call.note}
              onChange={(e) => call.setNote(e.target.value)}
              aria-label="Call note"
              placeholder="Write a note..."
              rows={5}
              disabled={!scope.canWork}
            />
          </div>
          <section aria-labelledby="dial-recent" className="flex flex-col">
            <h3 id="dial-recent" className="text-sm font-semibold">
              Calls with {contact.firstName}
            </h3>
            <ul className="flex flex-col divide-y" aria-label="Calls with this contact">
              {calls.length === 0 && <li className="text-muted-foreground py-3 text-sm">No calls yet.</li>}
              {calls.slice(0, 6).map((c) => (
                <li key={c.id} className="flex flex-col gap-0.5 py-3 text-sm">
                  <span className="flex items-center justify-between gap-2">
                    <CallDispositionBadge disposition={c.disposition} />
                    {c.durationSeconds > 0 && (
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {formatClock(c.durationSeconds)}
                      </span>
                    )}
                  </span>
                  {c.summary && <span className="line-clamp-2">{c.summary}</span>}
                  <span className="text-muted-foreground text-xs">
                    {staffName(c.assigneeUserId)} · {formatDateTime(c.startedAt)}
                    {c.simulated ? ' · Simulated' : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </Card>
  )
}
