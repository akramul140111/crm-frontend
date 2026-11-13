'use client'

import { DeleteIcon, FastForwardIcon, PhoneCallIcon, PhoneIcon, PhoneOffIcon } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  DIAL_KEYS,
  contactByNumber,
  digitsOf,
  formatTyped,
} from '@/features/super-admin/communication/phone/phone-model'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { formatAgo, formatClock } from '@/features/super-admin/communication/shared/format'
import { CallDispositionBadge, ConsentStateBadge } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import { communicationNow } from '@/redux/communication/clock'
import { callPlaced } from '@/redux/communication/communication-slice'
import { blockReasonFor, consentState } from '@/redux/communication/rules'

type Phase = 'idle' | 'connected' | 'wrapup'
type Outcome = 'CONNECTED' | 'VOICEMAIL' | 'NO_ANSWER'

const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: 'CONNECTED', label: 'Connected' },
  { value: 'VOICEMAIL', label: 'Left a voicemail' },
  { value: 'NO_ANSWER', label: 'No answer' },
]

/**
 * A practice dialer for one CRM. It never places a call, opens a microphone, records audio or contacts a VoIP
 * provider: starting a call only starts a timer, and ending it saves a call log marked as simulated. A number is
 * checked against the contact's call consent and the do-not-call lists first, and a call that fails is logged as
 * not placed. Only contacts of this CRM can be called.
 */
export function WebPhonePage({ crm }: { crm: CrmModule }) {
  const { data, dispatch, stamp, contactOf } = useCommunication(crm)
  const scope = useCommunicationScope()
  const crumbs = useCommunicationCrumbs(crm, 'Web Phone / Dialer')
  const paramContact = useSearchParams().get('contact')
  const [typed, setTyped] = useState('')
  const [pickedId, setPickedId] = useState<string | null | undefined>(undefined)
  const [query, setQuery] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [startedAt, setStartedAt] = useState('')
  const [outcome, setOutcome] = useState<Outcome>('CONNECTED')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (phase !== 'connected') return
    const timer = setInterval(() => setElapsed((seconds) => seconds + 1), 1000)
    return () => clearInterval(timer)
  }, [phase])

  const pickedContact =
    pickedId === undefined
      ? paramContact
        ? contactOf(paramContact)
        : undefined
      : pickedId
        ? contactOf(pickedId)
        : undefined
  const typedContact = contactByNumber(data.contacts, typed)
  const contact = pickedContact ?? typedContact
  const display = pickedContact ? pickedContact.phone : typed
  const now = communicationNow()
  const block = contact ? blockReasonFor(data, contact.id, 'CALL', now) : null

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return []
    return data.contacts.filter((c) => `${c.fullName} ${c.phone}`.toLowerCase().includes(needle)).slice(0, 5)
  }, [data.contacts, query])

  const recent = useMemo(
    () => [...data.calls].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).slice(0, 6),
    [data.calls],
  )

  const press = (key: string) => {
    setPickedId(null)
    setError('')
    setTyped((current) => (current + key).slice(0, 18))
  }
  const choose = (id: string) => {
    setPickedId(id)
    setQuery('')
    setError('')
  }
  const clear = () => {
    setPickedId(null)
    setTyped('')
    setError('')
  }

  const start = () => {
    if (!contact) {
      setError(
        digitsOf(display).length < 7
          ? 'Enter a number or choose a contact first.'
          : 'This number is not a contact of this CRM. Consent cannot be checked, so the call cannot be made.',
      )
      return
    }
    if (block) {
      dispatch(
        callPlaced({
          crm,
          contactId: contact.id,
          disposition: 'NO_ANSWER',
          durationSeconds: 0,
          summary: null,
          ...stamp(),
        }),
      )
      notify.error('Call not placed', `${BLOCK_REASON_LABEL[block]}. It was logged as not placed.`)
      return
    }
    setError('')
    setElapsed(0)
    setStartedAt(stamp().at)
    setOutcome('CONNECTED')
    setNote('')
    setPhase('connected')
  }
  const end = () => setPhase('wrapup')
  const save = () => {
    if (!contact) return
    dispatch(
      callPlaced({
        crm,
        contactId: contact.id,
        disposition: outcome,
        durationSeconds: outcome === 'CONNECTED' ? elapsed : 0,
        summary: note.trim() || null,
        at: startedAt,
        byUserId: stamp().byUserId,
      }),
    )
    notify.success('Call log saved (simulated)', 'No call was placed and nothing was recorded.')
    setPhase('idle')
    setElapsed(0)
    clear()
  }

  const inCall = phase !== 'idle'
  // Without permission to place calls the dialer can be read but not used.
  const locked = inCall || !scope.canWork

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Web Phone / Dialer"
        description="A practice dialer for this CRM. Calls are simulated: no call is placed, no microphone is used and nothing is recorded."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
      />

      {!scope.canWork && (
        <Alert>
          <PhoneIcon aria-hidden />
          <AlertTitle>Read only</AlertTitle>
          <AlertDescription>Your role can read calls but not place them.</AlertDescription>
        </Alert>
      )}
      <Alert>
        <PhoneIcon aria-hidden />
        <AlertTitle>Practice mode</AlertTitle>
        <AlertDescription>
          No VoIP provider is connected.
          {scope.callRoutingHref(crm) && (
            <>
              {' '}
              Inbound routing rules, business hours and fallbacks are managed in{' '}
              <Link
                className="text-primary underline-offset-4 hover:underline"
                href={scope.callRoutingHref(crm) as string}
              >
                Call Routing
              </Link>
              .
            </>
          )}
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Dialer</CardTitle>
            <CardDescription>
              Search a contact or type their number. Only contacts of this CRM can be called.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="relative flex flex-col gap-2">
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search contacts"
                placeholder="Search contacts by name or number"
                disabled={locked}
              />
              {matches.length > 0 && (
                <ul className="bg-popover rounded-lg border p-1 shadow-sm" aria-label="Matching contacts">
                  {matches.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => choose(c.id)}
                        className="hover:bg-muted focus-visible:ring-ring flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-2"
                      >
                        <span className="truncate">{c.fullName}</span>
                        <span className="text-muted-foreground shrink-0 text-xs">{c.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {query.trim() !== '' && matches.length === 0 && (
                <p className="text-muted-foreground text-sm">No contact of this CRM matches.</p>
              )}
            </div>

            <div className="bg-muted flex min-h-16 flex-col justify-center gap-1 rounded-xl p-3 text-center">
              <p className="text-2xl tabular-nums" aria-label="Number to call" data-testid="dial-display">
                {pickedContact ? pickedContact.phone : formatTyped(typed) || ' '}
              </p>
              <p className="text-muted-foreground text-sm">
                {contact
                  ? `${contact.fullName} · ${contact.role}`
                  : typed
                    ? 'Not a contact of this CRM'
                    : 'No contact chosen'}
              </p>
            </div>

            {contact && (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground">Call consent</span>
                <ConsentStateBadge state={consentState(data, contact.id, 'CALL', now)} />
              </div>
            )}
            {contact && block && (
              <Alert variant="destructive">
                <AlertTitle>This call would be stopped</AlertTitle>
                <AlertDescription>
                  {BLOCK_REASON_LABEL[block]}. Pressing Call logs it as not placed.
                </AlertDescription>
              </Alert>
            )}
            {error && (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Dial pad">
              {DIAL_KEYS.map((key) => (
                <Button
                  key={key}
                  variant="outline"
                  size="lg"
                  onClick={() => press(key)}
                  disabled={locked}
                  aria-label={`Digit ${key}`}
                >
                  {key}
                </Button>
              ))}
            </div>

            {phase === 'idle' && (
              <div className="flex gap-2">
                <Button className="flex-1" size="lg" onClick={start} disabled={!scope.canWork}>
                  <PhoneCallIcon data-icon="inline-start" aria-hidden />
                  Call (practice)
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setTyped((t) => t.slice(0, -1))}
                  disabled={!typed || pickedContact !== undefined}
                  aria-label="Delete last digit"
                >
                  <DeleteIcon aria-hidden />
                </Button>
                <Button variant="ghost" size="lg" onClick={clear} disabled={!typed && !pickedContact}>
                  Clear
                </Button>
              </div>
            )}

            {phase === 'connected' && (
              <div className="flex flex-col gap-3">
                <p className="text-center text-3xl tabular-nums" role="timer" aria-label="Call length">
                  {formatClock(elapsed)}
                </p>
                <p className="text-muted-foreground text-center text-sm">
                  Simulated call in progress. No audio.
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setElapsed((s) => s + 60)}>
                    <FastForwardIcon data-icon="inline-start" aria-hidden />
                    Skip 1 minute
                  </Button>
                  <Button className="flex-1" variant="destructive" onClick={end}>
                    <PhoneOffIcon data-icon="inline-start" aria-hidden />
                    End call
                  </Button>
                </div>
              </div>
            )}

            {phase === 'wrapup' && (
              <div className="flex flex-col gap-3">
                <p className="text-sm">
                  Call with {contact?.fullName} ended after {formatClock(elapsed)}.
                </p>
                <FilterSelect
                  label="Call outcome"
                  value={outcome}
                  onValueChange={(v) => setOutcome(v as Outcome)}
                  options={OUTCOMES}
                />
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  aria-label="Call note"
                  placeholder="Add a note about the call"
                  rows={3}
                />
                <Button onClick={save}>Save call log</Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent calls</CardTitle>
            <CardDescription>
              The latest calls of this CRM.{' '}
              <Link
                className="text-primary underline-offset-4 hover:underline"
                href={scope.callLogsHref(crm)}
              >
                See all call logs
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y" aria-label="Recent calls">
              {recent.map((call) => {
                const person = contactOf(call.contactId)
                return (
                  <li key={call.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium">
                        {person?.fullName ?? 'Unknown contact'}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {call.direction === 'INBOUND' ? 'Inbound' : 'Outbound'} ·{' '}
                        {staffName(call.assigneeUserId)} · {formatAgo(call.startedAt)}
                        {call.simulated ? ' · Simulated' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CallDispositionBadge disposition={call.disposition} />
                      {call.durationSeconds > 0 && (
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {formatClock(call.durationSeconds)}
                        </span>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={locked || !person}
                        onClick={() => person && choose(person.id)}
                      >
                        Call back
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
