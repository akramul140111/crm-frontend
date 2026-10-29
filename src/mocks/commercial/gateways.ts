/**
 * Payment gateways. Gateway management is common to both CRMs, but each gateway says explicitly which
 * products it serves and how (`products`), and every transaction names the gateway it went through.
 * There are three gateways, one for each provider the features PDF names (1.2 Tier A,
 * 1.5); the accounts, references and masked credentials are made up. No real credential is held.
 */
import type { Gateway } from '@/mocks/commercial/types'

const product = (enabled: boolean, statementDescriptor: string, healthy = true) => ({
  enabled,
  statementDescriptor: enabled ? statementDescriptor : '',
  webhookStatus: !enabled ? ('NOT_SET_UP' as const) : healthy ? ('HEALTHY' as const) : ('FAILING' as const),
})

export const GATEWAY_IDS = {
  stripePlatform: 'gw_stripe_platform',
  chargebeePlatform: 'gw_chargebee_platform',
  manual: 'gw_manual_accounting',
} as const

export const initialGateways: Gateway[] = [
  {
    id: GATEWAY_IDS.stripePlatform,
    name: 'Stripe: platform account',
    provider: 'STRIPE',
    resellerId: null,
    methods: ['CARD', 'ACH'],
    currencies: ['USD', 'CAD'],
    status: 'ACTIVE',
    configStatus: 'CONNECTED',
    accountRef: 'acct_mock_platform_stripe',
    credentialMask: 'sk_test_••••••••••••',
    products: { mortgage: product(true, 'CLIQ MORTGAGE'), realtor: product(true, 'CLIQ REALTOR') },
    createdAt: '2025-08-12T14:00:00Z',
    updatedAt: '2026-08-02T10:20:00Z',
  },
  {
    id: GATEWAY_IDS.chargebeePlatform,
    name: 'Chargebee: subscription billing',
    provider: 'CHARGEBEE',
    resellerId: null,
    methods: ['CARD', 'ACH'],
    currencies: ['USD'],
    status: 'ACTIVE',
    configStatus: 'CONNECTED',
    accountRef: 'cb_mock_platform_site',
    credentialMask: 'cb_test_••••••••••••',
    products: { mortgage: product(true, 'CLIQ MORTGAGE'), realtor: product(true, 'CLIQ REALTOR') },
    createdAt: '2025-08-12T14:30:00Z',
    updatedAt: '2026-07-18T09:00:00Z',
  },
  {
    id: GATEWAY_IDS.manual,
    name: 'Manual payment through Accounting',
    provider: 'MANUAL',
    resellerId: null,
    methods: ['WIRE', 'CHECK', 'ACH'],
    currencies: ['USD'],
    status: 'ACTIVE',
    configStatus: 'CONNECTED',
    accountRef: 'manual_mock_accounting',
    credentialMask: 'Not needed',
    products: { mortgage: product(true, 'CLIQ MORTGAGE'), realtor: product(true, 'CLIQ REALTOR') },
    createdAt: '2025-08-12T15:00:00Z',
    updatedAt: '2026-05-04T13:00:00Z',
  },
]
