'use client'

import { notify } from '@/components/admin/notify'
import { CHANGE_KIND_LABEL, hasPending } from '@/features/team-admin/billing/billing-model'
import {
  useBillingActions,
  type ModuleRow,
  type TenantBilling,
} from '@/features/team-admin/billing/use-tenant-billing'
import { communicationNowIso } from '@/redux/communication/clock'
import { changeCancelled, changeRequested, type ChangeKind } from '@/redux/team-admin/billing-slice'
import type { SubscriptionPlan } from '@/mocks/modules/tenant-management'

export type License = 'MORTGAGE' | 'REALTOR'
export const LICENSE_LABEL: Record<string, string> = { MORTGAGE: 'Mortgage CRM', REALTOR: 'Realtor CRM' }

/** What a request dialog is about: a plan, or a module to add or to remove. */
export type Ask =
  { kind: 'PLAN'; plan: SubscriptionPlan } | { kind: 'ADDON_ADD' | 'ADDON_REMOVE'; module: ModuleRow }

export const planName = (p: Pick<SubscriptionPlan, 'name'>) => p.name.replace(/ \(custom package\)/, '')

/**
 * Every request the Team Admin can make from Plan, Seats & Modules, and withdrawing one. Nothing changes the account: a
 * request waits until the platform (or the partner) confirms it, and each one is written in the audit log.
 */
export function useChangeRequests(billing: TenantBilling) {
  const { people } = billing
  const { run } = useBillingActions(people)
  const stamp = () => ({ tenantId: people.tenantId, byUserId: people.actorId, at: communicationNowIso() })
  const pending = billing.changes.filter((c) => c.status === 'PENDING')
  const pendingFor = (kind: ChangeKind, target: string) =>
    hasPending(billing.state, people.tenantId, kind, target)
  const pendingOf = (kind: ChangeKind, target: string) =>
    pending.find((c) => c.kind === kind && c.targetId === target) ?? null

  /** A plan, or a module to add or remove. Returns whether it was sent. */
  const request = (a: Ask, note: string): boolean => {
    const targetId = a.kind === 'PLAN' ? a.plan.id : a.module.id
    const label = a.kind === 'PLAN' ? planName(a.plan) : a.module.name
    const changed = run(changeRequested({ ...stamp(), kind: a.kind, targetId, note: note || null }), {
      action: 'BILLING_CHANGE_REQUESTED',
      entityType: a.kind === 'PLAN' ? 'SUBSCRIPTION_PLAN' : 'MODULE',
      entityId: targetId,
      changes: [{ field: 'request', oldValue: null, newValue: `${CHANGE_KIND_LABEL[a.kind]}: ${label}` }],
    })
    if (changed)
      notify.success(
        'Request sent',
        `${CHANGE_KIND_LABEL[a.kind]}: ${label}. It stays pending until it is confirmed.`,
      )
    return changed
  }

  /** Extra seats for a CRM: the number asked for, on top of the seats already bought. Returns whether it was sent. */
  const requestSeats = (license: License, extra: number, note: string): boolean => {
    const changed = run(
      changeRequested({ ...stamp(), kind: 'SEATS', targetId: license, quantity: extra, note: note || null }),
      {
        action: 'BILLING_CHANGE_REQUESTED',
        entityType: 'SEAT_ALLOCATION',
        entityId: license,
        changes: [
          {
            field: 'request',
            oldValue: null,
            newValue: `${CHANGE_KIND_LABEL.SEATS}: ${LICENSE_LABEL[license]} +${extra}`,
          },
        ],
      },
    )
    if (changed)
      notify.success(
        'Request sent',
        `${extra} extra ${extra === 1 ? 'seat' : 'seats'} for ${LICENSE_LABEL[license]}. The seats stay as they are until it is confirmed.`,
      )
    return changed
  }

  const withdraw = (id: string, text = 'The request was withdrawn.') => {
    const changed = run(changeCancelled({ ...stamp(), id }), {
      action: 'BILLING_CHANGE_WITHDRAWN',
      entityType: 'BILLING_REQUEST',
      entityId: id,
      changes: [{ field: 'status', oldValue: 'PENDING', newValue: 'CANCELLED' }],
    })
    if (changed) notify.info('Request withdrawn', text)
    return changed
  }

  return { pending, pendingFor, pendingOf, request, requestSeats, withdraw }
}
