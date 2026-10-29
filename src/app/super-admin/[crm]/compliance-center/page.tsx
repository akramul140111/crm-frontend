import type { Metadata } from 'next'
import { ComplianceCenterPage } from '@/features/super-admin/compliance/compliance-center-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Compliance Center' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function ComplianceCenterRoute({ params }: PageProps<'/super-admin/[crm]/compliance-center'>) {
  return (
    <CrmPage params={params} slug={['compliance-center']}>
      {(crm) => <ComplianceCenterPage crm={crm} />}
    </CrmPage>
  )
}
