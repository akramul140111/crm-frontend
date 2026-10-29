// Modules 23 (billing & finance) and 24 (financial governance: wallets, usage, ledgers, commissions, fees, revenue share)
import { table, all, at, addDays, addMinutes, r2, sha256, SNAPSHOT } from '../lib/ctx.mjs'
import { notify, audit } from '../lib/collectors.mjs'

export function run() {
  const plans = all('SubscriptionPlan')
  const tenants = all('Tenant')
  const resellers = all('Reseller')
  const P = (id) => plans.find((p) => p.id === id)

  const subs = [
    [
      'subscription_001',
      'tenant_001',
      'plan_platinum',
      null,
      'ACTIVE',
      'MONTHLY',
      'STRIPE',
      7,
      '2025-10-01',
      null,
      null,
    ],
    [
      'subscription_002',
      'tenant_002',
      'plan_summit_gold_plus',
      'reseller_001',
      'ACTIVE',
      'MONTHLY',
      'STRIPE',
      5,
      '2025-12-05',
      null,
      null,
    ],
    [
      'subscription_003',
      'tenant_003',
      'plan_enterprise',
      null,
      'ACTIVE',
      'ANNUAL',
      'CHARGEBEE',
      6,
      '2025-11-17',
      null,
      null,
    ],
    [
      'subscription_004',
      'tenant_004',
      'plan_gold',
      'reseller_001',
      'ACTIVE',
      'MONTHLY',
      'CHARGEBEE',
      4,
      '2026-02-09',
      null,
      null,
    ],
    [
      'subscription_005',
      'tenant_005',
      'plan_harbor_starter',
      'reseller_002',
      'TRIAL',
      'MONTHLY',
      'STRIPE',
      2,
      '2026-10-01',
      null,
      null,
    ],
    [
      'subscription_006',
      'tenant_006',
      'plan_gold',
      'reseller_002',
      'CANCELLED',
      'MONTHLY',
      'STRIPE',
      2,
      '2026-03-03',
      '2026-08-20',
      null,
    ],
    [
      'subscription_007',
      'tenant_006',
      'plan_bronze',
      'reseller_002',
      'ACTIVE',
      'MONTHLY',
      'STRIPE',
      2,
      '2026-08-20',
      null,
      'subscription_006',
    ],
    [
      'subscription_008',
      'tenant_007',
      'plan_bronze',
      null,
      'SUSPENDED',
      'MONTHLY',
      'STRIPE',
      2,
      '2026-04-21',
      null,
      null,
    ],
  ]
  const subRows = table(
    {
      path: '23-billing-finance/subscriptions.json',
      module: 'Billing & Finance',
      entity: 'Subscription',
      description:
        'Tenant subscriptions (direct or reseller-billed) with status, cycle, gateway, seats and downgrade chain (previousSubscriptionId).',
      fk: {
        tenantId: 'Tenant^',
        planId: 'SubscriptionPlan^',
        resellerId: 'Reseller?^',
        previousSubscriptionId: 'Subscription?',
      },
      enums: {
        status: ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'],
        billingCycle: ['MONTHLY', 'ANNUAL'],
        gateway: ['STRIPE', 'CHARGEBEE', 'MANUAL'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.5 Automated Billing Lifecycle',
        '1.2 Tier A Billing & Invoicing Automation',
        '1.2 Tier B Manage billing and collect payments',
      ],
    },
    subs.map(([id, tenantId, planId, resellerId, status, cycle, gw, seats, start, cancelled, prev]) => ({
      id,
      tenantId,
      planId,
      resellerId,
      status,
      billingCycle: cycle,
      gateway: gw,
      gatewaySubscriptionRef: `sub_mock_${id}`,
      seats,
      monthlyRecurringRevenue:
        status === 'CANCELLED' || status === 'TRIAL'
          ? 0
          : cycle === 'ANNUAL'
            ? r2(P(planId).priceAnnual / 12)
            : P(planId).priceMonthly,
      currentPeriodStart:
        status === 'CANCELLED' ? '2026-08-01' : cycle === 'ANNUAL' ? '2025-11-17' : '2026-10-01',
      currentPeriodEnd:
        status === 'CANCELLED' ? '2026-08-20' : cycle === 'ANNUAL' ? '2026-11-16' : '2026-10-31',
      startedAt: at(start, '15:00'),
      cancelledAt: cancelled ? at(cancelled, '15:00') : null,
      cancellationReason: cancelled ? 'DOWNGRADE_TO_BRONZE' : null,
      previousSubscriptionId: prev,
      trialEndsAt: status === 'TRIAL' ? at('2026-10-31', '23:59') : null,
      autoRenew: status !== 'CANCELLED',
      currency: 'USD',
    })),
  )
  const addons = [
    ['subscription_001', 'module_screen_share', 49, 'ACTIVE'],
    ['subscription_001', 'module_ai_voice', 0, 'TRIAL'],
    ['subscription_002', 'module_marketing_tools', 79, 'ACTIVE'],
    ['subscription_002', 'module_vendor_marketplace', 29, 'ACTIVE'],
    ['subscription_002', 'module_email_marketing', 59, 'ACTIVE'],
    ['subscription_004', 'module_live_transfer', 0, 'TRIAL'],
    ['subscription_006', 'module_esignature', 0, 'ENDED'],
  ]
  table(
    {
      path: '23-billing-finance/subscription-addons.json',
      module: 'Billing & Finance',
      entity: 'SubscriptionAddon',
      description: 'Add-on modules billed on a subscription (dynamic add-on pricing).',
      fk: { subscriptionId: 'Subscription^', tenantId: 'Tenant', moduleId: 'Module^' },
      enums: { status: ['ACTIVE', 'TRIAL', 'ENDED'] },
      sourceType: 'PDF',
      pdfRefs: [
        '1.5 Add-on service payment calculation',
        '1.2 Tier A Activate and deactivate add-on modules',
      ],
    },
    addons.map(([sid, mid, price, status], i) => ({
      id: `sub_addon_${String(i + 1).padStart(3, '0')}`,
      subscriptionId: sid,
      tenantId: subRows.find((s) => s.id === sid).tenantId,
      moduleId: mid,
      priceMonthly: price,
      status,
      activatedAt: at(addDays('2026-03-01', i * 15), '15:00'),
    })),
  )

  // ---------- invoices ----------
  const invoices = []
  const items = []
  const pays = []
  const adjustments = []
  let invN = 0
  const mkInv = (sid, issue, pStart, pEnd, lines, opts = {}) => {
    invN++
    const s = subRows.find((x) => x.id === sid)
    const id = `invoice_${String(invN).padStart(3, '0')}`
    lines.forEach(([type, desc, qty, unit, ref], k) =>
      items.push({
        id: `${id.replace('invoice', 'invoice_item')}_${k + 1}`,
        invoiceId: id,
        tenantId: s.tenantId,
        itemType: type,
        description: desc,
        quantity: qty,
        unitPrice: unit,
        amount: r2(qty * unit),
        moduleId: ref && ref.startsWith('module_') ? ref : null,
        creditPackageId: ref && ref.startsWith('credit_package_') ? ref : null,
      }),
    )
    const amts = lines.map(([type, , q, u]) => [type, r2(q * u)])
    const subtotal = r2(
      amts.filter(([t]) => !['DISCOUNT', 'CREDIT'].includes(t)).reduce((a, [, v]) => a + v, 0),
    )
    const discount = r2(-amts.filter(([t]) => t === 'DISCOUNT').reduce((a, [, v]) => a + v, 0))
    const credit = r2(-amts.filter(([t]) => t === 'CREDIT').reduce((a, [, v]) => a + v, 0))
    const total = r2(subtotal - discount - credit)
    const inv = {
      id,
      tenantId: s.tenantId,
      subscriptionId: sid,
      resellerId: s.resellerId,
      billedBy: s.resellerId ? 'RESELLER' : 'PLATFORM',
      invoiceNumber: `INV-2026-${String(1000 + invN)}`,
      invoiceType: opts.type || 'SUBSCRIPTION',
      periodStart: pStart,
      periodEnd: pEnd,
      issuedAt: at(issue, '06:00'),
      dueAt: at(addDays(issue, opts.dueDays ?? 10), '23:59'),
      currency: 'USD',
      subtotal,
      discountTotal: discount,
      creditTotal: credit,
      taxTotal: 0,
      total,
      amountPaid: 0,
      amountRefunded: 0,
      amountDue: total,
      status: 'OPEN',
      paidAt: null,
      anomalyFlag: null,
    }
    invoices.push(inv)
    return inv
  }
  const pay = (inv, when, amount, opts = {}) => {
    const p = {
      id: `payment_${String(pays.length + 1).padStart(3, '0')}`,
      tenantId: inv.tenantId,
      invoiceId: inv.id,
      subscriptionId: inv.subscriptionId,
      resellerId: inv.resellerId,
      type: opts.type || 'CHARGE',
      status: opts.status || 'SUCCEEDED',
      amount,
      currency: 'USD',
      gateway: opts.gateway || subRows.find((s) => s.id === inv.subscriptionId).gateway,
      method: opts.method || 'CARD',
      paymentMethodLabel:
        opts.method === 'PHONE_MANUAL'
          ? 'Card taken by phone (mock)'
          : opts.method === 'ACH'
            ? 'ACH bank transfer (mock)'
            : 'Card ending 0000 (mock)',
      gatewayTransactionRef: `txn_mock_${pays.length + 1}`,
      recordedByUserId: opts.by || null,
      failureReason: opts.status === 'FAILED' ? opts.reason || 'Card declined (mock)' : null,
      refundOfPaymentId: opts.refundOf || null,
      processedAt: when,
    }
    pays.push(p)
    if (p.status === 'SUCCEEDED' && p.type === 'CHARGE') inv.amountPaid = r2(inv.amountPaid + amount)
    if (p.status === 'SUCCEEDED' && p.type === 'REFUND') inv.amountRefunded = r2(inv.amountRefunded + amount)
    inv.amountDue = r2(Math.max(0, inv.total - inv.amountPaid))
    if (inv.amountDue === 0 && p.type === 'CHARGE' && p.status === 'SUCCEEDED') {
      inv.status = 'PAID'
      inv.paidAt = inv.paidAt || when
    }
    return p
  }
  const months = [
    ['2026-07-01', '2026-07-31'],
    ['2026-08-01', '2026-08-31'],
    ['2026-09-01', '2026-09-30'],
    ['2026-10-01', '2026-10-31'],
  ]
  // tenant_001
  months.forEach(([s, e], k) => {
    const lines = [
      ['PLAN', 'Platinum plan', 1, 699, null],
      ['ADD_ON', 'Screen sharing add-on', 1, 49, 'module_screen_share'],
      ['ADD_ON', 'AI Voice (trial)', 1, 0, 'module_ai_voice'],
    ]
    if (k === 0) lines.push(['DISCOUNT', 'Loyalty discount 10% on plan', 1, -69.9, null])
    const inv = mkInv('subscription_001', s, s, e, lines)
    const p = pay(inv, at(s, '06:05'), inv.total)
    if (k === 2) {
      inv.anomalyFlag = 'DUPLICATE_CHARGE'
      const dup = pay(inv, at(s, '06:07'), inv.total)
      dup.isDuplicate = true
      pay(inv, at('2026-09-03', '15:00'), inv.total, { type: 'REFUND', refundOf: dup.id, by: 'user_003' })
    }
    void p
  })
  const t1pkg = mkInv(
    'subscription_001',
    '2026-10-05',
    '2026-10-05',
    '2026-11-03',
    [['CREDIT_PACKAGE', 'SMS 5,000 credit bundle (30-day)', 1, 100, 'credit_package_002']],
    { type: 'CREDIT_PURCHASE', dueDays: 0 },
  )
  const t1pkgPay = pay(t1pkg, at('2026-10-05', '16:00'), 100)
  // tenant_002 (reseller-billed)
  months.forEach(([s, e]) => {
    const inv = mkInv('subscription_002', s, s, e, [
      ['PLAN', 'Summit Gold Plus package', 1, 399, null],
      ['ADD_ON', 'Marketing & social media', 1, 79, 'module_marketing_tools'],
      ['ADD_ON', 'Vendor marketplace', 1, 29, 'module_vendor_marketplace'],
      ['ADD_ON', 'Email marketing & newsletter', 1, 59, 'module_email_marketing'],
    ])
    pay(inv, at(s, '07:00'), inv.total)
  })
  const t2pkg = mkInv(
    'subscription_002',
    '2026-10-10',
    '2026-10-10',
    null,
    [['CREDIT_PACKAGE', 'AI tokens 1,000,000 (lifetime)', 1, 120, 'credit_package_004']],
    { type: 'CREDIT_PURCHASE', dueDays: 0 },
  )
  const t2pkgPay = pay(t2pkg, at('2026-10-10', '17:00'), 120)
  // tenant_003 (annual + usage overage)
  const t3a = mkInv(
    'subscription_003',
    '2025-11-17',
    '2025-11-17',
    '2026-11-16',
    [['PLAN', 'Enterprise plan (annual)', 1, 14990, null]],
    { dueDays: 30 },
  )
  pay(t3a, at('2025-11-20', '15:00'), 14990, { method: 'ACH', gateway: 'CHARGEBEE' })
  mkInv(
    'subscription_003',
    '2026-10-01',
    '2026-09-01',
    '2026-09-30',
    [
      ['USAGE_OVERAGE', 'SMS overage - 2,000 credits @ $0.02', 2000, 0.02, null],
      ['USAGE_OVERAGE', 'AI token overage - 500k tokens @ $0.02 per 1k', 500, 0.02, null],
    ],
    { type: 'USAGE', dueDays: 30 },
  )
  // tenant_004
  months.forEach(([s, e], k) => {
    const lines = [
      ['PLAN', 'Gold plan', 1, 349, null],
      ['ADD_ON', 'Live transfer (trial)', 1, 0, 'module_live_transfer'],
    ]
    if (k === 2) lines.push(['CREDIT', 'Service credit - IDX feed outage', 1, -50, null])
    const inv = mkInv('subscription_004', s, s, e, lines, { dueDays: 24 })
    if (k < 3) pay(inv, at(addDays(s, 2), '15:00'), inv.total, { gateway: 'CHARGEBEE' })
  })
  // tenant_006: Gold Jul/Aug, prorated refund on downgrade 08-20, Bronze proration + Sep/Oct
  const g7 = mkInv('subscription_006', '2026-07-01', '2026-07-01', '2026-07-31', [
    ['PLAN', 'Gold plan', 1, 349, null],
  ])
  pay(g7, at('2026-07-01', '06:10'), 349)
  const g8 = mkInv('subscription_006', '2026-08-01', '2026-08-01', '2026-08-31', [
    ['PLAN', 'Gold plan', 1, 349, null],
  ])
  pay(g8, at('2026-08-01', '06:10'), 349)
  const proRefund = r2((349 * 12) / 31)
  pay(g8, at('2026-08-20', '15:30'), proRefund, { type: 'REFUND', refundOf: pays[pays.length - 1].id })
  const b8 = mkInv('subscription_007', '2026-08-20', '2026-08-20', '2026-08-31', [
    ['PRORATION_CHARGE', 'Bronze plan prorated 12/31 days', 12, r2(149 / 31), null],
  ])
  pay(b8, at('2026-08-20', '15:35'), b8.total)
  ;['2026-09', '2026-10'].forEach((m) => {
    const inv = mkInv(
      'subscription_007',
      `${m}-01`,
      `${m}-01`,
      m === '2026-09' ? '2026-09-30' : '2026-10-31',
      [['PLAN', 'Bronze plan', 1, 149, null]],
    )
    pay(inv, at(`${m}-01`, '06:10'), 149)
  })
  // tenant_007
  const r7 = mkInv('subscription_008', '2026-07-01', '2026-07-01', '2026-07-31', [
    ['PLAN', 'Bronze plan', 1, 149, null],
  ])
  pay(r7, at('2026-07-01', '06:10'), 149)
  const r8 = mkInv('subscription_008', '2026-08-01', '2026-08-01', '2026-08-31', [
    ['PLAN', 'Bronze plan', 1, 149, null],
  ])
  pay(r8, at('2026-08-06', '18:00'), 149, { method: 'PHONE_MANUAL', gateway: 'MANUAL', by: 'user_003' })
  const r9 = mkInv('subscription_008', '2026-09-01', '2026-09-01', '2026-09-30', [
    ['PLAN', 'Bronze plan', 1, 149, null],
  ])
  pay(r9, at('2026-09-12', '17:00'), 149, { method: 'CARD' })
  const r10 = mkInv(
    'subscription_008',
    '2026-10-01',
    '2026-10-01',
    '2026-10-31',
    [
      ['PLAN', 'Bronze plan', 1, 149, null],
      ['USAGE_OVERAGE', 'Advance credit used - 500 SMS @ $0.02', 500, 0.02, null],
      ['USAGE_OVERAGE', 'Advance credit used - 100 call minutes @ $0.045', 100, 0.045, null],
    ],
    { dueDays: 5 },
  )
  pay(r10, at('2026-10-01', '06:10'), r10.total, { status: 'FAILED' })
  pay(r10, at('2026-10-04', '06:10'), r10.total, { status: 'FAILED', reason: 'Insufficient funds (mock)' })
  for (const inv of invoices) {
    if (inv.status === 'OPEN' && inv.dueAt < SNAPSHOT) inv.status = 'PAST_DUE'
    if (inv.amountRefunded > 0 && inv.status === 'PAID' && inv.anomalyFlag !== 'DUPLICATE_CHARGE')
      inv.status = 'PARTIALLY_REFUNDED'
  }
  const invRows = table(
    {
      path: '23-billing-finance/invoices.json',
      module: 'Billing & Finance',
      entity: 'Invoice',
      description:
        'Auto-generated invoices (plans, add-ons, usage overage, prorations, credit purchases). total = subtotal - discountTotal - creditTotal + taxTotal; amountDue = total - amountPaid.',
      fk: { tenantId: 'Tenant^', subscriptionId: 'Subscription^', resellerId: 'Reseller?' },
      enums: {
        status: ['DRAFT', 'OPEN', 'PAID', 'PAST_DUE', 'VOID', 'PARTIALLY_REFUNDED'],
        billedBy: ['PLATFORM', 'RESELLER'],
        invoiceType: ['SUBSCRIPTION', 'USAGE', 'CREDIT_PURCHASE'],
        anomalyFlag: ['DUPLICATE_CHARGE', 'PAYMENT_MISMATCH', null],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.2 Tier A Auto-generate invoices based on usage, plans, and active add-ons',
        '1.5 Prorated refund logic',
      ],
    },
    invoices,
  )
  table(
    {
      path: '23-billing-finance/invoice-items.json',
      module: 'Billing & Finance',
      entity: 'InvoiceItem',
      description:
        'Invoice line items. amount = quantity x unitPrice; negative amounts are discounts/credits.',
      fk: {
        invoiceId: 'Invoice^',
        tenantId: 'Tenant',
        moduleId: 'Module?',
        creditPackageId: 'CreditPackage?',
      },
      enums: {
        itemType: [
          'PLAN',
          'SEAT',
          'ADD_ON',
          'USAGE_OVERAGE',
          'PRORATION_CHARGE',
          'CREDIT_PACKAGE',
          'DISCOUNT',
          'CREDIT',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: ['1.2 Tier A Billing & Invoicing Automation'],
    },
    items,
  )
  for (const p of pays) if (p.isDuplicate === undefined) p.isDuplicate = false
  const payRows = table(
    {
      path: '23-billing-finance/payment-transactions.json',
      module: 'Billing & Finance',
      entity: 'PaymentTransaction',
      description:
        'Gateway (Stripe / Chargebee) and manual payments, failures and refunds. No card or bank details are stored.',
      fk: {
        tenantId: 'Tenant^',
        invoiceId: 'Invoice^',
        subscriptionId: 'Subscription',
        resellerId: 'Reseller?',
        recordedByUserId: 'User?',
        refundOfPaymentId: 'PaymentTransaction?',
      },
      enums: {
        type: ['CHARGE', 'REFUND'],
        status: ['SUCCEEDED', 'FAILED', 'PENDING'],
        gateway: ['STRIPE', 'CHARGEBEE', 'MANUAL'],
        method: ['CARD', 'ACH', 'PHONE_MANUAL'],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '1.5 Gateway implementation',
        '1.5 Manual Payment via Accounting',
        '1.2 Tier A Detect billing errors, duplicates',
      ],
    },
    pays,
  )

  table(
    {
      path: '23-billing-finance/payment-requests.json',
      module: 'Billing & Finance',
      entity: 'PaymentRequest',
      description:
        'Payment request emails triggered by support/sales during manual account setup or collections.',
      fk: { tenantId: 'Tenant^', invoiceId: 'Invoice?', sentByUserId: 'User^' },
      enums: { status: ['SENT', 'PAID', 'EXPIRED'] },
      sourceType: 'PDF',
      pdfRefs: ['1.5 Payment Request via Email'],
    },
    [
      [r9, 'PAID', '2026-09-08'],
      [r10, 'SENT', '2026-10-06'],
      [null, 'SENT', '2026-10-18', 'tenant_005'],
    ].map(([inv, status, date, t], i) => ({
      id: `payment_request_${String(i + 1).padStart(3, '0')}`,
      tenantId: inv ? inv.tenantId : t,
      invoiceId: inv ? inv.id : null,
      sentByUserId: 'user_007',
      recipientEmail: inv
        ? `billing@${inv.tenantId.replace('_', '')}.example.com`
        : 'billing@tenant005.example.com',
      amount: inv ? inv.amountDue || inv.total : P('plan_harbor_starter').priceMonthly,
      paymentLinkUrl: `https://pay.example.com/mock/request/${i + 1}`,
      status,
      sentAt: at(date, '15:00'),
      paidAt: status === 'PAID' ? at('2026-09-12', '17:00') : null,
      note: t ? 'Trial-to-paid conversion for November' : null,
    })),
  )
  const adj = [
    [
      'tenant_001',
      invRows[0].id,
      'DISCOUNT',
      69.9,
      'Loyalty discount 10% on plan (July)',
      'user_001',
      '2026-07-01',
    ],
    [
      'tenant_004',
      invRows.find((i) => i.tenantId === 'tenant_004' && i.periodStart === '2026-09-01').id,
      'CREDIT',
      50,
      'Service credit for IDX feed outage',
      'user_004',
      '2026-09-01',
    ],
    [
      'tenant_006',
      g8.id,
      'PRORATION_REFUND',
      proRefund,
      'Gold plan unused 12/31 days refunded on downgrade',
      null,
      '2026-08-20',
    ],
    [
      'tenant_001',
      invRows.find((i) => i.anomalyFlag === 'DUPLICATE_CHARGE').id,
      'REFUND',
      invRows.find((i) => i.anomalyFlag === 'DUPLICATE_CHARGE').total,
      'Duplicate charge refunded',
      'user_003',
      '2026-09-03',
    ],
  ]
  const adjRows = table(
    {
      path: '23-billing-finance/billing-adjustments.json',
      module: 'Billing & Finance',
      entity: 'BillingAdjustment',
      description: 'Discounts, credits, prorations and refunds applied to accounts.',
      fk: { tenantId: 'Tenant^', invoiceId: 'Invoice^', appliedByUserId: 'User?' },
      enums: { adjustmentType: ['DISCOUNT', 'CREDIT', 'PRORATION_REFUND', 'REFUND'] },
      sourceType: 'PDF',
      pdfRefs: [
        '1.2 Tier A Apply discounts, credits, or prorations to any account',
        '1.5 Prorated refund logic',
      ],
    },
    adj.map(([tenantId, invoiceId, type, amount, reason, by, date], i) => ({
      id: `billing_adjustment_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      invoiceId,
      adjustmentType: type,
      amount,
      reason,
      appliedByUserId: by,
      appliedAt: at(date, '15:00'),
    })),
  )
  adjustments.push(...adjRows)
  table(
    {
      path: '23-billing-finance/billing-anomalies.json',
      module: 'Billing & Finance',
      entity: 'BillingAnomaly',
      description: 'Detected billing errors, duplicates and payment anomalies with reconciliation status.',
      fk: {
        tenantId: 'Tenant^',
        invoiceId: 'Invoice^',
        paymentId: 'PaymentTransaction?',
        resolvedByUserId: 'User?',
      },
      enums: {
        anomalyType: ['DUPLICATE_CHARGE', 'PAYMENT_FAILED_REPEATED', 'PAYMENT_MISMATCH'],
        status: ['OPEN', 'RESOLVED'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.2 Tier A Detect billing errors, duplicates, or payment anomalies; Reconcile payments and flag mismatches',
      ],
    },
    [
      [
        'tenant_001',
        invRows.find((i) => i.anomalyFlag === 'DUPLICATE_CHARGE').id,
        payRows.find((p) => p.isDuplicate).id,
        'DUPLICATE_CHARGE',
        'RESOLVED',
        'user_003',
        'Second capture within 2 minutes; refunded',
      ],
      [
        'tenant_007',
        r10.id,
        payRows.filter((p) => p.invoiceId === r10.id).slice(-1)[0].id,
        'PAYMENT_FAILED_REPEATED',
        'OPEN',
        null,
        'Two failed attempts; account auto-locked and suspended',
      ],
      [
        'tenant_007',
        r8.id,
        payRows.find((p) => p.invoiceId === r8.id).id,
        'PAYMENT_MISMATCH',
        'RESOLVED',
        'user_003',
        'Manual phone payment first recorded against the July invoice; re-linked to August',
      ],
    ].map(([tenantId, invoiceId, paymentId, type, status, by, details], i) => ({
      id: `billing_anomaly_${String(i + 1).padStart(3, '0')}`,
      tenantId,
      invoiceId,
      paymentId,
      anomalyType: type,
      status,
      details,
      detectedAt: payRows.find((p) => p.id === paymentId).processedAt,
      resolvedByUserId: by,
      resolvedAt: by ? addMinutes(payRows.find((p) => p.id === paymentId).processedAt, 2900) : null,
    })),
  )

  // ---------------- 24 FINANCIAL GOVERNANCE ----------------
  const pkgs = table(
    {
      path: '24-financial-governance/credit-packages.json',
      module: 'Financial Governance',
      entity: 'CreditPackage',
      description: 'Communication / AI credit bundles (30-day or lifetime) and their prices.',
      enums: { creditType: ['SMS_CREDITS', 'CALL_MINUTES', 'AI_TOKENS'], validity: ['DAYS_30', 'LIFETIME'] },
      sourceType: 'PDF',
      pdfRefs: [
        '1.3 per-credit package (30-day or lifetime credit bundles)',
        '1.5 Add-on service payment calculation',
      ],
    },
    [
      ['SMS_CREDITS', 1000, 25, 'DAYS_30'],
      ['SMS_CREDITS', 5000, 100, 'DAYS_30'],
      ['CALL_MINUTES', 1000, 45, 'DAYS_30'],
      ['AI_TOKENS', 1000000, 120, 'LIFETIME'],
      ['SMS_CREDITS', 10000, 180, 'LIFETIME'],
    ].map(([type, qty, price, validity], i) => ({
      id: `credit_package_${String(i + 1).padStart(3, '0')}`,
      creditType: type,
      quantity: qty,
      price,
      currency: 'USD',
      validity,
      name: `${type.replace('_', ' ').toLowerCase()} ${qty.toLocaleString('en-US')} (${validity === 'LIFETIME' ? 'lifetime' : '30-day'})`,
    })),
  )

  const unitCost = { SMS_CREDITS: 0.02, CALL_MINUTES: 0.045, AI_TOKENS: 0.00002 }
  const TARGET = {
    tenant_001: { SMS_CREDITS: [3420, 1000], CALL_MINUTES: [-160, 200], AI_TOKENS: [612500, 0] },
    tenant_002: { SMS_CREDITS: [1265, 500], CALL_MINUTES: [318, 100], AI_TOKENS: [1204000, 0] },
    tenant_003: { SMS_CREDITS: [11870, 5000], CALL_MINUTES: [5140, 2000], AI_TOKENS: [3050000, 0] },
    tenant_004: { SMS_CREDITS: [280, 500], CALL_MINUTES: [410, 100], AI_TOKENS: [455000, 0] },
    tenant_005: { SMS_CREDITS: [640, 0], CALL_MINUTES: [210, 0], AI_TOKENS: [141000, 0] },
    tenant_006: { SMS_CREDITS: [-475, 500], CALL_MINUTES: [120, 100], AI_TOKENS: [150000, 0] },
    tenant_007: { SMS_CREDITS: [-500, 500], CALL_MINUTES: [-100, 100], AI_TOKENS: [180000, 0] },
  }
  const ITEMIZE_FROM = '2026-10-16T00:00:00Z'
  const sms = all('SmsLog')
  const calls = all('CallLog')
  const comms = all('Communication')
  const ai = all('AiExecutionLog')
  const commAt = (cid) => comms.find((c) => c.id === cid).occurredAt
  const usageSrc = [
    ...sms
      .filter((s) => s.creditsUsed > 0)
      .map((s) => ({
        tenantId: s.tenantId,
        creditType: 'SMS_CREDITS',
        quantity: s.creditsUsed,
        sourceType: 'SMS_LOG',
        sourceId: s.id,
        occurredAt: commAt(s.communicationId),
      })),
    ...calls
      .filter((c) => c.billedMinutes > 0)
      .map((c) => ({
        tenantId: c.tenantId,
        creditType: 'CALL_MINUTES',
        quantity: c.billedMinutes,
        sourceType: 'CALL_LOG',
        sourceId: c.id,
        occurredAt: commAt(c.communicationId),
      })),
    ...ai
      .filter((a) => a.tokensUsed > 0 && a.tenantId)
      .map((a) => ({
        tenantId: a.tenantId,
        creditType: 'AI_TOKENS',
        quantity: a.tokensUsed,
        sourceType: 'AI_EXECUTION',
        sourceId: a.id,
        occurredAt: a.createdAt,
      })),
  ]
    .filter((u) => u.occurredAt >= ITEMIZE_FROM && u.occurredAt <= SNAPSHOT)
    .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))

  const wallets = []
  const ledger = []
  const usage = []
  let wn = 0
  for (const t of tenants) {
    const plan = P(t.currentPlanId)
    for (const ct of ['SMS_CREDITS', 'CALL_MINUTES', 'AI_TOKENS']) {
      wn++
      const wid = `wallet_${String(wn).padStart(3, '0')}`
      const [target, limit] = TARGET[t.id][ct]
      const alloc = plan.includedAllocations[ct]
      const entries = []
      entries.push({
        entryType: 'PERIOD_ALLOCATION',
        amount: alloc,
        relatedEntityType: 'SUBSCRIPTION_PLAN',
        relatedEntityId: plan.id,
        description: `${plan.name} included allocation`,
        occurredAt: at('2026-10-01', '00:00'),
      })
      let purchased = 0
      if (t.id === 'tenant_001' && ct === 'SMS_CREDITS') {
        purchased = 5000
        entries.push({
          entryType: 'CREDIT_PURCHASE',
          amount: 5000,
          relatedEntityType: 'PAYMENT',
          relatedEntityId: t1pkgPay.id,
          description: 'SMS 5,000 credit bundle',
          occurredAt: t1pkgPay.processedAt,
        })
      }
      if (t.id === 'tenant_002' && ct === 'AI_TOKENS') {
        purchased = 1000000
        entries.push({
          entryType: 'CREDIT_PURCHASE',
          amount: 1000000,
          relatedEntityType: 'PAYMENT',
          relatedEntityId: t2pkgPay.id,
          description: 'AI tokens 1M lifetime pack',
          occurredAt: t2pkgPay.processedAt,
        })
      }
      const mine = usageSrc.filter((u) => u.tenantId === t.id && u.creditType === ct)
      const itemized = mine.reduce((a, u) => a + u.quantity, 0)
      const aggregate = target - alloc - purchased + itemized
      if (aggregate > 0) throw new Error(`Wallet ${t.id} ${ct} target unreachable (aggregate ${aggregate})`)
      entries.push({
        entryType: 'USAGE_AGGREGATE',
        amount: aggregate,
        relatedEntityType: null,
        relatedEntityId: null,
        description: 'Usage 2026-10-01 to 2026-10-15 (aggregated; itemized detail starts 2026-10-16)',
        occurredAt: at('2026-10-15', '23:59'),
      })
      for (const u of mine) {
        const uid = `usage_record_${String(usage.length + 1).padStart(3, '0')}`
        const lid = `wallet_ledger_${String(ledger.length + entries.length + 1).padStart(4, '0')}`
        usage.push({
          id: uid,
          tenantId: t.id,
          walletId: wid,
          creditType: ct,
          quantity: u.quantity,
          unitCost: unitCost[ct],
          cost: r2(u.quantity * unitCost[ct]),
          sourceType: u.sourceType,
          sourceId: u.sourceId,
          occurredAt: u.occurredAt,
          ledgerEntryId: null,
        })
        entries.push({
          entryType: 'USAGE',
          amount: -u.quantity,
          relatedEntityType: 'USAGE_RECORD',
          relatedEntityId: uid,
          description: `${u.sourceType} usage`,
          occurredAt: u.occurredAt,
        })
        void lid
      }
      entries.sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1))
      let bal = 0
      for (const e of entries) {
        bal += e.amount
        const id = `wallet_ledger_${String(ledger.length + 1).padStart(4, '0')}`
        ledger.push({ id, walletId: wid, tenantId: t.id, ...e, balanceAfter: bal })
        if (e.relatedEntityType === 'USAGE_RECORD')
          usage.find((x) => x.id === e.relatedEntityId).ledgerEntryId = id
      }
      if (bal !== target) throw new Error('wallet math')
      const used = Math.max(0, -bal)
      const usedPct = limit ? r2((used / limit) * 100) : 0
      const state = usedPct >= 100 ? '100' : usedPct >= 95 ? '95' : usedPct >= 80 ? '80' : 'NONE'
      const locked = state === '100' && t.id === 'tenant_007'
      wallets.push({
        id: wid,
        tenantId: t.id,
        creditType: ct,
        unit: { SMS_CREDITS: 'CREDIT', CALL_MINUTES: 'MINUTE', AI_TOKENS: 'TOKEN' }[ct],
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
        includedAllocation: alloc,
        purchasedCredits: purchased,
        consumedThisPeriod: alloc + purchased - bal,
        balance: bal,
        advanceCreditLimit: limit,
        advanceCreditUsed: used,
        advanceCreditUsedPercent: usedPct,
        thresholdState: state,
        isAutoLocked: locked,
        lockedAt: locked ? at('2026-10-08', '04:00') : null,
        autoPaymentEnabled: ['tenant_001', 'tenant_003'].includes(t.id),
        hardUsageLimit: limit ? alloc + purchased + limit : alloc + purchased,
        updatedAt: SNAPSHOT,
      })
    }
  }
  const walletRows = table(
    {
      path: '24-financial-governance/usage-wallets.json',
      module: 'Financial Governance',
      entity: 'UsageWallet',
      description:
        'Consumption ledger "wallet" per tenant and credit type (SMS credits, call minutes, AI tokens) with advance credit limit, threshold state and auto-lock. balance = sum(wallet-ledger.amount).',
      fk: { tenantId: 'Tenant^' },
      enums: {
        creditType: ['SMS_CREDITS', 'CALL_MINUTES', 'AI_TOKENS'],
        thresholdState: ['NONE', '80', '95', '100'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.5 Consumption Ledger - The Wallet',
        '1.5 Advance Credit & Risk Management (Credit Limit, Risk Alert Automation, Auto-Lock)',
      ],
    },
    wallets,
  )
  table(
    {
      path: '24-financial-governance/wallet-ledger.json',
      module: 'Financial Governance',
      entity: 'WalletLedgerEntry',
      description:
        'Append-only wallet ledger: period allocations, credit purchases, aggregated usage and itemized usage with running balance.',
      fk: { walletId: 'UsageWallet^', tenantId: 'Tenant' },
      poly: [{ type: 'relatedEntityType', id: 'relatedEntityId', nullable: true }],
      enums: { entryType: ['PERIOD_ALLOCATION', 'CREDIT_PURCHASE', 'USAGE_AGGREGATE', 'USAGE'] },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['1.5 Consumption Ledger', '1.6 Financial Governance'],
    },
    ledger,
  )
  table(
    {
      path: '24-financial-governance/usage-records.json',
      module: 'Financial Governance',
      entity: 'UsageRecord',
      description:
        'Itemized usage events (2026-10-16 to snapshot) linked to the SMS log / call log / AI execution that consumed credits and to the wallet ledger entry that debited them.',
      fk: { tenantId: 'Tenant^', walletId: 'UsageWallet^', ledgerEntryId: 'WalletLedgerEntry1^' },
      poly: [
        {
          type: 'sourceType',
          id: 'sourceId',
          typeMap: { SMS_LOG: 'SmsLog', CALL_LOG: 'CallLog', AI_EXECUTION: 'AiExecutionLog' },
        },
      ],
      enums: {
        creditType: ['SMS_CREDITS', 'CALL_MINUTES', 'AI_TOKENS'],
        sourceType: ['SMS_LOG', 'CALL_LOG', 'AI_EXECUTION'],
      },
      sourceType: 'PDF',
      pdfRefs: ['1.5 Real-time tracking of SMS credits, call minutes, and AI token usage per tenant'],
    },
    usage,
  )

  const alerts = []
  for (const w of walletRows.filter((x) => x.thresholdState !== 'NONE')) {
    const ts = { 80: [80], 95: [80, 95], 100: [80, 95, 100] }[w.thresholdState]
    ts.forEach((th, k) => {
      const when = at(
        addDays(
          w.tenantId === 'tenant_007'
            ? '2026-10-06'
            : w.tenantId === 'tenant_006'
              ? '2026-10-09'
              : '2026-10-18',
          k * (w.tenantId === 'tenant_006' ? 7 : 1),
        ),
        '04:00',
      )
      const admin = all('User').find((u) => u.tenantId === w.tenantId && u.roleId === 'role_team_admin').id
      const n = notify({
        tenantId: w.tenantId,
        recipientId: admin,
        priority: th === 100 ? 'CRITICAL' : 'HIGH',
        channel: 'EMAIL',
        type: 'ADVANCE_CREDIT_THRESHOLD',
        title: `${w.creditType.replace('_', ' ')} advance credit at ${th}%`,
        body:
          th === 100
            ? 'Outgoing SMS and calls are locked until payment succeeds.'
            : 'Top up or enable auto-payment to avoid interruption.',
        sourceEntityType: 'USAGE_WALLET',
        sourceEntityId: w.id,
        createdAt: when,
        status: 'SENT',
      })
      notify({
        tenantId: null,
        recipientId: 'user_001',
        priority: th === 100 ? 'CRITICAL' : 'NORMAL',
        type: 'ADVANCE_CREDIT_THRESHOLD',
        title: `${w.tenantId} ${w.creditType} at ${th}%`,
        body: 'Tenant advance credit threshold reached.',
        sourceEntityType: 'USAGE_WALLET',
        sourceEntityId: w.id,
        createdAt: when,
        readAt: th === 100 ? null : addMinutes(when, 300),
      })
      alerts.push({
        walletId: w.id,
        tenantId: w.tenantId,
        thresholdPercent: th,
        triggeredAt: when,
        notificationId: n.id,
        notifiedUserIds: [admin, 'user_001'],
        actionTaken: th === 100 && w.isAutoLocked ? 'AUTO_LOCK_OUTGOING_SMS_AND_CALLS' : 'NOTIFY_ONLY',
      })
    })
  }
  table(
    {
      path: '24-financial-governance/credit-risk-alerts.json',
      module: 'Financial Governance',
      entity: 'CreditRiskAlert',
      description:
        'Risk alert automation at 80%, 95% and 100% of advance credit; 100% + failed payment triggers auto-lock.',
      fk: {
        walletId: 'UsageWallet^',
        tenantId: 'Tenant',
        notificationId: 'Notification',
        notifiedUserIds: '[User!]',
      },
      enums: {
        thresholdPercent: [80, 95, 100],
        actionTaken: ['NOTIFY_ONLY', 'AUTO_LOCK_OUTGOING_SMS_AND_CALLS'],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: ['1.5 Risk Alert Automation (80%, 95%, 100%)', '1.5 Auto-Lock'],
    },
    alerts
      .sort((a, b) => (a.triggeredAt < b.triggeredAt ? -1 : 1))
      .map((a, i) => ({ id: `credit_alert_${String(i + 1).padStart(3, '0')}`, ...a })),
  )

  // commissions, processing fees, reseller revenue share
  const loans = all('MortgageLoan')
  const txs = all('Transaction')
  const fees = all('ReferralFee')
  const comm = []
  for (const l of loans.filter((x) => !['WITHDRAWN', 'DENIED'].includes(x.status)))
    comm.push({
      tenantId: l.tenantId,
      userId: l.loanOfficerId,
      partnerId: null,
      sourceEntityType: 'MORTGAGE_LOAN',
      sourceEntityId: l.id,
      commissionType: 'LO_COMPENSATION',
      basisAmount: l.loanAmount,
      ratePercent: 1.0,
      amount: l.estimatedRevenue,
      status: l.closedAt ? 'PAID' : 'PROJECTED',
      period: (l.closedAt || l.expectedClosingDate
        ? l.closedAt || at(l.expectedClosingDate || '2026-12-31')
        : at('2026-12-31')
      ).slice(0, 7),
    })
  comm.push({
    tenantId: 'tenant_001',
    userId: 'user_011',
    partnerId: null,
    sourceEntityType: 'MORTGAGE_LOAN',
    sourceEntityId: 'loan_005',
    commissionType: 'TEAM_OVERRIDE',
    basisAmount: 308000,
    ratePercent: 0.1,
    amount: r2(308000 * 0.001),
    status: 'PAID',
    period: '2026-08',
  })
  for (const t of txs.filter((x) => x.status !== 'CANCELLED'))
    comm.push({
      tenantId: t.tenantId,
      userId: t.agentUserId,
      partnerId: null,
      sourceEntityType: 'TRANSACTION',
      sourceEntityId: t.id,
      commissionType: 'AGENT_COMMISSION',
      basisAmount: t.grossCommission,
      ratePercent: t.agentSplitPercent,
      amount: t.agentCommission,
      status: t.status === 'CLOSED' ? 'PAID' : 'PROJECTED',
      period: (t.actualClosingDate || t.scheduledClosingDate).slice(0, 7),
    })
  for (const f of fees)
    comm.push({
      tenantId: f.tenantId,
      userId: null,
      partnerId: f.partnerId,
      sourceEntityType: 'REFERRAL_FEE',
      sourceEntityId: f.id,
      commissionType: 'REFERRAL_PARTNER_COMMISSION',
      basisAmount: f.basisAmount,
      ratePercent: f.feeType === 'PERCENTAGE' ? f.feeValue : null,
      amount: f.amount,
      status: f.status === 'PAID' ? 'PAID' : 'EARNED',
      period: f.triggeredAt.slice(0, 7),
    })
  table(
    {
      path: '24-financial-governance/commission-records.json',
      module: 'Financial Governance',
      entity: 'CommissionRecord',
      description:
        'Commission & production attribution: LO compensation, agent commission (gross x split), team overrides and referral partner commissions.',
      fk: { tenantId: 'Tenant^', userId: 'User?', partnerId: 'ReferralPartner?' },
      poly: [{ type: 'sourceEntityType', id: 'sourceEntityId' }],
      enums: {
        commissionType: [
          'LO_COMPENSATION',
          'AGENT_COMMISSION',
          'TEAM_OVERRIDE',
          'REFERRAL_PARTNER_COMMISSION',
        ],
        status: ['PROJECTED', 'EARNED', 'PAID'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '1.6 Commission Tracking',
        '7.3 Commission & production analytics',
        '1.2 Tier A commissions dashboard',
      ],
    },
    comm.map((c, i) => ({ id: `commission_${String(i + 1).padStart(3, '0')}`, ...c })),
  )
  const pf = []
  for (const l of loans.filter((x) => x.processorId)) {
    const status = l.closedAt ? 'CHARGED' : ['WITHDRAWN', 'DENIED'].includes(l.status) ? 'WAIVED' : 'PENDING'
    if (l.tenantId === 'tenant_003') {
      pf.push([l, 'UNDERWRITING_FEE', 995, status])
      pf.push([l, 'PROCESSING_FEE', 650, status])
    } else pf.push([l, 'PROCESSING_FEE', l.tenantId === 'tenant_004' ? 695 : 795, status])
  }
  const pfRows = table(
    {
      path: '24-financial-governance/processing-fees.json',
      module: 'Financial Governance',
      entity: 'ProcessingFee',
      description: 'Transparent recording of processing / underwriting fees per loan file.',
      fk: { tenantId: 'Tenant^', loanId: 'MortgageLoan^' },
      enums: { feeType: ['PROCESSING_FEE', 'UNDERWRITING_FEE'], status: ['PENDING', 'CHARGED', 'WAIVED'] },
      sourceType: 'PDF',
      pdfRefs: ['1.6 Processing Fee Tracking'],
    },
    pf.map(([l, type, amount, status], i) => ({
      id: `processing_fee_${String(i + 1).padStart(3, '0')}`,
      tenantId: l.tenantId,
      loanId: l.id,
      feeType: type,
      amount,
      status,
      chargedAt: status === 'CHARGED' ? l.closedAt : null,
    })),
  )
  const shares = payRows
    .filter((p) => p.resellerId && p.type === 'CHARGE' && p.status === 'SUCCEEDED')
    .map((p, i) => {
      const pct = resellers.find((r) => r.id === p.resellerId).platformRevenueSharePercent
      const plat = r2((p.amount * pct) / 100)
      return {
        id: `revenue_share_${String(i + 1).padStart(3, '0')}`,
        resellerId: p.resellerId,
        tenantId: p.tenantId,
        paymentId: p.id,
        grossAmount: p.amount,
        platformSharePercent: pct,
        platformAmount: plat,
        resellerAmount: r2(p.amount - plat),
        deductionTiming: 'AT_TRANSACTION',
        deductedAt: p.processedAt,
      }
    })
  const shareRows = table(
    {
      path: '24-financial-governance/reseller-revenue-shares.json',
      module: 'Financial Governance',
      entity: 'ResellerRevenueShare',
      description:
        'Super Admin application-fee share automatically deducted at the point of each reseller-collected payment.',
      fk: { resellerId: 'Reseller^', tenantId: 'Tenant', paymentId: 'PaymentTransaction1^' },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '1.2 Tier B Integrated Payment Gateway Revenue Share',
        '1.2 Tier A Master view of reseller commissions',
      ],
    },
    shares,
  )

  // immutable financial transaction ledger (hash chained)
  const fin = []
  for (const p of payRows.filter((x) => x.status === 'SUCCEEDED'))
    fin.push({
      tenantId: p.tenantId,
      resellerId: p.resellerId,
      entryType: p.type === 'REFUND' ? 'REFUND_ISSUED' : 'PAYMENT_RECEIVED',
      amount: p.type === 'REFUND' ? -p.amount : p.amount,
      relatedEntityType: 'PAYMENT',
      relatedEntityId: p.id,
      occurredAt: p.processedAt,
    })
  for (const p of payRows.filter((x) => x.status === 'FAILED'))
    fin.push({
      tenantId: p.tenantId,
      resellerId: p.resellerId,
      entryType: 'PAYMENT_FAILED',
      amount: 0,
      relatedEntityType: 'PAYMENT',
      relatedEntityId: p.id,
      occurredAt: p.processedAt,
    })
  for (const a of adjRows.filter((x) => ['DISCOUNT', 'CREDIT'].includes(x.adjustmentType)))
    fin.push({
      tenantId: a.tenantId,
      resellerId: null,
      entryType: a.adjustmentType === 'DISCOUNT' ? 'DISCOUNT_APPLIED' : 'CREDIT_APPLIED',
      amount: -a.amount,
      relatedEntityType: 'BILLING_ADJUSTMENT',
      relatedEntityId: a.id,
      occurredAt: a.appliedAt,
    })
  for (const s of shareRows)
    fin.push({
      tenantId: s.tenantId,
      resellerId: s.resellerId,
      entryType: 'PLATFORM_FEE_DEDUCTED',
      amount: s.platformAmount,
      relatedEntityType: 'RESELLER_REVENUE_SHARE',
      relatedEntityId: s.id,
      occurredAt: addMinutes(s.deductedAt, 0),
    })
  for (const f of fees.filter((x) => x.status === 'PAID'))
    fin.push({
      tenantId: f.tenantId,
      resellerId: null,
      entryType: 'REFERRAL_FEE_PAID',
      amount: -f.amount,
      relatedEntityType: 'REFERRAL_FEE',
      relatedEntityId: f.id,
      occurredAt: f.paidAt,
    })
  for (const p of pfRows.filter((x) => x.status === 'CHARGED'))
    fin.push({
      tenantId: p.tenantId,
      resellerId: null,
      entryType: 'PROCESSING_FEE_CHARGED',
      amount: p.amount,
      relatedEntityType: 'PROCESSING_FEE',
      relatedEntityId: p.id,
      occurredAt: p.chargedAt,
    })
  for (const w of walletRows.filter((x) => x.advanceCreditUsed > 0))
    fin.push({
      tenantId: w.tenantId,
      resellerId: null,
      entryType: 'ADVANCE_CREDIT_USED',
      amount: r2(w.advanceCreditUsed * unitCost[w.creditType]),
      relatedEntityType: 'USAGE_WALLET',
      relatedEntityId: w.id,
      occurredAt: at('2026-10-20', '06:00'),
    })
  fin.sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : 0))
  let prev = '0'.repeat(64)
  const finRows = fin.map((e, i) => {
    const rec = {
      id: `fin_ledger_${String(i + 1).padStart(4, '0')}`,
      sequence: i + 1,
      ...e,
      currency: 'USD',
      previousHash: prev,
    }
    rec.entryHash = sha256(
      JSON.stringify([
        rec.sequence,
        rec.tenantId,
        rec.entryType,
        rec.amount,
        rec.relatedEntityId,
        rec.occurredAt,
        rec.previousHash,
      ]),
    )
    prev = rec.entryHash
    return rec
  })
  table(
    {
      path: '24-financial-governance/transaction-ledger.json',
      module: 'Financial Governance',
      entity: 'FinancialLedgerEntry',
      description:
        'Immutable, tamper-evident transaction ledger (append-only, SHA-256 hash chain) for payments, refunds, credits, discounts, platform fees, referral fees, processing fees and advance-credit usage.',
      fk: { tenantId: 'Tenant?', resellerId: 'Reseller?' },
      poly: [{ type: 'relatedEntityType', id: 'relatedEntityId' }],
      enums: {
        entryType: [
          'PAYMENT_RECEIVED',
          'PAYMENT_FAILED',
          'REFUND_ISSUED',
          'DISCOUNT_APPLIED',
          'CREDIT_APPLIED',
          'PLATFORM_FEE_DEDUCTED',
          'REFERRAL_FEE_PAID',
          'PROCESSING_FEE_CHARGED',
          'ADVANCE_CREDIT_USED',
        ],
      },
      appendOnly: true,
      sourceType: 'PDF',
      pdfRefs: [
        '1.2 Tier A Transaction Ledger',
        '1.6 Financial Governance - Transaction Ledger',
        '1.6 Developer Note: Immutability Requirement',
      ],
    },
    finRows,
  )

  // suspension audit trail for tenant_007
  audit({
    tenantId: 'tenant_007',
    actorType: 'SYSTEM',
    action: 'WALLET_AUTO_LOCKED',
    entityType: 'USAGE_WALLET',
    entityId: walletRows.find((w) => w.tenantId === 'tenant_007' && w.creditType === 'SMS_CREDITS').id,
    changes: [{ field: 'isAutoLocked', oldValue: false, newValue: true }],
    occurredAt: at('2026-10-08', '04:00'),
    category: 'FINANCIAL',
  })
  audit({
    tenantId: 'tenant_007',
    actorType: 'SYSTEM',
    action: 'TENANT_SUSPENDED',
    entityType: 'TENANT',
    entityId: 'tenant_007',
    changes: [{ field: 'status', oldValue: 'ACTIVE', newValue: 'SUSPENDED' }],
    occurredAt: at('2026-10-08', '04:00'),
    category: 'FINANCIAL',
  })
  audit({
    tenantId: 'tenant_006',
    actorUserId: 'user_005',
    action: 'PLAN_DOWNGRADED',
    entityType: 'SUBSCRIPTION',
    entityId: 'subscription_007',
    changes: [{ field: 'planId', oldValue: 'plan_gold', newValue: 'plan_bronze' }],
    occurredAt: at('2026-08-20', '15:00'),
    category: 'FINANCIAL',
  })
  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_003',
    action: 'PAYMENT_REFUNDED',
    entityType: 'PAYMENT',
    entityId: payRows.find((p) => p.type === 'REFUND' && p.tenantId === 'tenant_001').id,
    changes: [{ field: 'status', oldValue: null, newValue: 'SUCCEEDED' }],
    occurredAt: at('2026-09-03', '15:00'),
    category: 'FINANCIAL',
  })
  for (const inv of invRows.filter((i) => ['OPEN', 'PAST_DUE'].includes(i.status))) {
    const admin = all('User').find((u) => u.tenantId === inv.tenantId && u.roleId === 'role_team_admin').id
    notify({
      tenantId: inv.tenantId,
      recipientId: admin,
      channel: 'EMAIL',
      priority: inv.status === 'PAST_DUE' ? 'HIGH' : 'NORMAL',
      type: 'PAYMENT_DUE',
      title: `Invoice ${inv.invoiceNumber} ${inv.status === 'PAST_DUE' ? 'is past due' : 'is due soon'}`,
      body: `Amount due: $${inv.amountDue}`,
      sourceEntityType: 'INVOICE',
      sourceEntityId: inv.id,
      createdAt: addMinutes(inv.issuedAt, 5),
      status: 'SENT',
    })
    notify({
      tenantId: inv.tenantId,
      recipientId: admin,
      channel: 'IN_APP',
      priority: 'HIGH',
      type: 'PORTAL_BANNER_PAYMENT_DUE',
      title: 'Payment due',
      body: 'Update your payment method to avoid interruption.',
      sourceEntityType: 'INVOICE',
      sourceEntityId: inv.id,
      createdAt: addMinutes(inv.issuedAt, 6),
    })
  }
  for (const p of payRows.filter(
    (x) => x.status === 'SUCCEEDED' && x.type === 'CHARGE' && x.processedAt >= '2026-10-01',
  )) {
    const admin = all('User').find((u) => u.tenantId === p.tenantId && u.roleId === 'role_team_admin').id
    notify({
      tenantId: p.tenantId,
      recipientId: admin,
      channel: 'EMAIL',
      type: 'PAYMENT_CONFIRMATION',
      title: 'Payment received',
      body: `We received $${p.amount}. Thank you!`,
      sourceEntityType: 'PAYMENT',
      sourceEntityId: p.id,
      createdAt: addMinutes(p.processedAt, 1),
      status: 'SENT',
    })
  }
  void pkgs
}
