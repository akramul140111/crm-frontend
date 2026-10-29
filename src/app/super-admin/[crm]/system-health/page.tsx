import type { Metadata } from 'next'
import { SystemHealthPage } from '@/features/super-admin/infrastructure/system-health-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'System Health' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function SystemHealthRoute({ params }: PageProps<'/super-admin/[crm]/system-health'>) {
  return (
    <CrmPage params={params} slug={['system-health']}>
      {(crm) => <SystemHealthPage crm={crm} />}
    </CrmPage>
  )
}
