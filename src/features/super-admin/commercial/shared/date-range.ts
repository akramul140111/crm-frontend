import { ALL } from '@/components/admin/table-state'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'

const DAY_MS = 86_400_000

/** Look-back ranges for a date filter, in days. `ALL` is every date. */
export const DATE_RANGE_OPTIONS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '180', label: 'Last 6 months' },
  { value: '365', label: 'Last 12 months' },
] as const

/** Whether an ISO date falls within the range ("ALL" or a number of days back from the sample moment). */
export function inDateRange(iso: string | null | undefined, range: string, now = MOCK_NOW): boolean {
  if (range === ALL) return true
  if (!iso) return false
  const at = Date.parse(iso)
  return at >= now - Number(range) * DAY_MS && at <= now + DAY_MS
}
