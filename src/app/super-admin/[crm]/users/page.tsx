import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { InternalStaffPage } from '@/features/super-admin/internal-staff/internal-staff-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Users and Team Management' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function UsersAndTeams({ params }: PageProps<'/super-admin/[crm]/users'>) {
  return (
    <CrmPage params={params} slug={['users']}>
      {(crm) => <InternalStaffPage crm={crm} />}
    </CrmPage>
  )
}
