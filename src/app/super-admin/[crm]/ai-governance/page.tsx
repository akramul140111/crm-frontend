import type { Metadata } from 'next'
import { GovernanceOverviewPage } from '@/features/super-admin/ai-governance/governance-overview-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'AI Governance Overview' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function GovernanceOverviewRoute({ params }: PageProps<'/super-admin/[crm]/ai-governance'>) {
  return (
    <CrmPage params={params} slug={['ai-governance']}>
      {(crm) => <GovernanceOverviewPage crm={crm} />}
    </CrmPage>
  )
}
