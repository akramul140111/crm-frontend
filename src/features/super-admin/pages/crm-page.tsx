import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { resolveCrmPage } from '@/features/super-admin/navigation/route-access'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import type { CrmModule } from '@/lib/crm-module'

/**
 * The shared shell of every Super Admin page under `/super-admin/<crm>/...`. It reads the route's CRM
 * behind a Suspense boundary, runs the route-level check (`resolveCrmPage`, so a page can't be opened
 * just by typing its URL) and then renders the page for that CRM.
 */
export function CrmPage({
  params,
  slug,
  children,
}: {
  params: Promise<{ crm: string }>
  /** The page's path after the CRM, such as `['rate-limits']`. */
  slug: readonly string[]
  children: (crm: CrmModule) => React.ReactNode
}) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} slug={slug}>
        {children}
      </Resolved>
    </Suspense>
  )
}

async function Resolved({
  params,
  slug,
  children,
}: {
  params: Promise<{ crm: string }>
  slug: readonly string[]
  children: (crm: CrmModule) => React.ReactNode
}) {
  const { crm } = await params
  const page = resolveCrmPage(crm, slug)
  if (!page) notFound()
  return <>{children(page.crm)}</>
}
