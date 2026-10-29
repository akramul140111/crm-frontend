import { ConstructionIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import type { NavGroup, NavItem } from '@/features/super-admin/navigation/types'
import { isScopedToCrm } from '@/features/super-admin/navigation/visibility'
import type { CrmModule } from '@/lib/crm-module'

/**
 * Stand-in for a Super Admin page that is in the navigation but not built yet. Each page is built
 * in its own step; until then its link lands here instead of a 404.
 */
export function ComingSoon({
  group,
  item,
  title,
  crm,
}: {
  group: NavGroup
  item: NavItem
  title?: string
  /** The CRM the page is opened in. A page with CRM-scoped data shows its name; a common page says it is shared. */
  crm?: CrmModule
}) {
  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">
          {crm ? `${isScopedToCrm(item) ? crmOption(crm).label : 'Both CRMs'} · ${group.label}` : group.label}
        </p>
        <h1>{title ?? item.label}</h1>
        <p className="text-muted-foreground">{item.description}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ConstructionIcon className="size-5" aria-hidden />
            This page is not built yet
          </CardTitle>
          <CardDescription>
            The navigation is ready. The page itself will be built in a later step.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="secondary">Planned</Badge>
          <span className="text-muted-foreground">Source: features PDF, {item.source}</span>
        </CardContent>
      </Card>
    </div>
  )
}
