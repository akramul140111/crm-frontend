import type { Metadata } from 'next'
import { AddOnsPage } from '@/features/super-admin/addons/module-pages'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'All Add-ons' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function AddOnsRoute({ params }: PageProps<'/super-admin/[crm]/addons'>) {
  return (
    <CrmPage params={params} slug={['addons']}>
      {(crm) => <AddOnsPage crm={crm} />}
    </CrmPage>
  )
}
