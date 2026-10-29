import { ArrowRightIcon, Building2Icon, HandshakeIcon, UsersIcon, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CONTAINER } from '@/features/landing/landing-content'
import resellers from '@/mocks/02-white-label-reseller/resellers.json'
import tenants from '@/mocks/03-tenant-management/tenants.json'
import users from '@/mocks/04-users-roles-permissions/users.json'

const activeTenants = tenants.filter((t) => t.status === 'ACTIVE').length

const STATS: readonly { label: string; value: number; icon: LucideIcon }[] = [
  { label: 'Tenants', value: tenants.length, icon: Building2Icon },
  { label: 'Active tenants', value: activeTenants, icon: Building2Icon },
  { label: 'Users', value: users.length, icon: UsersIcon },
  { label: 'Partners', value: resellers.length, icon: HandshakeIcon },
]

const STATUSES = ['ACTIVE', 'TRIAL', 'SUSPENDED'] as const

/** A static preview of the Super Admin overview, built from the mock data. */
function DashboardPreview() {
  return (
    <Card className="w-full shadow-lg" aria-label="Preview of the Super Admin overview">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Platform &amp; Ecosystem Control</CardTitle>
          <Badge variant="secondary">Sample data</Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <dl className="grid grid-cols-2 gap-3">
          {STATS.map((stat) => (
            <div key={stat.label} className="bg-muted/50 flex items-center gap-3 rounded-lg p-3">
              <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-md">
                <stat.icon className="size-4" aria-hidden />
              </span>
              <div>
                <dd className="text-xl leading-none font-semibold">{stat.value}</dd>
                <dt className="text-muted-foreground mt-1 text-xs">{stat.label}</dt>
              </div>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Tenants by status</p>
          {STATUSES.map((status) => {
            const count = tenants.filter((t) => t.status === status).length
            return (
              <div key={status} className="flex items-center gap-3 text-xs">
                <span className="text-muted-foreground w-20 capitalize">{status.toLowerCase()}</span>
                <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
                  <div
                    className="bg-primary h-full rounded-full"
                    style={{ width: `${(count / tenants.length) * 100}%` }}
                  />
                </div>
                <span className="w-4 text-right font-medium tabular-nums">{count}</span>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

export function LandingHero() {
  return (
    <section className="from-primary/10 via-background to-background bg-gradient-to-b">
      <div className={`${CONTAINER} grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2`}>
        <div className="flex flex-col items-start gap-6">
          <Badge variant="secondary">Enterprise platform</Badge>
          <h1 className="text-4xl md:text-5xl">The control tower for mortgage and real estate teams</h1>
          <p className="text-muted-foreground max-w-xl text-lg">
            CLIQ CRM is a multi-tenant, white-label CRM with role-based access, pipelines, AI governance and
            compliance built in, for both Mortgage and Realtor businesses.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className={buttonVariants({ size: 'lg' })}>
              Sign in
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
            <a href="#platform" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
              Explore the platform
            </a>
          </div>
        </div>
        <DashboardPreview />
      </div>
    </section>
  )
}
