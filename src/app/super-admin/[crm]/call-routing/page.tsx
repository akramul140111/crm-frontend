import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CallRoutingPage } from '@/features/super-admin/platform-control/call-routing/call-routing-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Call Routing' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function CallRouting({ params }: PageProps<'/super-admin/[crm]/call-routing'>) {
  return (
    <CrmPage params={params} slug={['call-routing']}>
      {(crm) => <CallRoutingPage crm={crm} />}
    </CrmPage>
  )
}
