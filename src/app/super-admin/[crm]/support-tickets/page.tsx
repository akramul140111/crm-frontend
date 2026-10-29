import type { Metadata } from 'next'
import { SupportTicketsPage } from '@/features/super-admin/support/support-tickets-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Support Tickets' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function SupportTicketsRoute({ params }: PageProps<'/super-admin/[crm]/support-tickets'>) {
  return (
    <CrmPage params={params} slug={['support-tickets']}>
      {(crm) => <SupportTicketsPage crm={crm} />}
    </CrmPage>
  )
}
