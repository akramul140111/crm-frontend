import type { Crumb } from '@/components/admin/page-header'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { SUPER_ADMIN_HOME, crmPath } from '@/features/super-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** Breadcrumbs for a page of one of the platform sections. */
export function sectionCrumbs(crm: CrmModule, section: string, page: string): Crumb[] {
  return [{ label: 'Super Admin', href: crmPath(crm, SUPER_ADMIN_HOME) }, { label: section }, { label: page }]
}

export const optionsOf = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))

/** A status badge component for a set of labels and tones, so a status always reads the same on every page. */
export function makeBadge<T extends string>(labels: Record<T, string>, tones: Record<T, StatusTone>) {
  return function Badge({ value }: { value: T }) {
    return <StatusBadge tone={tones[value]}>{labels[value]}</StatusBadge>
  }
}

export type Product = 'COMMON' | 'MORTGAGE' | 'REALTOR'

/** Which CRM product a record belongs to, as plain badges. A common record names both. */
export function ProductBadges({ products }: { products: readonly Product[] | readonly string[] }) {
  const mortgage = products.includes('MORTGAGE') || products.includes('COMMON')
  const realtor = products.includes('REALTOR') || products.includes('COMMON')
  return (
    <span className="flex flex-wrap gap-1">
      {mortgage && <Badge variant="secondary">Mortgage</Badge>}
      {realtor && <Badge variant="secondary">Realtor</Badge>}
    </span>
  )
}

export const productText = (products: readonly string[]) => {
  const m = products.includes('MORTGAGE') || products.includes('COMMON')
  const r = products.includes('REALTOR') || products.includes('COMMON')
  return m && r ? 'Mortgage and Realtor' : m ? 'Mortgage' : r ? 'Realtor' : 'None'
}

export const PRODUCT_OPTIONS = [
  { value: 'MORTGAGE', label: 'Mortgage CRM' },
  { value: 'REALTOR', label: 'Realtor CRM' },
] as const

/** "12,480" for a count. */
export const num = (n: number) => new Intl.NumberFormat('en-US').format(n)

export const pct = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100))

/** The first `n` words of a text, with an ellipsis when it was cut. */
export const clip = (text: string, n = 90) => (text.length > n ? `${text.slice(0, n - 3)}...` : text)
