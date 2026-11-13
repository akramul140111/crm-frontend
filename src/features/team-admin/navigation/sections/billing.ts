import { CoinsIcon, CreditCardIcon, FileTextIcon, PackageIcon, ReceiptIcon, WalletIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Wallet & Billing. The account's own plan, usage credits and bills. A Team Admin manages account
 * billing, reads the wallet and invoices, and records payments. Platform revenue, costs and gateways are the Super Admin's.
 */
export const billingSection: TeamAdminNavGroup = {
  id: 'billing',
  label: 'Wallet & Billing',
  icon: WalletIcon,
  items: [
    {
      label: 'Billing Overview',
      href: '/team-admin/billing',
      visibility: 'COMMON',
      icon: ReceiptIcon,
      description: 'The subscription, what is due, and the account’s billing at a glance.',
      source: '1.2 Tier C account billing; 1.5 Automated billing lifecycle',
      permission: 'billing:read',
    },
    {
      label: 'Plan, Seats & Modules',
      href: '/team-admin/plan-seats-modules',
      visibility: 'COMMON',
      icon: PackageIcon,
      description:
        'The plan, the seats bought and assigned, and the add-ons and optional modules switched on.',
      source: '1.2 Tier C seat re-allocation; 1.3 Module manager; 1.5 Add-on pricing',
      permission: 'module_activation:read',
    },
    {
      label: 'Wallet & Credits',
      href: '/team-admin/wallet-credits',
      visibility: 'COMMON',
      icon: CoinsIcon,
      description: 'The usage wallet and its ledger, credit top-up, and the 80, 95 and 100 percent alerts.',
      source: '1.5 Consumption ledger (wallet); 1.5 Advance credit limit and alerts; 1.3 Credit bundles',
      permission: 'usage_wallet:read',
    },
    {
      label: 'Invoices',
      href: '/team-admin/invoices',
      visibility: 'COMMON',
      icon: FileTextIcon,
      description: 'The invoices of the account, with their items and payment status.',
      source: '1.5 Automated invoices; 1.2 Tier C account billing',
      permission: 'invoice:read',
    },
    {
      label: 'Payment Methods',
      href: '/team-admin/payment-methods',
      visibility: 'COMMON',
      icon: CreditCardIcon,
      description: 'How the account pays, and the payments it has made.',
      source: '1.5 Manual flows: payment request, phone payment; 1.5 Stripe and Chargebee',
      permission: 'payment:read',
    },
  ],
}
