import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ALL } from '@/components/admin/table-state'
import { inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import {
  formatChange,
  formatMoney,
  formatMoneyWhole,
  monthLabel,
  monthOf,
  monthShort,
  percentChange,
  previousMonth,
} from '@/features/super-admin/commercial/shared/format'
import { commercialCrumbs } from '@/features/super-admin/commercial/shared/crumbs'
import { gatewayName, gatewayShortName, planName } from '@/features/super-admin/commercial/shared/lookups'
import { CommercialStatusBadge, STATUS_TONE } from '@/features/super-admin/commercial/shared/status'
import { initialGateways } from '@/mocks/commercial/gateways'
import { mortgagePlans } from '@/mocks/commercial/plans'
import {
  CONFIG_STATUSES,
  EXECUTION_STATUSES,
  INVOICE_STATUSES,
  LICENSE_STATUSES,
  REVIEW_STATUSES,
  RISK_LEVELS,
  SUBSCRIPTION_STATUSES,
  TRANSACTION_STATUSES,
} from '@/mocks/commercial/types'

describe('money and percent formatting', () => {
  it('shows dollars and cents, with a thousands separator', () => {
    expect(formatMoney(1234.5)).toBe('$1,234.50')
    expect(formatMoney(0)).toBe('$0.00')
    expect(formatMoney(-35.5)).toBe('-$35.50')
    expect(formatMoney(100, 'CAD')).toContain('100.00')
  })

  it('shows whole dollars for big numbers', () => {
    expect(formatMoneyWhole(14989.6)).toBe('$14,990')
  })

  it('shows a signed change, and a dash when there is nothing to compare with', () => {
    expect(formatChange(8.44)).toBe('+8.4%')
    expect(formatChange(-3)).toBe('-3.0%')
    expect(formatChange(0)).toBe('+0.0%')
    expect(formatChange(null)).toBe('–')
  })

  it('works out a percentage change, and none from a zero base', () => {
    expect(percentChange(110, 100)).toBeCloseTo(10)
    expect(percentChange(50, 100)).toBeCloseTo(-50)
    expect(percentChange(5, 0)).toBeNull()
    expect(percentChange(0, 0)).toBeNull()
  })
})

describe('months', () => {
  it('names a month in UTC', () => {
    expect(monthLabel('2026-03')).toBe('Mar 2026')
    expect(monthShort('2026-12')).toBe('Dec')
  })

  it('takes the month of a timestamp and the month before', () => {
    expect(monthOf('2026-10-31T23:59:59Z')).toBe('2026-10')
    expect(previousMonth('2026-10')).toBe('2026-09')
    expect(previousMonth('2026-01')).toBe('2025-12')
  })
})

describe('inDateRange', () => {
  const now = Date.parse('2026-10-20T16:00:00Z')

  it('is always true for all time', () => {
    expect(inDateRange('1999-01-01T00:00:00Z', ALL, now)).toBe(true)
    expect(inDateRange(null, ALL, now)).toBe(true)
  })

  it('keeps dates within the look-back, including the edge', () => {
    expect(inDateRange('2026-10-01T00:00:00Z', '30', now)).toBe(true)
    expect(inDateRange('2026-09-20T16:00:00Z', '30', now)).toBe(true)
    expect(inDateRange('2026-09-20T15:59:00Z', '30', now)).toBe(false)
    expect(inDateRange('2026-01-01T00:00:00Z', '90', now)).toBe(false)
  })

  it('leaves out a missing date and a date far in the future', () => {
    expect(inDateRange(null, '30', now)).toBe(false)
    expect(inDateRange(undefined, '30', now)).toBe(false)
    expect(inDateRange('2026-12-01T00:00:00Z', '30', now)).toBe(false)
  })
})

describe('lookups and crumbs', () => {
  it('names plans and gateways, and falls back to the id', () => {
    expect(planName(mortgagePlans, 'mortgage_plan_gold')).toBe('Gold')
    expect(planName(mortgagePlans, 'unknown')).toBe('unknown')
    expect(planName(mortgagePlans, null)).toBe('None')
    expect(gatewayName(initialGateways, 'gw_stripe_platform')).toBe('Stripe: platform account')
    expect(gatewayShortName(initialGateways, 'gw_chargebee_platform')).toBe('Chargebee')
    expect(gatewayShortName(initialGateways, 'gw_manual_accounting')).toBe('Manual')
    expect(gatewayName(initialGateways, 'gw_x')).toBe('gw_x')
  })

  it('links the first crumb to the dashboard of the same CRM', () => {
    expect(commercialCrumbs('realtor', 'Invoices')).toEqual([
      { label: 'Super Admin', href: '/super-admin/realtor/dashboard' },
      { label: 'Commercial Management' },
      { label: 'Invoices' },
    ])
  })
})

describe('status badges', () => {
  it('has a tone for every status', () => {
    expect(Object.keys(STATUS_TONE.invoice).sort()).toEqual([...INVOICE_STATUSES].sort())
    expect(Object.keys(STATUS_TONE.transaction).sort()).toEqual([...TRANSACTION_STATUSES].sort())
    expect(Object.keys(STATUS_TONE.subscription).sort()).toEqual([...SUBSCRIPTION_STATUSES].sort())
    expect(Object.keys(STATUS_TONE.license).sort()).toEqual([...LICENSE_STATUSES].sort())
    expect(Object.keys(STATUS_TONE.config).sort()).toEqual([...CONFIG_STATUSES].sort())
    expect(Object.keys(STATUS_TONE.execution).sort()).toEqual([...EXECUTION_STATUSES].sort())
    expect(Object.keys(STATUS_TONE.risk).sort()).toEqual([...RISK_LEVELS].sort())
    expect(Object.keys(STATUS_TONE.review).sort()).toEqual([...REVIEW_STATUSES].sort())
  })

  it('shows the status in words, with its tone, and a label can replace the words', () => {
    const { rerender } = render(<CommercialStatusBadge domain="invoice" value="PARTIALLY_PAID" />)
    expect(screen.getByText('Partially paid')).toHaveAttribute('data-tone', 'warning')
    rerender(<CommercialStatusBadge domain="license" value="EXPIRED" label="Expiring soon" />)
    expect(screen.getByText('Expiring soon')).toBeInTheDocument()
  })
})
