import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CampaignDetailPage } from '@/features/team-admin/outreach/campaign-detail-page'
import { CRM_MODULES } from '@/lib/crm-module'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'

/** The sample campaigns, for each CRM. A campaign made while the app runs is not listed here and is rendered on demand. */
export function generateStaticParams() {
  const sample = { mortgage: mortgageCommunication, realtor: realtorCommunication }
  return CRM_MODULES.flatMap((crm) =>
    sample[crm].campaigns.map((campaign) => ({ crm, campaignId: campaign.id })),
  )
}

type Props = PageProps<'/team-admin/[crm]/campaigns/[campaignId]'>

/** A campaign's own page, `/team-admin/<crm>/campaigns/<id>`. The Campaigns page links here; it needs the same permission and modules as the list. */
export default function TeamAdminCampaignPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, campaignId } = await params
  // The CRM must be a real one and the Campaigns page must exist in it; which campaign it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['campaigns'])) notFound()
  return <CampaignDetailPage campaignId={campaignId} />
}
