import type { Metadata } from 'next'
import { DncOverridesPage } from '@/features/super-admin/compliance/dnc-overrides-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'DNC & Outreach Overrides' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function DncOverridesRoute({ params }: PageProps<'/super-admin/[crm]/dnc-overrides'>) {
  return (
    <CrmPage params={params} slug={['dnc-overrides']}>
      {(crm) => <DncOverridesPage crm={crm} />}
    </CrmPage>
  )
}
