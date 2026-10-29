import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { SubTenantsPage } from '@/features/super-admin/white-label/sub-tenants/sub-tenants-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'All Sub Tenants' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function SubTenants({ params }: PageProps<'/super-admin/[crm]/sub-tenants'>) {
  return (
    <CrmPage params={params} slug={['sub-tenants']}>
      {(crm) => <SubTenantsPage crm={crm} />}
    </CrmPage>
  )
}
