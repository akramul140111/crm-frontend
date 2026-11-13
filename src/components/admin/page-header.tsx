import Link from 'next/link'
import { Fragment } from 'react'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

export interface Crumb {
  label: string
  /** Leave out for the current page. */
  href?: string
}

/**
 * The top of an admin page: breadcrumbs, the title with its description, and the page's main actions. Anything passed as
 * children sits at the bottom of the header, such as a few figures that belong to the page as a whole.
 */
export function PageHeader({
  title,
  description,
  crumbs,
  badge,
  actions,
  children,
}: {
  title: string
  description: string
  crumbs: readonly Crumb[]
  /** Shown beside the title, for example the CRM the page is in. */
  badge?: React.ReactNode
  actions?: React.ReactNode
  /** Shown under the title and the actions, inside the header. */
  children?: React.ReactNode
}) {
  return (
    <header
      className="from-primary/12 via-accent/50 to-card ring-border flex flex-col gap-4 rounded-md bg-linear-to-r p-5 shadow-sm ring-1 md:p-6"
      data-slot="page-header"
    >
      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1
            return (
              <Fragment key={`${crumb.label}-${index}`}>
                <BreadcrumbItem>
                  {crumb.href && !last ? (
                    <BreadcrumbLink render={<Link href={crumb.href} />}>{crumb.label}</BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
                {!last && <BreadcrumbSeparator />}
              </Fragment>
            )
          })}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1>{title}</h1>
            {badge}
          </div>
          <p className="text-muted-foreground max-w-3xl">{description}</p>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  )
}
