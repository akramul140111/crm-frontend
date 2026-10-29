import type { Metadata } from 'next'
import { BillingAutomationPage } from '@/features/super-admin/commercial/billing-automation/billing-automation-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Billing Automation' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function BillingAutomation({ params }: PageProps<'/super-admin/[crm]/billing-automation'>) {
  return (
    <CrmPage params={params} slug={['billing-automation']}>
      {(crm) => <BillingAutomationPage crm={crm} />}
    </CrmPage>
  )
}
