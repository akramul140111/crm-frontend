import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { PartnerApplicationsPage } from '@/features/super-admin/white-label/applications/applications-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'White Label Partner Applications' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function WhiteLabelApplications({
  params,
}: PageProps<'/super-admin/[crm]/white-label-applications'>) {
  return (
    <CrmPage params={params} slug={['white-label-applications']}>
      {(crm) => <PartnerApplicationsPage crm={crm} />}
    </CrmPage>
  )
}
