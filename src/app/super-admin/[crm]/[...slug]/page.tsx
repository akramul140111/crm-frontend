import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoon } from '@/features/super-admin/pages/coming-soon'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { NAV_PAGE_PARAMS } from '@/features/super-admin/navigation/nav-config'
import { resolveCrmPage } from '@/features/super-admin/navigation/route-access'

/** Every navigation item of every CRM that has no page of its own yet. */
export function generateStaticParams() {
  return [...NAV_PAGE_PARAMS]
}

type Props = PageProps<'/super-admin/[crm]/[...slug]'>

export default function SuperAdminPlaceholder({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Placeholder params={params} />
    </Suspense>
  )
}

async function Placeholder({ params }: Pick<Props, 'params'>) {
  const { crm, slug } = await params
  const page = resolveCrmPage(crm, slug)
  if (!page) notFound()
  return <ComingSoon {...page} />
}
