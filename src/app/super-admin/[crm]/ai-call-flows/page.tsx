import type { Metadata } from 'next'
import { AiCallFlowsPage } from '@/features/super-admin/ai-governance/ai-call-flows-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'AI Call Flows' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function AiCallFlowsRoute({ params }: PageProps<'/super-admin/[crm]/ai-call-flows'>) {
  return (
    <CrmPage params={params} slug={['ai-call-flows']}>
      {(crm) => <AiCallFlowsPage crm={crm} />}
    </CrmPage>
  )
}
