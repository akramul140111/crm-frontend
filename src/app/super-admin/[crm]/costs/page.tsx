import type { Metadata } from 'next'
import { CostsPage } from '@/features/super-admin/commercial/costs/costs-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Cost Overview' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function CostOverview({ params }: PageProps<'/super-admin/[crm]/costs'>) {
  return (
    <CrmPage params={params} slug={['costs']}>
      {(crm) => <CostsPage crm={crm} />}
    </CrmPage>
  )
}
