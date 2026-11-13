import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { PartnerDetailPage } from '@/features/team-admin/partners/partner-detail-page'
import { CRM_MODULES } from '@/lib/crm-module'
import { referralPartners } from '@/mocks/modules/broker-referral-partners'

/** The sample referral partners, for each CRM. A partner added while the app runs is not listed here and is rendered on demand. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => referralPartners.map((partner) => ({ crm, partnerId: partner.id })))
}

type Props = PageProps<'/team-admin/[crm]/referral-partners/[partnerId]'>

/** A referral partner's own page, `/team-admin/<crm>/referral-partners/<id>`. The Referral Partners page links here; it needs the same permission as the list. */
export default function TeamAdminPartnerPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, partnerId } = await params
  // The CRM must be a real one and the Referral Partners page must exist in it; which partner it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['referral-partners'])) notFound()
  return <PartnerDetailPage partnerId={partnerId} />
}
