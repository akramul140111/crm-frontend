import type { Metadata } from 'next'
import { AuditLogsPage } from '@/features/super-admin/compliance/audit-logs-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Audit Logs' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function AuditLogsRoute({ params }: PageProps<'/super-admin/[crm]/audit-logs'>) {
  return (
    <CrmPage params={params} slug={['audit-logs']}>
      {(crm) => <AuditLogsPage crm={crm} />}
    </CrmPage>
  )
}
