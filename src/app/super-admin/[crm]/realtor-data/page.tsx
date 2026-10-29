import type { Metadata } from 'next'
import { RealtorDataPage } from '@/features/super-admin/ai-governance/data-governance-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'

export const metadata: Metadata = { title: 'Realtor Data' }

export function generateStaticParams() {
  return [{ crm: 'realtor' }]
}

export default function RealtorDataRoute({ params }: PageProps<'/super-admin/[crm]/realtor-data'>) {
  return (
    <CrmPage params={params} slug={['realtor-data']}>
      {(crm) => <RealtorDataPage crm={crm} />}
    </CrmPage>
  )
}
