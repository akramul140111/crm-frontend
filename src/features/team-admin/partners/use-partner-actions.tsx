'use client'

import { KeyRoundIcon, PauseCircleIcon, PlayCircleIcon, ShieldOffIcon } from 'lucide-react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import type { RowAction } from '@/components/admin/row-actions-menu'
import { PARTNER_STATUS_LABEL } from '@/features/team-admin/partners/partner-model'
import type { ReferralPartner } from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { partnerPortalChanged, partnerStatusChanged } from '@/redux/team-admin/partners-slice'

/** A change that asks first: deactivating, suspending, or taking away portal access. */
export type PartnerConfirm =
  { partner: ReferralPartner; status: 'INACTIVE' | 'SUSPENDED' } | { partner: ReferralPartner; revoke: true }

/**
 * What a person can do to a partner's standing from the list or from the partner's own page: activate, deactivate, suspend,
 * and give or take away portal access. Shared so both act the same way.
 */
export function usePartnerActions(scope: TenantPartners) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const canUpdate = people.can('referral_partner:update')
  const canDeactivate = people.can('referral_partner:deactivate')

  const setStatus = (p: ReferralPartner, status: ReferralPartner['status']) => {
    dispatch(
      partnerStatusChanged({
        id: p.id,
        tenantId: people.tenantId,
        status,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success('Partner updated', `${p.fullName} is now ${PARTNER_STATUS_LABEL[status].toLowerCase()}.`)
  }

  const setPortal = (p: ReferralPartner, access: 'ACTIVE' | 'REVOKED') => {
    dispatch(
      partnerPortalChanged({
        id: p.id,
        tenantId: people.tenantId,
        access,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      access === 'ACTIVE' ? 'Portal access given' : 'Portal access revoked',
      `${p.fullName}: changed in this session only.`,
    )
  }

  /** The menu entries that change a partner's standing, for the ones the person's role allows. `ask` opens the confirmation. */
  const standingItems = (p: ReferralPartner, ask: (confirm: PartnerConfirm) => void): RowAction[] => {
    const items: RowAction[] = []
    if (canUpdate && p.status === 'ACTIVE' && p.portalAccessStatus !== 'ACTIVE')
      items.push({ label: 'Give portal access', icon: KeyRoundIcon, onSelect: () => setPortal(p, 'ACTIVE') })
    if (canUpdate && p.portalAccessStatus === 'ACTIVE')
      items.push({
        label: 'Revoke portal access',
        icon: ShieldOffIcon,
        onSelect: () => ask({ partner: p, revoke: true }),
      })
    if (canUpdate && p.status !== 'ACTIVE')
      items.push({
        label: 'Activate',
        icon: PlayCircleIcon,
        separated: true,
        onSelect: () => setStatus(p, 'ACTIVE'),
      })
    if (canDeactivate && p.status === 'ACTIVE')
      items.push({
        label: 'Deactivate',
        icon: PauseCircleIcon,
        separated: true,
        onSelect: () => ask({ partner: p, status: 'INACTIVE' }),
      })
    if (canDeactivate && p.status !== 'SUSPENDED')
      items.push({
        label: 'Suspend',
        icon: PauseCircleIcon,
        destructive: true,
        onSelect: () => ask({ partner: p, status: 'SUSPENDED' }),
      })
    return items
  }

  return { setStatus, setPortal, standingItems }
}

/** The question asked before a partner is deactivated, suspended or loses portal access. */
export function PartnerConfirmDialog({
  confirm,
  onOpenChange,
  actions,
}: {
  confirm: PartnerConfirm | null
  onOpenChange: (open: boolean) => void
  actions: Pick<ReturnType<typeof usePartnerActions>, 'setPortal' | 'setStatus'>
}) {
  return (
    <ConfirmDialog
      open={confirm !== null}
      onOpenChange={onOpenChange}
      title={
        confirm && 'revoke' in confirm
          ? 'Revoke portal access?'
          : confirm?.status === 'SUSPENDED'
            ? 'Suspend this partner?'
            : 'Deactivate this partner?'
      }
      description={
        confirm && 'revoke' in confirm
          ? `${confirm.partner.fullName} can no longer sign in to the partner portal. You can give access again later.`
          : confirm?.status === 'SUSPENDED'
            ? `${confirm?.partner.fullName} is suspended and their portal access is revoked. Leads they already sent stay with the people they were given to.`
            : `${confirm?.partner.fullName} is no longer offered for referrals. Leads they already sent stay with the people they were given to.`
      }
      confirmLabel={
        confirm && 'revoke' in confirm
          ? 'Revoke access'
          : confirm?.status === 'SUSPENDED'
            ? 'Suspend partner'
            : 'Deactivate partner'
      }
      destructive
      onConfirm={() => {
        if (!confirm) return
        if ('revoke' in confirm) actions.setPortal(confirm.partner, 'REVOKED')
        else actions.setStatus(confirm.partner, confirm.status)
      }}
    />
  )
}
