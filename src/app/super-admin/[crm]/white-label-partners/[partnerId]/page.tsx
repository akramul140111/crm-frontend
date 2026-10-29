import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { PartnerDetailPage } from '@/features/super-admin/white-label/partners/partner-detail-page'
import { CRM_MODULES } from '@/lib/crm-module'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'

export const metadata: Metadata = { title: 'Partner details' }

/** The sample partners are built ahead of time; a partner created in the browser is rendered when it is opened. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) =>
    initialCrmWhiteLabelData(crm).partners.map((partner) => ({ crm, partnerId: partner.id })),
  )
}

type Props = PageProps<'/super-admin/[crm]/white-label-partners/[partnerId]'>

export default function PartnerDetails({ params }: Props) {
  return (
    <CrmPage params={params} slug={['white-label-partners']}>
      {(crm) => <Details params={params} crm={crm} />}
    </CrmPage>
  )
}

async function Details({ params, crm }: { params: Props['params']; crm: (typeof CRM_MODULES)[number] }) {
  const { partnerId } = await params
  return <PartnerDetailPage crm={crm} partnerId={partnerId} />
}
