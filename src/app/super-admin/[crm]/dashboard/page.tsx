import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { OverviewPage } from '@/features/super-admin/platform-control/overview/overview-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Overview' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

/** Each CRM has its own dashboard, at `/super-admin/mortgage/dashboard` and `/super-admin/realtor/dashboard`. */
export default function SuperAdminDashboard({ params }: PageProps<'/super-admin/[crm]/dashboard'>) {
  return (
    <CrmPage params={params} slug={['dashboard']}>
      {(crm) => <OverviewPage crm={crm} />}
    </CrmPage>
  )
}
