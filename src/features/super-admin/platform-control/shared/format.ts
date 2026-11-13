import { MOCK_SNAPSHOT_TIMESTAMP } from '@/mocks/modules/meta'

/** "Now" for every relative time on these pages: the moment the sample data was taken. Fixed, so server and browser agree. */
export const MOCK_NOW = Date.parse(MOCK_SNAPSHOT_TIMESTAMP)

const DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})
const DATE_TIME = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const TIME = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const NUMBER = new Intl.NumberFormat('en-US')

/** "Oct 14, 2026" in UTC. */
export const formatDate = (iso: string | null | undefined) => (iso ? DATE.format(new Date(iso)) : 'Never')

/** "Oct 14, 2026, 15:02 UTC". */
export const formatDateTime = (iso: string | null | undefined) =>
  iso ? `${DATE_TIME.format(new Date(iso))} UTC` : 'Never'

/** "15:02" in UTC. */
export const formatTime = (iso: string) => `${TIME.format(new Date(iso))} UTC`

export const formatNumber = (value: number) => NUMBER.format(value)

export const formatPercent = (value: number) => `${Math.round(value)}%`

/** "5 minutes", "2 hours", "3 days": how long a span is, to its largest whole unit. */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))} sec`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    return rest ? `${hours} h ${rest} min` : `${hours} h`
  }
  return `${Math.floor(hours / 24)} d`
}

/** "5 minutes ago" or "3 days ago", measured from the sample-data moment. */
export function formatAgo(iso: string | null | undefined, now = MOCK_NOW): string {
  if (!iso) return 'Never'
  const seconds = Math.round((now - Date.parse(iso)) / 1000)
  if (seconds < 0) return 'Just now'
  if (seconds < 60) return 'Just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  return days === 1 ? '1 day ago' : `${days} days ago`
}

/** Words that keep their own capitals in a label: "AI", "IAM", "iOS". */
const WORD_CASE: Record<string, string> = {
  ai: 'AI',
  iam: 'IAM',
  hr: 'HR',
  sms: 'SMS',
  api: 'API',
  ip: 'IP',
  mfa: 'MFA',
  sso: 'SSO',
  los: 'LOS',
  aus: 'AUS',
  dnc: 'DNC',
  kyc: 'KYC',
  aml: 'AML',
  ofac: 'OFAC',
  ios: 'iOS',
}

/** "SKILL_BASED" becomes "Skill based", "IAM" stays "IAM" and "MOBILE_IOS" becomes "Mobile iOS". A value that is not there gives an empty text. */
export function humanize(value: string | null | undefined): string {
  if (!value) return ''
  const words = value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => WORD_CASE[word] ?? word)
  const text = words.join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Two letters for an avatar. */
export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '')).toUpperCase()
}
