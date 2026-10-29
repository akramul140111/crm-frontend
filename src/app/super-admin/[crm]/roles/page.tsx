import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { RulesPermissionsPage } from '@/features/super-admin/platform-control/rules-permissions/rules-permissions-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Global Role and Permissions' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function GlobalRulesAndPermissions({ params }: PageProps<'/super-admin/[crm]/roles'>) {
  return (
    <CrmPage params={params} slug={['roles']}>
      {(crm) => <RulesPermissionsPage crm={crm} />}
    </CrmPage>
  )
}
