import type { Metadata } from 'next'
import { SupportMessagesPage } from '@/features/super-admin/support/support-messages-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Support Messages' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function SupportMessagesRoute({ params }: PageProps<'/super-admin/[crm]/support-messages'>) {
  return (
    <CrmPage params={params} slug={['support-messages']}>
      {(crm) => <SupportMessagesPage crm={crm} />}
    </CrmPage>
  )
}
