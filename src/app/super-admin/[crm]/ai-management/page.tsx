import type { Metadata } from 'next'
import { AiManagementPage } from '@/features/super-admin/ai-governance/ai-management-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'AI Management' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function AiManagementRoute({ params }: PageProps<'/super-admin/[crm]/ai-management'>) {
  return (
    <CrmPage params={params} slug={['ai-management']}>
      {(crm) => <AiManagementPage crm={crm} />}
    </CrmPage>
  )
}
