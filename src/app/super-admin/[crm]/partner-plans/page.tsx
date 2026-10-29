import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { PartnerPlansPage } from '@/features/super-admin/white-label/plans/plans-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'All Plans' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function PartnerPlans({ params }: PageProps<'/super-admin/[crm]/partner-plans'>) {
  return (
    <CrmPage params={params} slug={['partner-plans']}>
      {(crm) => <PartnerPlansPage crm={crm} />}
    </CrmPage>
  )
}
