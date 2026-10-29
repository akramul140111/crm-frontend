import { round2 } from '@/features/super-admin/commercial/shared/format'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import type { Gateway, Subscription, Transaction } from '@/mocks/commercial/types'

/** Which products to look at: both, or one. */
export type ProductScope = 'all' | CrmModule

/** The products a gateway is enabled for. */
export const applicableCrms = (gateway: Gateway): CrmModule[] =>
  CRM_MODULES.filter((crm) => gateway.products[crm].enabled)

export interface GatewayPayments {
  succeeded: number
  failed: number
  pending: number
  /** What succeeded charges added up to. */
  volume: number
}

const EMPTY: GatewayPayments = { succeeded: 0, failed: 0, pending: 0, volume: 0 }

/** The charges that went through one gateway, counted by how they ended. Refunds and credits are not payments. */
export function paymentsOf(gatewayId: string, transactions: readonly Transaction[]): GatewayPayments {
  const result = { ...EMPTY }
  for (const t of transactions) {
    if (t.gatewayId !== gatewayId || t.type !== 'CHARGE') continue
    if (t.status === 'SUCCEEDED') {
      result.succeeded += 1
      result.volume = round2(result.volume + t.amount)
    } else if (t.status === 'FAILED') result.failed += 1
    else result.pending += 1
  }
  return result
}

export const successRate = (payments: GatewayPayments): number | null => {
  const decided = payments.succeeded + payments.failed
  return decided === 0 ? null : (payments.succeeded / decided) * 100
}

export interface GatewaySummary {
  total: number
  active: number
  inactive: number
  succeeded: number
  failed: number
  rate: number | null
}

/**
 * Figures for the gateways in view. With one product selected only the gateways enabled for it count, and
 * only that product's transactions; with both, every gateway and both products' transactions.
 */
export function summarizeGateways(
  gateways: readonly Gateway[],
  transactionsByCrm: Readonly<Record<CrmModule, readonly Transaction[]>>,
  scope: ProductScope,
): GatewaySummary {
  const inView = gateways.filter((g) => scope === 'all' || g.products[scope].enabled)
  const transactions =
    scope === 'all' ? CRM_MODULES.flatMap((crm) => transactionsByCrm[crm]) : transactionsByCrm[scope]
  const payments = { ...EMPTY }
  for (const gateway of inView) {
    const p = paymentsOf(gateway.id, transactions)
    payments.succeeded += p.succeeded
    payments.failed += p.failed
  }
  return {
    total: inView.length,
    active: inView.filter((g) => g.status === 'ACTIVE').length,
    inactive: inView.filter((g) => g.status === 'INACTIVE').length,
    succeeded: payments.succeeded,
    failed: payments.failed,
    rate: successRate(payments),
  }
}

/** How many subscriptions, across both products, bill through a gateway. */
export const subscriptionsUsing = (
  gatewayId: string,
  subscriptionsByCrm: Readonly<Record<CrmModule, readonly Subscription[]>>,
): number =>
  CRM_MODULES.reduce(
    (count, crm) =>
      count +
      subscriptionsByCrm[crm].filter(
        (s) => s.gatewayId === gatewayId && (s.status === 'ACTIVE' || s.status === 'TRIAL'),
      ).length,
    0,
  )
