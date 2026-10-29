import type { Metadata } from 'next'
import { OptionalModulesPage } from '@/features/super-admin/addons/module-pages'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'All Optional Modules' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function OptionalModulesRoute({ params }: PageProps<'/super-admin/[crm]/optional-modules'>) {
  return (
    <CrmPage params={params} slug={['optional-modules']}>
      {(crm) => <OptionalModulesPage crm={crm} />}
    </CrmPage>
  )
}
