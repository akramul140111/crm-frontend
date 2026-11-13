import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { NAV_PAGE_PARAMS } from '@/features/team-admin/navigation/nav-config'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { TeamAdminPage } from '@/features/team-admin/pages/team-admin-page'

/** Every navigation item of every CRM, Dashboard included, until each has a page of its own. */
export function generateStaticParams() {
  return [...NAV_PAGE_PARAMS]
}

type Props = PageProps<'/team-admin/[crm]/[...slug]'>

export default function TeamAdminPlaceholder({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Placeholder params={params} />
    </Suspense>
  )
}

async function Placeholder({ params }: Pick<Props, 'params'>) {
  const { crm, slug } = await params
  const page = resolveTeamAdminPage(crm, slug)
  if (!page) notFound()
  return <TeamAdminPage {...page} />
}
