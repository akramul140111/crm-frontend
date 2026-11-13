import { describe, expect, it } from 'vitest'
import {
  autoPaymentSet,
  autoRenewSet,
  billingCycleSet,
  billingReducer,
  changeCancelled,
  changeRequested,
  creditsPurchased,
  defaultMethodSet,
  invoicePaid,
  makeInitialBillingState,
  methodAdded,
  methodRemoved,
  requestPaid,
  type BillingState,
} from '@/redux/team-admin/billing-slice'

const AT = '2026-10-20T16:00:00Z'
const fresh = makeInitialBillingState()
const stamp = (tenantId: string) => ({ tenantId, byUserId: 'user_x', at: AT })
const apply = (state: BillingState, ...actions: Parameters<typeof billingReducer>[1][]) =>
  actions.reduce((s, a) => billingReducer(s, a), state)
const methodOf = (state: BillingState, tenantId: string) =>
  state.methods.find((m) => m.tenantId === tenantId)!
const addMethod = (tenantId: string, last4: string, over: Partial<Parameters<typeof methodAdded>[0]> = {}) =>
  methodAdded({
    ...stamp(tenantId),
    kind: 'CARD',
    brand: 'Visa',
    last4,
    expMonth: 12,
    expYear: 2030,
    holder: 'A. Person',
    bankName: null,
    makeDefault: false,
    ...over,
  })

describe('the sample', () => {
  it('starts from the sample records, with the saved methods recognised from the payments made', () => {
    expect(fresh.subscriptions).toHaveLength(8)
    expect(fresh.invoices).toHaveLength(25)
    expect(fresh.payments).toHaveLength(27)
    expect(fresh.wallets).toHaveLength(21)
    expect(fresh.changes).toEqual([])
    expect(fresh.subscriptions.every((s) => s.pendingBillingCycle === null)).toBe(true)
    const t1 = fresh.methods.filter((m) => m.tenantId === 'tenant_001')
    expect(t1).toHaveLength(1)
    expect(t1[0]).toMatchObject({ kind: 'CARD', last4: '0000', isDefault: true, source: 'HISTORY' })
    expect(fresh.methods.find((m) => m.tenantId === 'tenant_003')).toMatchObject({
      kind: 'BANK',
      isDefault: true,
    })
    expect(fresh.methods.some((m) => m.tenantId === 'tenant_005')).toBe(false)
  })
  it('keeps one default method for each organization', () => {
    for (const t of ['tenant_001', 'tenant_002', 'tenant_003', 'tenant_004', 'tenant_006', 'tenant_007']) {
      expect(fresh.methods.filter((m) => m.tenantId === t && m.isDefault)).toHaveLength(1)
    }
  })
})

describe('subscription', () => {
  it('turns auto-renew on and off for an active or trial subscription only', () => {
    const off = apply(
      fresh,
      autoRenewSet({ ...stamp('tenant_001'), subscriptionId: 'subscription_001', autoRenew: false }),
    )
    expect(off.subscriptions.find((s) => s.id === 'subscription_001')!.autoRenew).toBe(false)
    expect(
      apply(
        fresh,
        autoRenewSet({ ...stamp('tenant_007'), subscriptionId: 'subscription_008', autoRenew: false }),
      ).subscriptions.find((s) => s.id === 'subscription_008')!.autoRenew,
    ).toBe(true)
    expect(
      apply(
        fresh,
        autoRenewSet({ ...stamp('tenant_006'), subscriptionId: 'subscription_006', autoRenew: true }),
      ).subscriptions.find((s) => s.id === 'subscription_006')!.autoRenew,
    ).toBe(false)
    expect(
      apply(
        fresh,
        autoRenewSet({ ...stamp('tenant_005'), subscriptionId: 'subscription_005', autoRenew: false }),
      ).subscriptions.find((s) => s.id === 'subscription_005')!.autoRenew,
    ).toBe(false)
  })
  it('does not touch another organization’s subscription', () => {
    expect(
      apply(
        fresh,
        autoRenewSet({ ...stamp('tenant_002'), subscriptionId: 'subscription_001', autoRenew: false }),
      ),
    ).toBe(fresh)
  })
  it('puts a billing cycle change off to the next renewal, and withdraws it when asked for the current cycle', () => {
    const asked = apply(
      fresh,
      billingCycleSet({ ...stamp('tenant_001'), subscriptionId: 'subscription_001', cycle: 'ANNUAL' }),
    )
    const sub = asked.subscriptions.find((s) => s.id === 'subscription_001')!
    expect(sub).toMatchObject({ billingCycle: 'MONTHLY', pendingBillingCycle: 'ANNUAL' })
    const back = apply(
      asked,
      billingCycleSet({ ...stamp('tenant_001'), subscriptionId: 'subscription_001', cycle: 'MONTHLY' }),
    )
    expect(back.subscriptions.find((s) => s.id === 'subscription_001')!.pendingBillingCycle).toBeNull()
  })
  it('does not change the cycle of a trial or a suspended subscription', () => {
    expect(
      apply(
        fresh,
        billingCycleSet({ ...stamp('tenant_005'), subscriptionId: 'subscription_005', cycle: 'ANNUAL' }),
      ),
    ).toBe(fresh)
    expect(
      apply(
        fresh,
        billingCycleSet({ ...stamp('tenant_007'), subscriptionId: 'subscription_008', cycle: 'ANNUAL' }),
      ),
    ).toBe(fresh)
  })
})

describe('requests for a plan or a module', () => {
  const ask = (kind: 'PLAN' | 'ADDON_ADD' | 'ADDON_REMOVE', targetId: string, tenantId = 'tenant_001') =>
    changeRequested({ ...stamp(tenantId), kind, targetId, note: ' please ' })
  it('records a plan request with the next id and a trimmed note', () => {
    const next = apply(fresh, ask('PLAN', 'plan_enterprise'))
    expect(next.changes).toEqual([
      {
        id: 'billing_request_001',
        tenantId: 'tenant_001',
        kind: 'PLAN',
        targetId: 'plan_enterprise',
        quantity: null,
        note: 'please',
        status: 'PENDING',
        requestedByUserId: 'user_x',
        requestedAt: AT,
      },
    ])
  })
  it('refuses the plan the organization already has, an unknown plan, and a second request for the same thing', () => {
    expect(apply(fresh, ask('PLAN', 'plan_platinum'))).toBe(fresh)
    expect(apply(fresh, ask('PLAN', 'plan_nope'))).toBe(fresh)
    const once = apply(fresh, ask('PLAN', 'plan_gold'))
    expect(apply(once, ask('PLAN', 'plan_gold')).changes).toHaveLength(1)
    expect(apply(once, ask('PLAN', 'plan_enterprise')).changes).toHaveLength(2)
  })
  it('asks for a module only when it is an add-on or optional and not already on', () => {
    expect(apply(fresh, ask('ADDON_ADD', 'module_marketing_tools')).changes).toHaveLength(1)
    expect(apply(fresh, ask('ADDON_ADD', 'module_esignature'))).toBe(fresh)
    expect(apply(fresh, ask('ADDON_ADD', 'module_screen_share'))).toBe(fresh)
    expect(apply(fresh, ask('ADDON_ADD', 'module_mortgage_crm'))).toBe(fresh)
    expect(apply(fresh, ask('ADDON_ADD', 'module_nope'))).toBe(fresh)
  })
  it('asks to remove a module only when it is on', () => {
    expect(apply(fresh, ask('ADDON_REMOVE', 'module_screen_share')).changes).toHaveLength(1)
    expect(apply(fresh, ask('ADDON_REMOVE', 'module_esignature'))).toBe(fresh)
    expect(apply(fresh, ask('ADDON_REMOVE', 'module_marketing_tools'))).toBe(fresh)
  })
  it('withdraws a waiting request, once, and only for its own organization', () => {
    const asked = apply(fresh, ask('PLAN', 'plan_gold'))
    const id = asked.changes[0].id
    expect(apply(asked, changeCancelled({ ...stamp('tenant_002'), id }))).toBe(asked)
    const withdrawn = apply(asked, changeCancelled({ ...stamp('tenant_001'), id }))
    expect(withdrawn.changes[0].status).toBe('CANCELLED')
    expect(apply(withdrawn, changeCancelled({ ...stamp('tenant_001'), id }))).toBe(withdrawn)
    expect(apply(withdrawn, ask('PLAN', 'plan_gold')).changes).toHaveLength(2)
  })
})

describe('requests for extra seats', () => {
  const seats = (targetId: string, quantity: number | undefined, tenantId = 'tenant_001') =>
    changeRequested({ ...stamp(tenantId), kind: 'SEATS', targetId, quantity, note: null })
  it('records only the extra seats asked for, not a new total', () => {
    const next = apply(fresh, seats('MORTGAGE', 2))
    expect(next.changes).toEqual([
      expect.objectContaining({ kind: 'SEATS', targetId: 'MORTGAGE', quantity: 2, status: 'PENDING' }),
    ])
  })
  it('refuses no number, zero, negative, fractions and a number no plan could hold', () => {
    for (const q of [undefined, 0, -1, 1.5, Number.NaN, 31])
      expect(apply(fresh, seats('MORTGAGE', q))).toBe(fresh)
  })
  it('refuses a CRM that is not one of the two, and a second waiting request for the same CRM', () => {
    expect(apply(fresh, seats('BANK', 2))).toBe(fresh)
    const once = apply(fresh, seats('MORTGAGE', 2))
    expect(apply(once, seats('MORTGAGE', 1))).toBe(once)
    expect(apply(once, seats('REALTOR', 1)).changes).toHaveLength(2)
  })
  it('can be asked again after it is withdrawn', () => {
    const once = apply(fresh, seats('MORTGAGE', 2))
    const withdrawn = apply(once, changeCancelled({ ...stamp('tenant_001'), id: once.changes[0].id }))
    expect(apply(withdrawn, seats('MORTGAGE', 3)).changes.map((c) => c.quantity)).toEqual([2, 3])
  })
})

describe('paying an invoice', () => {
  const pay = (state: BillingState, over: Partial<Parameters<typeof invoicePaid>[0]> = {}) =>
    apply(
      state,
      invoicePaid({
        ...stamp('tenant_004'),
        invoiceId: 'invoice_016',
        methodId: methodOf(state, 'tenant_004').id,
        amount: 349,
        ...over,
      }),
    )
  it('pays an invoice in full: the invoice is paid, with a payment against it', () => {
    const next = pay(fresh)
    const invoice = next.invoices.find((i) => i.id === 'invoice_016')!
    expect(invoice).toMatchObject({ status: 'PAID', amountPaid: 349, amountDue: 0, paidAt: AT })
    const payment = next.payments.at(-1)!
    expect(payment).toMatchObject({
      invoiceId: 'invoice_016',
      type: 'CHARGE',
      status: 'SUCCEEDED',
      amount: 349,
      gateway: 'CHARGEBEE',
      recordedByUserId: 'user_x',
      id: 'payment_028',
    })
    expect(fresh.invoices.find((i) => i.id === 'invoice_016')!.status).toBe('OPEN')
  })
  it('pays in part, leaving the rest due, and then pays the rest', () => {
    const part = pay(fresh, { amount: 100.5 })
    expect(part.invoices.find((i) => i.id === 'invoice_016')).toMatchObject({
      status: 'OPEN',
      amountPaid: 100.5,
      amountDue: 248.5,
    })
    const rest = pay(part, { amount: 248.5 })
    expect(rest.invoices.find((i) => i.id === 'invoice_016')).toMatchObject({ status: 'PAID', amountDue: 0 })
  })
  it('refuses a payment that is not valid and changes nothing', () => {
    for (const over of [
      { amount: 0 },
      { amount: -5 },
      { amount: 349.01 },
      { amount: Number.NaN },
      { methodId: 'nope' },
      { invoiceId: 'invoice_001' },
      { invoiceId: 'invoice_999' },
    ]) {
      expect(pay(fresh, over)).toBe(fresh)
    }
    expect(pay(fresh, { tenantId: 'tenant_001' })).toBe(fresh)
  })
  it('does not use a method of another organization', () => {
    expect(pay(fresh, { methodId: methodOf(fresh, 'tenant_001').id })).toBe(fresh)
  })
  it('does not use a card that has expired', () => {
    const withOld = apply(fresh, addMethod('tenant_004', '1111', { expMonth: 1, expYear: 2020 }))
    const old = withOld.methods.find((m) => m.last4 === '1111')!
    expect(pay(withOld, { methodId: old.id })).toBe(withOld)
  })
  it('records a declined payment and leaves the invoice as it was', () => {
    const withBad = apply(fresh, addMethod('tenant_004', '0002'))
    const bad = withBad.methods.find((m) => m.last4 === '0002')!
    const next = pay(withBad, { methodId: bad.id })
    expect(next.invoices.find((i) => i.id === 'invoice_016')).toMatchObject({
      status: 'OPEN',
      amountPaid: 0,
      amountDue: 349,
    })
    expect(next.payments.at(-1)).toMatchObject({
      status: 'FAILED',
      failureReason: 'Card declined (mock)',
      amount: 349,
    })
    const noFunds = apply(withBad, addMethod('tenant_004', '9995'))
    const nf = noFunds.methods.find((m) => m.last4 === '9995')!
    expect(pay(noFunds, { methodId: nf.id }).payments.at(-1)!.failureReason).toBe('Insufficient funds (mock)')
  })
  it('wakes a suspended subscription once nothing is overdue', () => {
    const ok = apply(
      fresh,
      invoicePaid({
        ...stamp('tenant_007'),
        invoiceId: 'invoice_025',
        methodId: methodOf(fresh, 'tenant_007').id,
        amount: 163.5,
      }),
    )
    expect(ok.invoices.find((i) => i.id === 'invoice_025')!.status).toBe('PAID')
    expect(ok.subscriptions.find((s) => s.id === 'subscription_008')!.status).toBe('ACTIVE')
  })
  it('keeps a suspended subscription suspended after a partial payment', () => {
    const part = apply(
      fresh,
      invoicePaid({
        ...stamp('tenant_007'),
        invoiceId: 'invoice_025',
        methodId: methodOf(fresh, 'tenant_007').id,
        amount: 50,
      }),
    )
    expect(part.subscriptions.find((s) => s.id === 'subscription_008')!.status).toBe('SUSPENDED')
  })
  it('rounds to cents', () => {
    const next = pay(fresh, { amount: 0.1 + 0.2 })
    expect(next.invoices.find((i) => i.id === 'invoice_016')!.amountPaid).toBe(0.3)
  })
})

describe('paying a payment request', () => {
  it('pays the invoice the request is for, and marks the request paid', () => {
    const next = apply(
      fresh,
      requestPaid({
        ...stamp('tenant_007'),
        requestId: 'payment_request_002',
        methodId: methodOf(fresh, 'tenant_007').id,
      }),
    )
    expect(next.requests.find((r) => r.id === 'payment_request_002')).toMatchObject({
      status: 'PAID',
      paidAt: AT,
    })
    expect(next.invoices.find((i) => i.id === 'invoice_025')).toMatchObject({ status: 'PAID', amountDue: 0 })
    expect(next.payments.at(-1)).toMatchObject({
      invoiceId: 'invoice_025',
      amount: 163.5,
      status: 'SUCCEEDED',
    })
  })
  it('pays a request that has no invoice as a payment on the account', () => {
    const withMethod = apply(fresh, addMethod('tenant_005', '4242'))
    const next = apply(
      withMethod,
      requestPaid({
        ...stamp('tenant_005'),
        requestId: 'payment_request_003',
        methodId: withMethod.methods.find((m) => m.tenantId === 'tenant_005')!.id,
      }),
    )
    expect(next.requests.find((r) => r.id === 'payment_request_003')!.status).toBe('PAID')
    expect(next.payments.at(-1)).toMatchObject({ invoiceId: null, amount: 129, status: 'SUCCEEDED' })
  })
  it('leaves the request waiting when the payment is declined', () => {
    const withBad = apply(fresh, addMethod('tenant_007', '0002'))
    const bad = withBad.methods.find((m) => m.last4 === '0002')!
    const next = apply(
      withBad,
      requestPaid({ ...stamp('tenant_007'), requestId: 'payment_request_002', methodId: bad.id }),
    )
    expect(next.requests.find((r) => r.id === 'payment_request_002')!.status).toBe('SENT')
    expect(next.payments.at(-1)).toMatchObject({ status: 'FAILED' })
  })
  it('does nothing for a request already paid, one of another organization or an unknown one', () => {
    const m = methodOf(fresh, 'tenant_007').id
    expect(
      apply(fresh, requestPaid({ ...stamp('tenant_007'), requestId: 'payment_request_001', methodId: m })),
    ).toBe(fresh)
    expect(
      apply(
        fresh,
        requestPaid({
          ...stamp('tenant_001'),
          requestId: 'payment_request_002',
          methodId: methodOf(fresh, 'tenant_001').id,
        }),
      ),
    ).toBe(fresh)
    expect(apply(fresh, requestPaid({ ...stamp('tenant_007'), requestId: 'nope', methodId: m }))).toBe(fresh)
  })
})

describe('buying credits', () => {
  const buy = (state: BillingState, over: Partial<Parameters<typeof creditsPurchased>[0]> = {}) =>
    apply(
      state,
      creditsPurchased({
        ...stamp('tenant_007'),
        walletId: 'wallet_019',
        packageId: 'credit_package_002',
        methodId: methodOf(state, 'tenant_007').id,
        ...over,
      }),
    )
  it('adds the credits, unlocks a locked wallet, and records an invoice, a payment and a ledger line', () => {
    const next = buy(fresh)
    const wallet = next.wallets.find((w) => w.id === 'wallet_019')!
    expect(wallet).toMatchObject({
      balance: 4500,
      purchasedCredits: 5000,
      advanceCreditUsed: 0,
      advanceCreditUsedPercent: 0,
      thresholdState: 'NONE',
      isAutoLocked: false,
      lockedAt: null,
    })
    const invoice = next.invoices.at(-1)!
    expect(invoice).toMatchObject({
      invoiceType: 'CREDIT_PURCHASE',
      total: 100,
      status: 'PAID',
      amountDue: 0,
      invoiceNumber: 'INV-2026-1026',
      billedBy: 'PLATFORM',
    })
    expect(next.items.at(-1)).toMatchObject({
      invoiceId: invoice.id,
      itemType: 'CREDIT_PURCHASE',
      creditPackageId: 'credit_package_002',
      amount: 100,
    })
    const payment = next.payments.at(-1)!
    expect(payment).toMatchObject({ invoiceId: invoice.id, amount: 100, status: 'SUCCEEDED' })
    expect(next.ledger.at(-1)).toMatchObject({
      walletId: 'wallet_019',
      entryType: 'CREDIT_PURCHASE',
      amount: 5000,
      balanceAfter: 4500,
      relatedEntityId: payment.id,
      id: 'wallet_ledger_0096',
    })
  })
  it('a smaller package covers the advance only in part, so the wallet stays in its alert', () => {
    const next = buy(fresh, { packageId: 'credit_package_001' })
    expect(next.wallets.find((w) => w.id === 'wallet_019')).toMatchObject({
      balance: 500,
      thresholdState: 'NONE',
      isAutoLocked: false,
    })
    const small = billingReducer(
      { ...fresh, wallets: fresh.wallets.map((w) => (w.id === 'wallet_019' ? { ...w, balance: -1500 } : w)) },
      creditsPurchased({
        ...stamp('tenant_007'),
        walletId: 'wallet_019',
        packageId: 'credit_package_001',
        methodId: methodOf(fresh, 'tenant_007').id,
      }),
    )
    expect(small.wallets.find((w) => w.id === 'wallet_019')).toMatchObject({
      balance: -500,
      thresholdState: '100',
      isAutoLocked: true,
    })
  })
  it('bills a partner-billed organization through its partner', () => {
    const t2 = fresh.wallets.find((w) => w.tenantId === 'tenant_002' && w.creditType === 'SMS_CREDITS')!
    const next = buy(fresh, {
      ...stamp('tenant_002'),
      walletId: t2.id,
      methodId: methodOf(fresh, 'tenant_002').id,
    })
    expect(next.invoices.at(-1)).toMatchObject({ billedBy: 'RESELLER', resellerId: 'reseller_001' })
  })
  it('refuses a package of another kind of credit, another organization’s wallet and an unknown method', () => {
    expect(buy(fresh, { packageId: 'credit_package_003' })).toBe(fresh)
    expect(buy(fresh, { walletId: 'wallet_001' })).toBe(fresh)
    expect(buy(fresh, { methodId: 'nope' })).toBe(fresh)
    expect(buy(fresh, { packageId: 'nope' })).toBe(fresh)
  })
  it('records a declined payment and adds no credits', () => {
    const withBad = apply(fresh, addMethod('tenant_007', '0002'))
    const bad = withBad.methods.find((m) => m.last4 === '0002')!
    const next = buy(withBad, { methodId: bad.id })
    expect(next.wallets.find((w) => w.id === 'wallet_019')!.balance).toBe(-500)
    expect(next.invoices).toHaveLength(withBad.invoices.length)
    expect(next.ledger).toHaveLength(withBad.ledger.length)
    expect(next.payments.at(-1)).toMatchObject({ status: 'FAILED', invoiceId: null })
  })
})

describe('auto-payment', () => {
  it('turns it on and off for a wallet of the organization', () => {
    const on = apply(fresh, autoPaymentSet({ ...stamp('tenant_004'), walletId: 'wallet_010', enabled: true }))
    expect(on.wallets.find((w) => w.id === 'wallet_010')!.autoPaymentEnabled).toBe(true)
    expect(
      apply(
        on,
        autoPaymentSet({ ...stamp('tenant_004'), walletId: 'wallet_010', enabled: false }),
      ).wallets.find((w) => w.id === 'wallet_010')!.autoPaymentEnabled,
    ).toBe(false)
  })
  it('needs a saved method to turn on', () => {
    expect(
      apply(
        fresh,
        autoPaymentSet({
          ...stamp('tenant_005'),
          walletId: fresh.wallets.find((w) => w.tenantId === 'tenant_005')!.id,
          enabled: true,
        }),
      ),
    ).toBe(fresh)
  })
  it('ignores a wallet of another organization', () => {
    expect(
      apply(fresh, autoPaymentSet({ ...stamp('tenant_002'), walletId: 'wallet_010', enabled: true })),
    ).toBe(fresh)
  })
})

describe('payment methods', () => {
  it('adds a method and makes it the default when it is the first or when asked', () => {
    const first = apply(fresh, addMethod('tenant_005', '4242'))
    expect(first.methods.find((m) => m.tenantId === 'tenant_005')).toMatchObject({
      isDefault: true,
      source: 'ADDED',
      addedByUserId: 'user_x',
    })
    const second = apply(first, addMethod('tenant_005', '5555', { brand: 'Mastercard' }))
    expect(second.methods.filter((m) => m.tenantId === 'tenant_005').map((m) => m.isDefault)).toEqual([
      true,
      false,
    ])
    const third = apply(second, addMethod('tenant_005', '1881', { makeDefault: true }))
    expect(third.methods.filter((m) => m.tenantId === 'tenant_005' && m.isDefault)).toHaveLength(1)
    expect(third.methods.find((m) => m.last4 === '1881')!.isDefault).toBe(true)
  })
  it('refuses a duplicate, a bad last four, and a sixth method', () => {
    const once = apply(fresh, addMethod('tenant_005', '4242'))
    expect(apply(once, addMethod('tenant_005', '4242'))).toBe(once)
    expect(apply(once, addMethod('tenant_005', '42'))).toBe(once)
    expect(apply(once, addMethod('tenant_005', 'abcd'))).toBe(once)
    let full = once
    for (const n of ['1001', '1002', '1003', '1004']) full = apply(full, addMethod('tenant_005', n))
    expect(full.methods.filter((m) => m.tenantId === 'tenant_005')).toHaveLength(5)
    expect(apply(full, addMethod('tenant_005', '1005'))).toBe(full)
  })
  it('allows the same card in two organizations', () => {
    const next = apply(
      fresh,
      addMethod('tenant_005', '0000'),
      addMethod('tenant_002', '0000', { brand: 'Visa' }),
    )
    expect(next.methods.filter((m) => m.last4 === '0000')).toHaveLength(
      fresh.methods.filter((m) => m.last4 === '0000').length + 2,
    )
  })
  it('makes a method the default, but not one that has expired', () => {
    const two = apply(
      fresh,
      addMethod('tenant_001', '4242'),
      addMethod('tenant_001', '1111', { expMonth: 1, expYear: 2020 }),
    )
    const visa = two.methods.find((m) => m.last4 === '4242')!
    const old = two.methods.find((m) => m.last4 === '1111')!
    expect(
      apply(two, defaultMethodSet({ ...stamp('tenant_001'), id: visa.id })).methods.find(
        (m) => m.id === visa.id,
      )!.isDefault,
    ).toBe(true)
    expect(apply(two, defaultMethodSet({ ...stamp('tenant_001'), id: old.id }))).toBe(two)
    expect(apply(two, defaultMethodSet({ ...stamp('tenant_002'), id: visa.id }))).toBe(two)
  })
  it('removes a method and passes the default to another', () => {
    const two = apply(fresh, addMethod('tenant_001', '4242'))
    const first = methodOf(two, 'tenant_001')
    const next = apply(two, methodRemoved({ ...stamp('tenant_001'), id: first.id }))
    expect(next.methods.filter((m) => m.tenantId === 'tenant_001')).toHaveLength(1)
    expect(next.methods.find((m) => m.tenantId === 'tenant_001')).toMatchObject({
      last4: '4242',
      isDefault: true,
    })
  })
  it('keeps the only method while auto-renew or auto-payment needs it, and lets it go when they are off', () => {
    const only = methodOf(fresh, 'tenant_001')
    expect(apply(fresh, methodRemoved({ ...stamp('tenant_001'), id: only.id }))).toBe(fresh)
    const noAuto = apply(
      fresh,
      autoRenewSet({ ...stamp('tenant_001'), subscriptionId: 'subscription_001', autoRenew: false }),
      autoPaymentSet({ ...stamp('tenant_001'), walletId: 'wallet_001', enabled: false }),
      autoPaymentSet({ ...stamp('tenant_001'), walletId: 'wallet_002', enabled: false }),
      autoPaymentSet({ ...stamp('tenant_001'), walletId: 'wallet_003', enabled: false }),
    )
    expect(
      apply(noAuto, methodRemoved({ ...stamp('tenant_001'), id: only.id })).methods.some(
        (m) => m.tenantId === 'tenant_001',
      ),
    ).toBe(false)
  })
  it('does not remove a method of another organization', () => {
    expect(
      apply(fresh, methodRemoved({ ...stamp('tenant_002'), id: methodOf(fresh, 'tenant_001').id })),
    ).toBe(fresh)
  })
})
