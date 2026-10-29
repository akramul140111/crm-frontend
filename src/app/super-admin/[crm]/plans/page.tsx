import type { Metadata } from 'next'
import { PlansPage } from '@/features/super-admin/commercial/plans/plans-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Plans' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function Plans({ params }: PageProps<'/super-admin/[crm]/plans'>) {
  return (
    <CrmPage params={params} slug={['plans']}>
      {(crm) => <PlansPage crm={crm} />}
    </CrmPage>
  )
}
