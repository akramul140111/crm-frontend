import type { Metadata } from 'next'
import { LicensesPage } from '@/features/super-admin/commercial/licenses/licenses-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Licenses' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function Licenses({ params }: PageProps<'/super-admin/[crm]/licenses'>) {
  return (
    <CrmPage params={params} slug={['licenses']}>
      {(crm) => <LicensesPage crm={crm} />}
    </CrmPage>
  )
}
