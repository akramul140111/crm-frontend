import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { LenderDetailPage } from '@/features/team-admin/partners/lender-detail-page'
import { lenders } from '@/mocks/modules/lender-management'

/** The sample lenders, for the Mortgage CRM, the only CRM that has them. A lender added while the app runs is rendered on demand. */
export function generateStaticParams() {
  return lenders.map((lender) => ({ crm: 'mortgage', lenderId: lender.id }))
}

type Props = PageProps<'/team-admin/[crm]/lenders/[lenderId]'>

/** A lender's own page, `/team-admin/mortgage/lenders/<id>`. The Lenders page links here; it needs the same permission as the list. */
export default function TeamAdminLenderPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, lenderId } = await params
  // The Lenders page must exist in this CRM (Realtor has none); which lender it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['lenders'])) notFound()
  return <LenderDetailPage lenderId={lenderId} />
}
