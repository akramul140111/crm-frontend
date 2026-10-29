import type { Metadata } from 'next'
import { PlatformSettingsPage } from '@/features/super-admin/infrastructure/settings-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Settings' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function PlatformSettingsRoute({ params }: PageProps<'/super-admin/[crm]/settings'>) {
  return (
    <CrmPage params={params} slug={['settings']}>
      {(crm) => <PlatformSettingsPage crm={crm} />}
    </CrmPage>
  )
}
