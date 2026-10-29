import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { TenantsPage } from '@/features/super-admin/tenant-management/tenants/tenants-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'All Tenants' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function Tenants({ params }: PageProps<'/super-admin/[crm]/tenants'>) {
  return (
    <CrmPage params={params} slug={['tenants']}>
      {(crm) => <TenantsPage crm={crm} />}
    </CrmPage>
  )
}
