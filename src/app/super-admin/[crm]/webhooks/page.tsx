import type { Metadata } from 'next'
import { WebhooksPage } from '@/features/super-admin/infrastructure/webhooks-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Webhooks' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function WebhooksRoute({ params }: PageProps<'/super-admin/[crm]/webhooks'>) {
  return (
    <CrmPage params={params} slug={['webhooks']}>
      {(crm) => <WebhooksPage crm={crm} />}
    </CrmPage>
  )
}
