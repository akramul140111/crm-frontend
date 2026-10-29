import type { Metadata } from 'next'
import { IntegrationsPage } from '@/features/super-admin/infrastructure/integrations-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Integrations' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function IntegrationsRoute({ params }: PageProps<'/super-admin/[crm]/integrations'>) {
  return (
    <CrmPage params={params} slug={['integrations']}>
      {(crm) => <IntegrationsPage crm={crm} />}
    </CrmPage>
  )
}
