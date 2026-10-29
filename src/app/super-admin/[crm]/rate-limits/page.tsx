import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { RateLimitsPage } from '@/features/super-admin/platform-control/rate-limits/rate-limits-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Rate Limits' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function RateLimits({ params }: PageProps<'/super-admin/[crm]/rate-limits'>) {
  return (
    <CrmPage params={params} slug={['rate-limits']}>
      {(crm) => <RateLimitsPage crm={crm} />}
    </CrmPage>
  )
}
