import type { Metadata } from 'next'
import { AiActivityLogsPage } from '@/features/super-admin/compliance/ai-activity-logs-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'AI Activity Logs' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function AiActivityLogsRoute({ params }: PageProps<'/super-admin/[crm]/ai-activity-logs'>) {
  return (
    <CrmPage params={params} slug={['ai-activity-logs']}>
      {(crm) => <AiActivityLogsPage crm={crm} />}
    </CrmPage>
  )
}
