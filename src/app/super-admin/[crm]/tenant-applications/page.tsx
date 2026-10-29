import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { ApplicationsPage } from '@/features/super-admin/tenant-management/applications/applications-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Tenant Applications' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function TenantApplications({ params }: PageProps<'/super-admin/[crm]/tenant-applications'>) {
  return (
    <CrmPage params={params} slug={['tenant-applications']}>
      {(crm) => <ApplicationsPage crm={crm} />}
    </CrmPage>
  )
}
