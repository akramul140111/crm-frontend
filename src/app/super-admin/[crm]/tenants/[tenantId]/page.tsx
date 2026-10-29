import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { TenantDetailPage } from '@/features/super-admin/tenant-management/tenants/tenant-detail-page'
import { CRM_MODULES } from '@/lib/crm-module'
import { initialCrmTenantData } from '@/mocks/tenant-management/by-crm'

export const metadata: Metadata = { title: 'Tenant details' }

/** The sample tenants are built ahead of time; a tenant created in the browser is rendered when it is opened. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) =>
    initialCrmTenantData(crm).tenants.map((tenant) => ({ crm, tenantId: tenant.id })),
  )
}

export default function TenantDetails({ params }: PageProps<'/super-admin/[crm]/tenants/[tenantId]'>) {
  return (
    <CrmPage params={params} slug={['tenants']}>
      {(crm) => <Details params={params} crm={crm} />}
    </CrmPage>
  )
}

async function Details({
  params,
  crm,
}: {
  params: PageProps<'/super-admin/[crm]/tenants/[tenantId]'>['params']
  crm: (typeof CRM_MODULES)[number]
}) {
  const { tenantId } = await params
  return <TenantDetailPage crm={crm} tenantId={tenantId} />
}
