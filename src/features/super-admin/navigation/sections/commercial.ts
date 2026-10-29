import {
  CircleDollarSignIcon,
  CreditCardIcon,
  FileTextIcon,
  KeyRoundIcon,
  LayersIcon,
  RefreshCwIcon,
  ScrollTextIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Commercial Management. */
export const commercialSection: NavGroup = {
  id: 'commercial',
  label: 'Commercial Management',
  icon: CircleDollarSignIcon,
  items: [
    {
      label: 'Revenue Overview',
      href: '/super-admin/revenue',
      visibility: 'PRODUCT_SPECIFIC',
      icon: TrendingUpIcon,
      description: 'Commissions, processing fees and closed-loan revenue attribution.',
      source: '1.2 Tier A, Financial & Billing Control',
    },
    {
      label: 'Cost Overview',
      href: '/super-admin/costs',
      visibility: 'PRODUCT_SPECIFIC',
      icon: CircleDollarSignIcon,
      description: 'SMS credit, call minute and AI token consumption per tenant.',
      source: '1.5 Consumption Ledger (The Wallet)',
    },
    {
      label: 'Payment Gateway',
      href: '/super-admin/payment-gateway',
      visibility: 'COMMON',
      icon: CreditCardIcon,
      description: 'Stripe and Chargebee for recurring payments and account suspension logic.',
      source: '1.2 Tier A; 1.5 Automated Billing Lifecycle',
    },
    {
      label: 'Billing Automation',
      href: '/super-admin/billing-automation',
      visibility: 'PRODUCT_SPECIFIC',
      icon: RefreshCwIcon,
      description: 'Automatic invoices, reminders, prorations and anomaly detection.',
      source: '1.2 Tier A, Billing & Invoicing Automation',
    },
    {
      label: 'Invoices',
      href: '/super-admin/invoices',
      visibility: 'PRODUCT_SPECIFIC',
      icon: FileTextIcon,
      description: 'Invoices generated from usage, plans and active add-ons.',
      source: '1.2 Tier A, Billing & Invoicing Automation',
    },
    {
      label: 'Plans',
      href: '/super-admin/plans',
      visibility: 'PRODUCT_SPECIFIC',
      icon: LayersIcon,
      description: 'Bronze, Gold, Platinum and Enterprise plans with usage caps.',
      source: '1.2 Tier B, Sub-Tenant & Tier Management',
    },
    {
      label: 'Licenses',
      href: '/super-admin/licenses',
      visibility: 'PRODUCT_SPECIFIC',
      icon: KeyRoundIcon,
      description: 'License-based access to the Mortgage and Realtor CRM features.',
      source: 'Introduction (license-based permissions)',
    },
    {
      label: 'Advanced Credit Risk',
      href: '/super-admin/credit-risk',
      visibility: 'PRODUCT_SPECIFIC',
      icon: TriangleAlertIcon,
      description: 'Credit limits, 80/95/100% risk alerts and auto-lock of outgoing SMS and calls.',
      source: '1.5 Advance Credit & Risk Management',
    },
    {
      // added
      label: 'Transaction Ledger',
      href: '/super-admin/transaction-ledger',
      visibility: 'PRODUCT_SPECIFIC',
      icon: ScrollTextIcon,
      description: 'Immutable record of every payment, credit, refund and proration.',
      source: '1.2 Tier A; 1.6 Financial Governance',
    },
  ],
}
