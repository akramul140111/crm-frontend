import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { PartnersPage } from '@/features/super-admin/white-label/partners/partners-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'White Label Partners' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function WhiteLabelPartners({ params }: PageProps<'/super-admin/[crm]/white-label-partners'>) {
  return (
    <CrmPage params={params} slug={['white-label-partners']}>
      {(crm) => <PartnersPage crm={crm} />}
    </CrmPage>
  )
}
