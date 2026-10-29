import type { Metadata } from 'next'
import { InvoicesPage } from '@/features/super-admin/commercial/invoices/invoices-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Invoices' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function Invoices({ params }: PageProps<'/super-admin/[crm]/invoices'>) {
  return (
    <CrmPage params={params} slug={['invoices']}>
      {(crm) => <InvoicesPage crm={crm} />}
    </CrmPage>
  )
}
