import { describe, expect, it } from 'vitest'
import {
  addDays,
  annualSaving,
  cardBrand,
  chargeOutcome,
  creditAmount,
  currentSubscription,
  daysUntil,
  displayStatus,
  isExpired,
  isOverdue,
  isPayable,
  groupModules,
  largestPool,
  luhnValid,
  methodProblem,
  methodTitle,
  money,
  moneyShort,
  monthlyEquivalent,
  nextInvoiceNumber,
  outstanding,
  periodUsage,
  planChangeBlockers,
  seatRequestProblem,
  planPrice,
  renewalEstimate,
  thresholdFor,
  walletAfter,
} from '@/features/team-admin/billing/billing-model'
import { usageWallets } from '@/mocks/modules/financial-governance'
import { subscriptionPlans } from '@/mocks/modules/tenant-management'

const NOW = Date.parse('2026-10-20T16:00:00Z')
const plan = (id: string) => subscriptionPlans.find((p) => p.id === id)!
const inv = (over: Partial<{ status: string; dueAt: string; amountDue: number }> = {}) => ({
  status: 'OPEN',
  dueAt: '2026-10-25T23:59:00Z',
  amountDue: 100,
  ...over,
})

describe('money and dates', () => {
  it('writes dollars with cents, and whole dollars when short', () => {
    expect(money(0)).toBe('$0.00')
    expect(money(1249.17)).toBe('$1,249.17')
    expect(money(-69.9)).toBe('-$69.90')
    expect(moneyShort(699)).toBe('$699')
    expect(moneyShort(163.5)).toBe('$163.50')
  })
  it('adds days across a month and counts days until', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysUntil('2026-10-20', '2026-10-31')).toBe(11)
    expect(daysUntil('2026-10-20', '2026-10-01')).toBe(0)
  })
})

describe('plans and the renewal estimate', () => {
  it('prices a plan for a cycle, and the monthly equivalent and the saving of paying yearly', () => {
    const p = plan('plan_platinum')
    expect(planPrice(p, 'MONTHLY')).toBe(699)
    expect(planPrice(p, 'ANNUAL')).toBe(6990)
    expect(monthlyEquivalent(p, 'ANNUAL')).toBe(582.5)
    expect(monthlyEquivalent(p, 'MONTHLY')).toBe(699)
    expect(annualSaving(p)).toBe(17)
    expect(annualSaving({ priceMonthly: 0, priceAnnual: 0 })).toBe(0)
  })
  it('works out the next invoice from the plan and the add-ons, as the sample does', () => {
    const e = renewalEstimate(
      { billingCycle: 'MONTHLY', currentPeriodEnd: '2026-10-31', status: 'ACTIVE' },
      null,
      plan('plan_platinum'),
      [
        { priceMonthly: 49, status: 'ACTIVE' },
        { priceMonthly: 0, status: 'TRIAL' },
        { priceMonthly: 30, status: 'ENDED' },
      ],
      0,
    )
    expect(e).toEqual({ plan: 699, addons: 49, seats: 0, total: 748, renewsOn: '2026-11-01' })
  })
  it('adds the seats bought since, and prices a yearly cycle twelve months of add-ons and seats', () => {
    const e = renewalEstimate(
      { billingCycle: 'MONTHLY', currentPeriodEnd: '2026-10-31', status: 'ACTIVE' },
      'ANNUAL',
      plan('plan_platinum'),
      [{ priceMonthly: 49, status: 'ACTIVE' }],
      2,
    )
    expect(e.plan).toBe(6990)
    expect(e.addons).toBe(588)
    expect(e.seats).toBe(936)
    expect(e.total).toBe(8514)
    expect(
      renewalEstimate(
        { billingCycle: 'MONTHLY', currentPeriodEnd: '2026-10-31', status: 'ACTIVE' },
        null,
        plan('plan_bronze'),
        [],
        -3,
      ).seats,
    ).toBe(0)
  })
  it('picks the subscription in force: the newest not cancelled, else the newest', () => {
    const sub = (id: string, status: string, startedAt: string) => ({ id, status, startedAt })
    expect(
      currentSubscription([
        sub('a', 'CANCELLED', '2026-03-03T00:00:00Z'),
        sub('b', 'ACTIVE', '2026-08-20T00:00:00Z'),
      ])?.id,
    ).toBe('b')
    expect(
      currentSubscription([
        sub('a', 'CANCELLED', '2026-03-03T00:00:00Z'),
        sub('c', 'CANCELLED', '2026-05-03T00:00:00Z'),
      ])?.id,
    ).toBe('c')
    expect(currentSubscription([])).toBeNull()
  })
})

describe('invoices', () => {
  it('knows when an invoice is unpaid and when it is late', () => {
    expect(isPayable(inv())).toBe(true)
    expect(isPayable(inv({ status: 'PAST_DUE' }))).toBe(true)
    expect(isPayable(inv({ status: 'PAID', amountDue: 0 }))).toBe(false)
    expect(isPayable(inv({ status: 'PARTIALLY_REFUNDED', amountDue: 0 }))).toBe(false)
    expect(isOverdue(inv(), NOW)).toBe(false)
    expect(isOverdue(inv({ dueAt: '2026-10-19T23:59:00Z' }), NOW)).toBe(true)
    expect(isOverdue(inv({ status: 'PAID', amountDue: 0, dueAt: '2026-01-01T00:00:00Z' }), NOW)).toBe(false)
  })
  it('shows an open invoice past its due date as overdue, and leaves other statuses', () => {
    expect(displayStatus(inv({ dueAt: '2026-10-01T00:00:00Z' }), NOW)).toBe('OVERDUE')
    expect(displayStatus(inv(), NOW)).toBe('OPEN')
    expect(displayStatus(inv({ status: 'PAST_DUE' }), NOW)).toBe('PAST_DUE')
  })
  it('adds up what is owed, ignoring paid invoices', () => {
    expect(
      outstanding([
        inv(),
        inv({ amountDue: 63.5, status: 'PAST_DUE' }),
        inv({ status: 'PAID', amountDue: 0 }),
      ]),
    ).toBe(163.5)
    expect(outstanding([])).toBe(0)
    expect(outstanding([inv({ amountDue: 0.1 }), inv({ amountDue: 0.2 })])).toBe(0.3)
  })
  it('numbers the next invoice after the highest in the series', () => {
    expect(
      nextInvoiceNumber([{ invoiceNumber: 'INV-2026-1025' }, { invoiceNumber: 'INV-2026-1003' }], '2026'),
    ).toBe('INV-2026-1026')
    expect(nextInvoiceNumber([], '2027')).toBe('INV-2027-1001')
    expect(nextInvoiceNumber([{ invoiceNumber: 'odd' }], '2026')).toBe('INV-2026-1001')
  })
})

describe('wallets', () => {
  it('raises the alert levels at 80, 95 and 100 percent of the advance, as the sample does', () => {
    expect(thresholdFor(100, 500)).toBe('NONE')
    expect(thresholdFor(0, 500)).toBe('NONE')
    expect(thresholdFor(-399, 500)).toBe('NONE')
    expect(thresholdFor(-400, 500)).toBe('80')
    expect(thresholdFor(-475, 500)).toBe('95')
    expect(thresholdFor(-500, 500)).toBe('100')
    expect(thresholdFor(-1, 0)).toBe('100')
    for (const w of usageWallets)
      expect(thresholdFor(w.balance, w.advanceCreditLimit), w.id).toBe(w.thresholdState)
  })
  it('works out a wallet’s figures from its balance, matching the sample', () => {
    for (const w of usageWallets) {
      const after = walletAfter(w, w.balance, w.updatedAt)
      expect([w.id, after.advanceCreditUsed, after.advanceCreditUsedPercent, after.isAutoLocked]).toEqual([
        w.id,
        w.advanceCreditUsed,
        w.advanceCreditUsedPercent,
        w.isAutoLocked,
      ])
    }
  })
  it('locks at 100 percent, keeps the day it locked, and unlocks when credits cover the advance', () => {
    const base = { advanceCreditLimit: 500, balance: 0, isAutoLocked: false, lockedAt: null as string | null }
    const locked = walletAfter(base, -500, '2026-10-08T04:00:00Z')
    expect(locked).toMatchObject({
      isAutoLocked: true,
      lockedAt: '2026-10-08T04:00:00Z',
      thresholdState: '100',
    })
    expect(
      walletAfter(
        { ...base, balance: -500, isAutoLocked: true, lockedAt: locked.lockedAt },
        -600,
        '2026-10-09T00:00:00Z',
      ).lockedAt,
    ).toBe('2026-10-08T04:00:00Z')
    expect(
      walletAfter(
        { ...base, balance: -500, isAutoLocked: true, lockedAt: locked.lockedAt },
        500,
        '2026-10-20T00:00:00Z',
      ),
    ).toMatchObject({
      isAutoLocked: false,
      lockedAt: null,
      thresholdState: 'NONE',
      advanceCreditUsed: 0,
    })
  })
  it('shows how much of the period’s credit is used, never above 100', () => {
    expect(periodUsage({ includedAllocation: 7500, purchasedCredits: 5000, consumedThisPeriod: 9080 })).toBe(
      73,
    )
    expect(periodUsage({ includedAllocation: 1000, purchasedCredits: 0, consumedThisPeriod: 1500 })).toBe(100)
    expect(periodUsage({ includedAllocation: 0, purchasedCredits: 0, consumedThisPeriod: 5 })).toBe(0)
  })
  it('writes big token counts in millions', () => {
    expect(creditAmount('AI_TOKENS', 1_500_000)).toBe('1.5M')
    expect(creditAmount('AI_TOKENS', 200_000)).toBe('200,000')
    expect(creditAmount('SMS_CREDITS', 1000)).toBe('1,000')
  })
})

describe('payment methods', () => {
  it('checks a card number with the Luhn rule, ignoring spaces and dashes', () => {
    expect(luhnValid('4242 4242 4242 4242')).toBe(true)
    expect(luhnValid('4242-4242-4242-4242')).toBe(true)
    expect(luhnValid('4242 4242 4242 4241')).toBe(false)
    expect(luhnValid('')).toBe(false)
    expect(luhnValid('1234')).toBe(false)
    expect(luhnValid('abcd efgh ijkl mnop')).toBe(false)
  })
  it('recognises the brand from the first digits', () => {
    expect(cardBrand('4242424242424242')).toBe('Visa')
    expect(cardBrand('5555555555554444')).toBe('Mastercard')
    expect(cardBrand('378282246310005')).toBe('American Express')
    expect(cardBrand('6011111111111117')).toBe('Discover')
    expect(cardBrand('9999')).toBe('Card')
  })
  it('knows when a card has expired: the month of expiry is still good', () => {
    expect(isExpired({ expMonth: 10, expYear: 2026 }, '2026-10-20')).toBe(false)
    expect(isExpired({ expMonth: 9, expYear: 2026 }, '2026-10-20')).toBe(true)
    expect(isExpired({ expMonth: 12, expYear: 2025 }, '2026-01-01')).toBe(true)
    expect(isExpired({ expMonth: null, expYear: null }, '2026-10-20')).toBe(false)
  })
  it('names a method and says why it cannot be used', () => {
    const card = {
      id: 'm',
      tenantId: 't',
      kind: 'CARD' as const,
      brand: 'Visa',
      last4: '4242',
      expMonth: 1,
      expYear: 2020,
      holder: null,
      bankName: null,
      isDefault: false,
      addedByUserId: null,
      addedAt: '',
      source: 'ADDED' as const,
    }
    expect(methodTitle(card)).toBe('Visa ending 4242')
    expect(methodTitle({ ...card, kind: 'BANK', bankName: 'Chase' })).toBe('Chase ending 4242')
    expect(methodTitle({ ...card, kind: 'BANK', bankName: null })).toBe('Bank account ending 4242')
    expect(methodProblem(card, '2026-10-20')).toBe('This card has expired.')
    expect(methodProblem({ ...card, expYear: 2030 }, '2026-10-20')).toBeNull()
  })
  it('declines the test numbers ending 0002 and 9995, and accepts the rest', () => {
    expect(chargeOutcome({ last4: '0002' })).toEqual({ ok: false, reason: 'Card declined (mock)' })
    expect(chargeOutcome({ last4: '9995' })).toEqual({ ok: false, reason: 'Insufficient funds (mock)' })
    expect(chargeOutcome({ last4: '4242' })).toEqual({ ok: true })
  })
})

describe('plan changes', () => {
  const ok = { status: 'ACTIVE', maxUsers: 30, verticalsAllowed: ['MORTGAGE', 'REALTOR'], resellerId: null }
  it('allows a plan that fits', () => {
    expect(
      planChangeBlockers({
        plan: ok,
        tenantVerticals: ['MORTGAGE'],
        tenantResellerId: null,
        largestSeatPool: 16,
      }),
    ).toEqual([])
  })
  it('lists every reason a plan does not fit', () => {
    const blockers = planChangeBlockers({
      plan: { status: 'RETIRED', maxUsers: 5, verticalsAllowed: ['MORTGAGE'], resellerId: 'reseller_002' },
      tenantVerticals: ['MORTGAGE', 'REALTOR'],
      tenantResellerId: 'reseller_001',
      largestSeatPool: 8,
    })
    expect(blockers).toHaveLength(4)
    expect(blockers.join(' ')).toMatch(/not offered/)
    expect(blockers.join(' ')).toMatch(/another partner/)
    expect(blockers.join(' ')).toMatch(/every CRM/)
    expect(blockers.join(' ')).toMatch(/allows 5 users/)
  })
  it('lets the partner’s own package be chosen by the partner’s accounts', () => {
    expect(
      planChangeBlockers({
        plan: { ...ok, resellerId: 'reseller_001' },
        tenantVerticals: ['REALTOR'],
        tenantResellerId: 'reseller_001',
        largestSeatPool: 1,
      }),
    ).toEqual([])
  })
  it('finds the largest seat pool', () => {
    expect(largestPool([{ purchased: 8 }, { purchased: 16 }])).toBe(16)
    expect(largestPool([])).toBe(0)
  })
})

describe('asking for extra seats', () => {
  const ask = (extra: number, over: Partial<Parameters<typeof seatRequestProblem>[0]> = {}) =>
    seatRequestProblem({ extra, purchased: 16, maxUsers: 30, planName: 'Platinum', ...over })
  it('accepts the seats that are missing, up to what the plan allows', () => {
    expect(ask(2)).toBeNull()
    expect(ask(1)).toBeNull()
    expect(ask(14)).toBeNull()
  })
  it('counts the extra seats on top of the seats already bought', () => {
    // 16 seats and a limit of 30: 14 more fit, 15 do not
    expect(ask(15)).toMatch(/at most 14 more seats/)
    expect(ask(14, { purchased: 29 })).toMatch(/at most 1 more seat./)
  })
  it('refuses zero, negative and fractions', () => {
    expect(ask(0)).toBe('Ask for at least 1 extra seat.')
    expect(ask(-3)).toBe('Ask for at least 1 extra seat.')
    expect(ask(1.5)).toBe('Enter a whole number of extra seats.')
    expect(ask(Number.NaN)).toBe('Enter a whole number of extra seats.')
  })
  it('says so when every user the plan allows is already bought', () => {
    expect(ask(1, { purchased: 30 })).toMatch(/all of them are already bought/)
    expect(ask(1, { purchased: 40 })).toMatch(/all of them are already bought/)
  })
  it('has no ceiling when the plan is unknown', () => {
    expect(ask(500, { maxUsers: null })).toBeNull()
  })
})

describe('grouping the modules', () => {
  const row = (id: string, status: string, inPlan = false) => ({ id, status, inPlan })
  const rows = [
    row('a', 'ACTIVE', true),
    row('b', 'TRIAL'),
    row('c', 'OFF'),
    row('d', 'OFF'),
    row('e', 'SUSPENDED'),
    row('f', 'OFF', true),
  ]
  const ids = (list: Array<{ id: string }>) => list.map((m) => m.id)
  it('puts what the organization has, or the plan includes, in the plan', () => {
    const g = groupModules(rows, [])
    expect(ids(g.PLAN)).toEqual(['a', 'b', 'e', 'f'])
    expect(ids(g.REQUEST)).toEqual(['c', 'd'])
    expect(g.REQUESTED).toEqual([])
  })
  it('lists a module with a waiting request under Requested, and keeps it in Request until it is switched on', () => {
    const g = groupModules(rows, [{ kind: 'ADDON_ADD', targetId: 'c', status: 'PENDING' }])
    expect(ids(g.REQUESTED)).toEqual(['c'])
    expect(ids(g.REQUEST)).toEqual(['c', 'd'])
  })
  it('keeps a module whose removal was asked for in the plan, and lists it as requested', () => {
    const g = groupModules(rows, [{ kind: 'ADDON_REMOVE', targetId: 'b', status: 'PENDING' }])
    expect(ids(g.REQUESTED)).toEqual(['b'])
    expect(ids(g.PLAN)).toContain('b')
  })
  it('ignores withdrawn requests, plan and seat requests', () => {
    const g = groupModules(rows, [
      { kind: 'ADDON_ADD', targetId: 'c', status: 'CANCELLED' },
      { kind: 'PLAN', targetId: 'c', status: 'PENDING' },
      { kind: 'SEATS', targetId: 'c', status: 'PENDING' },
    ])
    expect(g.REQUESTED).toEqual([])
  })
  it('handles no modules at all', () => {
    expect(groupModules([], [])).toEqual({ PLAN: [], REQUESTED: [], REQUEST: [] })
  })
})
