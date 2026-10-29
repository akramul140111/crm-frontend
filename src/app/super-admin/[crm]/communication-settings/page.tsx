import type { Metadata } from 'next'
import { CommunicationSettingsPage } from '@/features/super-admin/communication/settings/settings-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Communication Settings' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function CommunicationSettingsRoute({
  params,
}: PageProps<'/super-admin/[crm]/communication-settings'>) {
  return (
    <CrmPage params={params} slug={['communication-settings']}>
      {(crm) => <CommunicationSettingsPage crm={crm} />}
    </CrmPage>
  )
}
