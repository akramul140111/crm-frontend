import type { Metadata } from 'next'
import { AuditTrailPage } from '@/features/super-admin/compliance/audit-trail-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Audit Trail' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function AuditTrailRoute({ params }: PageProps<'/super-admin/[crm]/audit-trail'>) {
  return (
    <CrmPage params={params} slug={['audit-trail']}>
      {(crm) => <AuditTrailPage crm={crm} />}
    </CrmPage>
  )
}
