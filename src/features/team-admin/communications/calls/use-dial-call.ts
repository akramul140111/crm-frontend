'use client'

import { useEffect, useState } from 'react'
import { notify } from '@/components/admin/notify'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import type { Contact } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import { callPlaced } from '@/redux/communication/communication-slice'
import { blockReasonFor } from '@/redux/communication/rules'

export type DialPhase = 'idle' | 'connected' | 'wrapup'
export type DialOutcome = 'CONNECTED' | 'VOICEMAIL' | 'NO_ANSWER'

export const DIAL_OUTCOMES: ReadonlyArray<{ value: DialOutcome; label: string }> = [
  { value: 'CONNECTED', label: 'Connected' },
  { value: 'VOICEMAIL', label: 'Left a voicemail' },
  { value: 'NO_ANSWER', label: 'No answer' },
]

/**
 * A practice call to one contact of a CRM. It never places a call, opens a microphone, records audio or contacts a
 * provider: starting only starts a timer, and saving writes a call log marked as simulated. The number is checked against
 * the contact's call consent and the do-not-call lists first, and a call that would be stopped is logged as not placed.
 * Hold and mute are switches on the screen, and the keys pressed during a call are only shown.
 */
export function useDialCall({ crm, contact }: { crm: CrmModule; contact: Contact }) {
  const { data, dispatch, stamp } = useCommunication(crm)
  const [phase, setPhase] = useState<DialPhase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [startedAt, setStartedAt] = useState('')
  const [outcome, setOutcome] = useState<DialOutcome>('CONNECTED')
  const [note, setNote] = useState('')
  const [held, setHeld] = useState(false)
  const [muted, setMuted] = useState(false)
  const [keys, setKeys] = useState('')
  /** How many calls were logged since the session opened. */
  const [logged, setLogged] = useState(0)
  /** The seconds of every call logged since the session opened. */
  const [talked, setTalked] = useState(0)

  useEffect(() => {
    if (phase !== 'connected' || held) return
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [phase, held])

  const block = blockReasonFor(data, contact.id, 'CALL', communicationNow())

  const reset = () => {
    setPhase('idle')
    setElapsed(0)
    setNote('')
    setHeld(false)
    setMuted(false)
    setKeys('')
    setOutcome('CONNECTED')
  }

  return {
    phase,
    elapsed,
    outcome,
    setOutcome,
    note,
    setNote,
    held,
    muted,
    keys,
    logged,
    talked,
    block,
    toggleHold: () => setHeld((v) => !v),
    toggleMute: () => setMuted((v) => !v),
    press: (key: string) => setKeys((k) => (k + key).slice(-16)),
    skipMinute: () => setElapsed((s) => s + 60),
    /** Starts the call, or logs it as not placed when it would be stopped (the store records a stopped call as not placed). */
    start() {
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
        setLogged((n) => n + 1)
        notify.error('Call not placed', `${BLOCK_REASON_LABEL[block]}. It was logged as not placed.`)
        return
      }
      setElapsed(0)
      setStartedAt(stamp().at)
      setOutcome('CONNECTED')
      setNote('')
      setHeld(false)
      setMuted(false)
      setKeys('')
      setPhase('connected')
    },
    end: () => setPhase('wrapup'),
    /** Writes the call log and gets ready for the next call. */
    save() {
      const seconds = outcome === 'CONNECTED' ? elapsed : 0
      dispatch(
        callPlaced({
          crm,
          contactId: contact.id,
          disposition: outcome,
          durationSeconds: seconds,
          summary: note.trim() || null,
          at: startedAt,
          byUserId: stamp().byUserId,
        }),
      )
      setLogged((n) => n + 1)
      setTalked((t) => t + seconds)
      notify.success('Call log saved (simulated)', 'No call was placed and nothing was recorded.')
      reset()
    },
    /** Gives up on a call that is in progress without logging it. */
    cancel: reset,
  }
}
