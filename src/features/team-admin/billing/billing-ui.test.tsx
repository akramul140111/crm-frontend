import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BillingBanners, billingCrumbs } from '@/features/team-admin/billing/billing-ui'
import type { TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { makeInitialBillingState } from '@/redux/team-admin/billing-slice'

const NOW = Date.parse('2026-10-20T16:00:00Z')
const state = makeInitialBillingState()

function billingOf(tenantId: string, over: Partial<TenantBilling> = {}): TenantBilling {
  return {
    people: { crm: 'mortgage', tenantId } as TenantPeople,
    sub: state.subscriptions.find((s) => s.tenantId === tenantId && s.status !== 'CANCELLED') ?? null,
    invoices: state.invoices.filter((i) => i.tenantId === tenantId),
    wallets: state.wallets.filter((w) => w.tenantId === tenantId),
    requests: state.requests.filter((r) => r.tenantId === tenantId),
    now: NOW,
    ...over,
  } as TenantBilling
}

describe('BillingBanners', () => {
  it('shows nothing for an account in good standing', () => {
    const { container } = render(<BillingBanners billing={billingOf('tenant_001', { requests: [] })} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('warns that a suspended account has a suspended subscription, overdue invoices, a locked wallet and a request waiting', () => {
    render(<BillingBanners billing={billingOf('tenant_007')} />)
    expect(screen.getByText('The subscription is suspended')).toBeInTheDocument()
    expect(screen.getByText(/1 overdue invoice: \$163\.50/)).toBeInTheDocument()
    expect(screen.getByText('Sending is locked')).toBeInTheDocument()
    expect(screen.getByText(/1 payment request is waiting/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buy credits' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/wallet-credits',
    )
    expect(screen.getByRole('link', { name: 'Pay them' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/invoices',
    )
    expect(screen.getByRole('link', { name: 'See the requests' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/payment-methods?view=requests',
    )
  })

  it('counts several overdue invoices and says "invoices"', () => {
    const b = billingOf('tenant_007')
    const late = { ...b.invoices[0], id: 'x', status: 'PAST_DUE', amountDue: 10 }
    render(<BillingBanners billing={{ ...b, invoices: [...b.invoices, late] } as TenantBilling} />)
    expect(screen.getByText(/2 overdue invoices: \$173\.50/)).toBeInTheDocument()
  })

  it('does not call an open invoice that is not yet due overdue', () => {
    const b = billingOf('tenant_004', { requests: [] })
    render(<BillingBanners billing={b} />)
    expect(screen.queryByText(/overdue/)).not.toBeInTheDocument()
  })

  it('tells a trial when it ends', () => {
    render(<BillingBanners billing={billingOf('tenant_005', { requests: [] })} />)
    expect(screen.getByText(/^Trial ends/)).toBeInTheDocument()
  })

  it('warns about a wallet that is locked, and counts wallets', () => {
    render(<BillingBanners billing={billingOf('tenant_007', { requests: [] })} />)
    expect(screen.getByText(/The advance credit is used up for 2 wallets/)).toBeInTheDocument()
  })
})

describe('billingCrumbs', () => {
  it('names Team Admin, the section and the page', () => {
    const crumbs = billingCrumbs({ crm: 'realtor' } as TenantPeople, 'Invoices')
    expect(crumbs.map((c) => c.label)).toEqual(['Team Admin', 'Wallet & Billing', 'Invoices'])
  })
})
