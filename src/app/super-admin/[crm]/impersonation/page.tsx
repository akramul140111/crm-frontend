import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { LoginAsSessionsPage } from '@/features/super-admin/platform-control/login-as-sessions/login-as-sessions-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Login As Sessions' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function LoginAsSessions({ params }: PageProps<'/super-admin/[crm]/impersonation'>) {
  return (
    <CrmPage params={params} slug={['impersonation']}>
      {(crm) => <LoginAsSessionsPage crm={crm} />}
    </CrmPage>
  )
}
