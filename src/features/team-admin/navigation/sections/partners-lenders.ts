import { BadgeDollarSignIcon, HandshakeIcon, LandmarkIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Partners & Lenders. The outside parties the account works with: referral partners and what they are
 * paid, and, for the Mortgage CRM only, lenders. Referral partners are external people with a portal login, not users.
 */
export const partnersLendersSection: TeamAdminNavGroup = {
  id: 'partners-lenders',
  label: 'Partners & Lenders',
  icon: HandshakeIcon,
  items: [
    {
      label: 'Referral Partners',
      href: '/team-admin/referral-partners',
      visibility: 'COMMON',
      icon: HandshakeIcon,
      description:
        'Brokers and referral partners: profile, status, fixed assignee, portal access and activity.',
      source: '1.4 Partner accounts, lead flow and partner portal',
      permission: 'referral_partner:read',
    },
    {
      label: 'Referral Fees',
      href: '/team-admin/referral-fees',
      visibility: 'COMMON',
      icon: BadgeDollarSignIcon,
      description: 'Referral fee settings per partner, and the fees earned on closed deals.',
      source: '1.4 Referral fee toggle (flat or percent), fee on close only when enabled',
      permission: 'referral_fee:read',
    },
    {
      label: 'Lenders',
      href: '/team-admin/lenders',
      visibility: 'MORTGAGE_ONLY',
      icon: LandmarkIcon,
      description: 'Lender profiles, guidelines, account executives, relationship scores and submissions.',
      source: '5.2 Lender profile, guidelines, AE contact, relation scoring, submission report',
      permission: 'lender:read',
    },
  ],
}
