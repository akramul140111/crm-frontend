import { ContactRoundIcon, HouseIcon, LandmarkIcon, PlugZapIcon, ShuffleIcon, TargetIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Leads & CRM. The daily work of the account: the leads, the loan files or the listings and
 * transactions that grow out of them, who gets which lead, and where leads come from. A Team Admin has full rights on
 * leads (assign, import, export) and read rights on loan files, listings and transactions.
 */
export const leadsCrmSection: TeamAdminNavGroup = {
  id: 'leads-crm',
  label: 'Leads & CRM',
  icon: TargetIcon,
  items: [
    {
      label: 'Leads',
      href: '/team-admin/leads',
      visibility: 'PRODUCT_SPECIFIC',
      icon: ContactRoundIcon,
      description: 'Every lead of the account: tracking, assignment, tags, duplicates, import and export.',
      source: '2.1 Lead tracking, assignment, bulk actions; 1.2 Tier C',
      permission: 'lead:read',
    },
    {
      label: 'Loan Files',
      href: '/team-admin/loan-files',
      visibility: 'MORTGAGE_ONLY',
      icon: LandmarkIcon,
      description: 'The loan files of the account by pipeline stage and milestone, read only.',
      source: '2.2 Mortgage loan milestones; 5.1 Loan-file workflow',
      permission: 'mortgage_loan:read',
    },
    {
      label: 'Listings & Transactions',
      href: '/team-admin/listings-transactions',
      visibility: 'REALTOR_ONLY',
      icon: HouseIcon,
      description: 'Listings, offers and transactions of the account, read only.',
      source: '5.3 Listing and transaction linking; 2.2 Realtor stages',
      permission: 'listing:read',
    },
    {
      label: 'Lead Routing',
      href: '/team-admin/lead-routing',
      visibility: 'PRODUCT_SPECIFIC',
      icon: ShuffleIcon,
      description:
        'Round robin, performance-based, speed-to-lead and overflow rules, with how each performs.',
      source: '2.1 Routing; 1.2 Tier C round-robin and performance routing',
      permission: 'lead_routing_rule:read',
    },
    {
      label: 'Lead Sources',
      href: '/team-admin/lead-sources',
      visibility: 'PRODUCT_SPECIFIC',
      icon: PlugZapIcon,
      description: 'Where leads come from and the connections that bring them in, for this CRM.',
      source: '3.1 Lead intake; 3.2 Mortgage lead sources; 3.3 Realtor lead sources',
      permission: 'lead:update',
    },
  ],
}
