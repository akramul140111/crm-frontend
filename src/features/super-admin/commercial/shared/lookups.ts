import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { Gateway, Plan } from '@/mocks/commercial/types'

export { tenantName }

export const planName = (plans: readonly Plan[], planId: string | null | undefined) =>
  planId ? (plans.find((p) => p.id === planId)?.name ?? planId) : 'None'

export const gatewayName = (gateways: readonly Gateway[], gatewayId: string) =>
  gateways.find((g) => g.id === gatewayId)?.name ?? gatewayId

/** A short name for a gateway in a narrow column: "Stripe", "Chargebee" or "Manual". */
export const gatewayShortName = (gateways: readonly Gateway[], gatewayId: string) => {
  const gateway = gateways.find((g) => g.id === gatewayId)
  if (!gateway) return gatewayId
  return gateway.provider === 'STRIPE' ? 'Stripe' : gateway.provider === 'CHARGEBEE' ? 'Chargebee' : 'Manual'
}
