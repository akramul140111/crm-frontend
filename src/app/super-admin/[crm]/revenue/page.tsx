import type { Metadata } from 'next'
import { RevenuePage } from '@/features/super-admin/commercial/revenue/revenue-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Revenue Overview' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function RevenueOverview({ params }: PageProps<'/super-admin/[crm]/revenue'>) {
  return (
    <CrmPage params={params} slug={['revenue']}>
      {(crm) => <RevenuePage crm={crm} />}
    </CrmPage>
  )
}
