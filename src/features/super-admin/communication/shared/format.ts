export {
  formatAgo,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  humanize,
  initials,
} from '@/features/super-admin/platform-control/shared/format'

/** "6:42" for a call that lasted 402 seconds, "0:09" for nine. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

/** The date part (YYYY-MM-DD) of an ISO time. */
export const dateKey = (iso: string) => iso.slice(0, 10)
