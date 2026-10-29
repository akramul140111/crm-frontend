import { describe, expect, it } from 'vitest'
import {
  emptyGatewayForm,
  formToChanges,
  gatewayNameTaken,
  gatewaySchema,
  gatewayToForm,
  maskFor,
} from '@/features/super-admin/commercial/payment-gateway/gateway-form'
import {
  applicableCrms,
  paymentsOf,
  subscriptionsUsing,
  successRate,
  summarizeGateways,
} from '@/features/super-admin/commercial/payment-gateway/gateways'
import type { Gateway } from '@/mocks/commercial/types'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { GATEWAY_IDS, initialGateways } from '@/mocks/commercial/gateways'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')
const byCrm = { mortgage: mortgage.transactions, realtor: realtor.transactions }

/** A gateway a person added for one CRM only (or for none): the sample data has only the three that serve both. */
const oneCrm = (crm: 'mortgage' | 'realtor' | null, id = 'gw_added'): Gateway => {
  const base = initialGateways[0]
  const off = { enabled: false, statementDescriptor: '', webhookStatus: 'NOT_SET_UP' as const }
  return {
    ...base,
    id,
    name: 'Added gateway',
    products: {
      mortgage: crm === 'mortgage' ? base.products.mortgage : off,
      realtor: crm === 'realtor' ? base.products.realtor : off,
    },
  }
}

describe('applicableCrms', () => {
  it('lists the CRMs a gateway is enabled for', () => {
    const find = (id: string) => initialGateways.find((g) => g.id === id)!
    expect(applicableCrms(find(GATEWAY_IDS.stripePlatform))).toEqual(['mortgage', 'realtor'])
    expect(applicableCrms(find(GATEWAY_IDS.chargebeePlatform))).toEqual(['mortgage', 'realtor'])
    expect(applicableCrms(find(GATEWAY_IDS.manual))).toEqual(['mortgage', 'realtor'])
    expect(applicableCrms(oneCrm('realtor'))).toEqual(['realtor'])
    expect(applicableCrms(oneCrm('mortgage'))).toEqual(['mortgage'])
    expect(applicableCrms(oneCrm(null))).toEqual([])
  })
})

describe('paymentsOf', () => {
  it('counts the charges that went through a gateway by how they ended', () => {
    const p = paymentsOf(GATEWAY_IDS.stripePlatform, mortgage.transactions)
    const mine = mortgage.transactions.filter(
      (t) => t.gatewayId === GATEWAY_IDS.stripePlatform && t.type === 'CHARGE',
    )
    expect(p.succeeded + p.failed + p.pending).toBe(mine.length)
    expect(p.volume).toBeCloseTo(
      mine.filter((t) => t.status === 'SUCCEEDED').reduce((s, t) => s + t.amount, 0),
      2,
    )
  })

  it('ignores refunds and other gateways', () => {
    const all = [...mortgage.transactions, ...realtor.transactions]
    const total = initialGateways.reduce((sum, g) => {
      const p = paymentsOf(g.id, all)
      return sum + p.succeeded + p.failed + p.pending
    }, 0)
    expect(total).toBe(all.filter((t) => t.type === 'CHARGE').length)
  })

  it('has a success rate of succeeded among decided charges, and none when none were decided', () => {
    expect(successRate({ succeeded: 3, failed: 1, pending: 5, volume: 0 })).toBe(75)
    expect(successRate({ succeeded: 0, failed: 0, pending: 2, volume: 0 })).toBeNull()
  })
})

describe('summarizeGateways', () => {
  it('counts every gateway for both CRMs, and only the enabled ones for one', () => {
    const both = summarizeGateways(initialGateways, byCrm, 'all')
    expect(both).toMatchObject({ total: 3, active: 3, inactive: 0 })
    // All three serve both CRMs, so each CRM sees all three.
    expect(summarizeGateways(initialGateways, byCrm, 'mortgage').total).toBe(3)
    expect(summarizeGateways(initialGateways, byCrm, 'realtor').total).toBe(3)

    // With gateways that were added by hand, the product view narrows them.
    const more = [
      ...initialGateways,
      oneCrm('realtor', 'gw_r'),
      { ...oneCrm('mortgage', 'gw_m'), status: 'INACTIVE' as const },
    ]
    expect(summarizeGateways(more, byCrm, 'all')).toMatchObject({ total: 5, active: 4, inactive: 1 })
    expect(summarizeGateways(more, byCrm, 'mortgage').total).toBe(4)
    expect(summarizeGateways(more, byCrm, 'realtor').total).toBe(4)
    expect(summarizeGateways([oneCrm('realtor')], byCrm, 'mortgage').total).toBe(0)
  })

  it('counts only the payments of the product in view', () => {
    const both = summarizeGateways(initialGateways, byCrm, 'all')
    const m = summarizeGateways(initialGateways, byCrm, 'mortgage')
    const r = summarizeGateways(initialGateways, byCrm, 'realtor')
    expect(m.succeeded + r.succeeded).toBe(both.succeeded)
    expect(m.failed + r.failed).toBe(both.failed)
    expect(m.succeeded).toBeGreaterThan(r.succeeded)
  })

  it('has no success rate with no payments', () => {
    expect(summarizeGateways(initialGateways, { mortgage: [], realtor: [] }, 'all').rate).toBeNull()
  })
})

describe('subscriptionsUsing', () => {
  it('counts active and trial subscriptions across both CRMs', () => {
    const subs = { mortgage: mortgage.subscriptions, realtor: realtor.subscriptions }
    expect(subscriptionsUsing(GATEWAY_IDS.chargebeePlatform, subs)).toBe(3) // 2 mortgage, 1 realtor (tenant_004) + annual
    expect(subscriptionsUsing('gw_unknown', subs)).toBe(0)
  })
})

describe('gatewaySchema', () => {
  const valid = {
    ...emptyGatewayForm,
    name: 'Test gateway',
    accountRef: 'acct_mock_test',
    mortgageEnabled: true,
    mortgageDescriptor: 'CLIQ MORTGAGE',
  }

  it('accepts a complete gateway', () => {
    expect(gatewaySchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    ['no name', { name: '' }],
    ['a name over 60 characters', { name: 'x'.repeat(61) }],
    ['no account reference', { accountRef: '' }],
    ['an account reference with a space', { accountRef: 'acct 1' }],
    ['no payment method', { methods: [] }],
    ['no currency', { currencies: [] }],
    ['no product', { mortgageEnabled: false, realtorEnabled: false, mortgageDescriptor: '' }],
    ['a product with no statement descriptor', { mortgageDescriptor: '' }],
    ['a descriptor over 22 characters', { mortgageDescriptor: 'x'.repeat(23) }],
  ])('rejects %s', (_label, change) => {
    expect(gatewaySchema.safeParse({ ...valid, ...change }).success).toBe(false)
  })

  it('needs a descriptor for the Realtor CRM only when it is enabled', () => {
    expect(gatewaySchema.safeParse({ ...valid, realtorEnabled: true, realtorDescriptor: '' }).success).toBe(
      false,
    )
    expect(
      gatewaySchema.safeParse({ ...valid, realtorEnabled: true, realtorDescriptor: 'CLIQ REALTOR' }).success,
    ).toBe(true)
  })
})

describe('gateway form helpers', () => {
  it('round-trips a gateway through the form', () => {
    const gateway = initialGateways[0]
    const changes = formToChanges(gatewayToForm(gateway), gateway)
    expect(changes).toMatchObject({ name: gateway.name, provider: gateway.provider, status: gateway.status })
    expect(changes.products.mortgage).toEqual(gateway.products.mortgage)
  })

  it('drops the descriptor and the webhook of a product that is turned off', () => {
    const gateway = initialGateways[0]
    const form = { ...gatewayToForm(gateway), realtorEnabled: false }
    expect(formToChanges(form, gateway).products.realtor).toEqual({
      enabled: false,
      statementDescriptor: '',
      webhookStatus: 'NOT_SET_UP',
    })
  })

  it('masks credentials by provider and never carries a real one', () => {
    expect(maskFor('STRIPE')).toMatch(/•/)
    expect(maskFor('CHARGEBEE')).toMatch(/•/)
    expect(maskFor('MANUAL')).toBe('Not needed')
  })

  it('finds a name another gateway has, without regard to case, and not the gateway’s own', () => {
    expect(gatewayNameTaken(initialGateways, 'STRIPE: PLATFORM ACCOUNT')).toBe(true)
    expect(gatewayNameTaken(initialGateways, 'Stripe: platform account', GATEWAY_IDS.stripePlatform)).toBe(
      false,
    )
    expect(gatewayNameTaken(initialGateways, 'Something new')).toBe(false)
  })
})
