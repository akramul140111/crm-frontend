'use client'

import { PauseCircleIcon, PlayCircleIcon, PowerOffIcon } from 'lucide-react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import type { RowAction } from '@/components/admin/row-actions-menu'
import { LENDER_STATUS_LABEL } from '@/features/team-admin/partners/partner-model'
import type { Lender, LenderStatus } from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { useAppDispatch } from '@/redux/hooks'
import { lenderStatusChanged } from '@/redux/team-admin/partners-slice'

/** A change of a lender's standing that asks first: putting it on hold, or deactivating it. */
export interface LenderStatusAsk {
  lender: Lender
  status: Exclude<LenderStatus, 'ACTIVE'>
}

/**
 * What a person can do to a lender's standing, from the list or from the lender's own page: activate it, put it on hold or
 * deactivate it. Shared so both act the same way.
 */
export function useLenderActions(scope: TenantPartners) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const canUpdate = people.can('lender:update')

  const setStatus = (l: Lender, status: LenderStatus) => {
    dispatch(lenderStatusChanged({ id: l.id, tenantId: people.tenantId, status, byUserId: people.actorId }))
    notify.success('Lender updated', `${l.name} is now ${LENDER_STATUS_LABEL[status].toLowerCase()}.`)
  }

  /** Activating is done at once; holding or deactivating asks first. */
  const requestStatus = (l: Lender, status: LenderStatus, ask: (a: LenderStatusAsk) => void) => {
    if (status === 'ACTIVE') setStatus(l, status)
    else ask({ lender: l, status })
  }

  /** The menu entries that change a lender's standing, for a person who may update lenders. */
  const standingItems = (l: Lender, ask: (a: LenderStatusAsk) => void): RowAction[] => {
    if (!canUpdate) return []
    const items: RowAction[] = []
    if (l.status !== 'ACTIVE')
      items.push({
        label: 'Activate',
        icon: PlayCircleIcon,
        separated: true,
        onSelect: () => requestStatus(l, 'ACTIVE', ask),
      })
    if (l.status === 'ACTIVE')
      items.push({
        label: 'Put on hold',
        icon: PauseCircleIcon,
        separated: true,
        onSelect: () => requestStatus(l, 'ON_HOLD', ask),
      })
    if (l.status !== 'INACTIVE')
      items.push({
        label: 'Deactivate',
        icon: PowerOffIcon,
        destructive: true,
        onSelect: () => requestStatus(l, 'INACTIVE', ask),
      })
    return items
  }

  return { canUpdate, setStatus, requestStatus, standingItems }
}

/** The question asked before a lender is put on hold or deactivated. */
export function LenderStatusConfirmDialog({
  ask,
  onOpenChange,
  actions,
}: {
  ask: LenderStatusAsk | null
  onOpenChange: (open: boolean) => void
  actions: Pick<ReturnType<typeof useLenderActions>, 'setStatus'>
}) {
  return (
    <ConfirmDialog
      open={ask !== null}
      onOpenChange={onOpenChange}
      title={ask?.status === 'ON_HOLD' ? 'Put this lender on hold?' : 'Deactivate this lender?'}
      description={`${ask?.lender.name ?? ''} is no longer offered for new submissions. Loans already sent to it keep their answers.`}
      confirmLabel={ask?.status === 'ON_HOLD' ? 'Put on hold' : 'Deactivate'}
      destructive
      onConfirm={() => ask && actions.setStatus(ask.lender, ask.status)}
    />
  )
}
