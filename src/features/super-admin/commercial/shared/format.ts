import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import type { Currency } from '@/mocks/commercial/types'

const MONEY = new Map<string, Intl.NumberFormat>()
const moneyFormat = (currency: Currency, decimals: 0 | 2) => {
  const key = `${currency}${decimals}`
  let format = MONEY.get(key)
  if (!format) {
    format = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
    MONEY.set(key, format)
  }
  return format
}

/** "$1,234.50". An amount is shown to the cent. */
export const formatMoney = (amount: number, currency: Currency = 'USD') =>
  moneyFormat(currency, 2).format(amount)

/** "$1,235": for big headline numbers, to the dollar. */
export const formatMoneyWhole = (amount: number, currency: Currency = 'USD') =>
  moneyFormat(currency, 0).format(amount)

/** "+8.4%" or "-3.0%"; a dash when there is nothing to compare with. */
export const formatChange = (change: number | null) =>
  change === null ? '–' : `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`

const MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' })
const MONTH_SHORT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' })

/** "Mar 2026" for "2026-03". */
export const monthLabel = (month: string) => MONTH.format(new Date(`${month}-01T00:00:00Z`))
/** "Mar" for "2026-03". */
export const monthShort = (month: string) => MONTH_SHORT.format(new Date(`${month}-01T00:00:00Z`))

/** The month ("YYYY-MM") of an ISO timestamp, in UTC. */
export const monthOf = (iso: string) => iso.slice(0, 7)

export const round2 = (value: number) => Math.round(value * 100) / 100

/** The month ("YYYY-MM") of the sample-data moment. */
export const CURRENT_MONTH = new Date(MOCK_NOW).toISOString().slice(0, 7)

/** The month before `month`. */
export function previousMonth(month: string): string {
  const [year, m] = month.split('-').map(Number)
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, '0')}`
}

/** The percentage change from `before` to `after`, or null when there is no base to compare with. */
export const percentChange = (after: number, before: number): number | null =>
  before === 0 ? null : ((after - before) / before) * 100
