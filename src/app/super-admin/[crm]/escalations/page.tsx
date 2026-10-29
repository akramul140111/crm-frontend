import type { Metadata } from 'next'
import { EscalationsPage } from '@/features/super-admin/support/escalations-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Escalations' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function EscalationsRoute({ params }: PageProps<'/super-admin/[crm]/escalations'>) {
  return (
    <CrmPage params={params} slug={['escalations']}>
      {(crm) => <EscalationsPage crm={crm} />}
    </CrmPage>
  )
}
