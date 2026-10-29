import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { RevenueSharePage } from '@/features/super-admin/white-label/revenue/revenue-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Revenue Share and Commission' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function RevenueShare({ params }: PageProps<'/super-admin/[crm]/revenue-share'>) {
  return (
    <CrmPage params={params} slug={['revenue-share']}>
      {(crm) => <RevenueSharePage crm={crm} />}
    </CrmPage>
  )
}
