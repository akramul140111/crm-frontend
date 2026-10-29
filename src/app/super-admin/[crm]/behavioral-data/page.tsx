import type { Metadata } from 'next'
import { BehavioralDataPage } from '@/features/super-admin/ai-governance/data-governance-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Behavioral Data' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function BehavioralDataRoute({ params }: PageProps<'/super-admin/[crm]/behavioral-data'>) {
  return (
    <CrmPage params={params} slug={['behavioral-data']}>
      {(crm) => <BehavioralDataPage crm={crm} />}
    </CrmPage>
  )
}
