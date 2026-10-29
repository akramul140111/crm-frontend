import { Badge } from '@/components/ui/badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import type { CrmModule } from '@/lib/crm-module'

/** A CRM's full name with its icon, so it is always clear which product a record belongs to. */
export function CrmBadge({ crm, className }: { crm: CrmModule; className?: string }) {
  const option = crmOption(crm)
  return (
    <Badge variant="secondary" className={className} data-crm={crm}>
      <option.icon aria-hidden data-icon="inline-start" />
      {option.label}
    </Badge>
  )
}

/** The CRMs a record applies to, as one badge each. */
export function CrmBadges({ crms }: { crms: readonly CrmModule[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {crms.map((crm) => (
        <CrmBadge key={crm} crm={crm} />
      ))}
    </span>
  )
}
