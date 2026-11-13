'use client'

import { useCallback, useMemo } from 'react'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useTenantBilling, type TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import { threadsOf, type Thread } from '@/features/team-admin/support/support-model'
import { fullName } from '@/features/team-admin/people/people-data'
import { useAppSelector } from '@/redux/hooks'
import { selectSupportState, type MessageRecord, type TicketRecord } from '@/redux/team-admin/support-slice'

/** The signed-in organization's support tickets and what was said on them. */
export interface TenantSupport {
  billing: TenantBilling
  tickets: TicketRecord[]
  /** Every message of the organization's tickets that it may see (notes for support only are left out). */
  messages: MessageRecord[]
  threads: Thread[]
  /** What support wrote that nobody has read, across all tickets. */
  unread: number
  now: number
  partnerName: string | null
  /** A person's name: someone of the organization, else a member of the platform or partner team. */
  nameOf: (userId: string | null | undefined) => string
  /** Whether a person works for the organization. */
  isOurs: (userId: string) => boolean
}

/** The support of the signed-in organization, or null while the session loads or when the user has no CRM. */
export function useTenantSupport(): TenantSupport | null {
  const billing = useTenantBilling()
  const state = useAppSelector(selectSupportState)
  const people = billing?.people ?? null

  const nameOf = useCallback(
    (userId: string | null | undefined) => {
      if (!userId) return 'Not assigned yet'
      const own = people?.users.find((u) => u.id === userId)
      return own ? fullName(own) : userName(userId)
    },
    [people],
  )
  const isOurs = useCallback(
    (userId: string) => people?.users.some((u) => u.id === userId) ?? false,
    [people],
  )

  return useMemo(() => {
    if (!billing || !people) return null
    const tickets = state.tickets.filter((t) => t.tenantId === people.tenantId)
    const messages = state.messages.filter((m) => m.tenantId === people.tenantId && !m.isInternal)
    const threads = threadsOf(tickets, messages)
    return {
      billing,
      tickets,
      messages,
      threads,
      unread: threads.reduce((n, t) => n + t.unread, 0),
      now: billing.now,
      partnerName: billing.resellerName,
      nameOf,
      isOurs,
    }
  }, [billing, people, state, nameOf, isOurs])
}
