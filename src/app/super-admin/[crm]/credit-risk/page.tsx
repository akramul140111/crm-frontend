import type { Metadata } from 'next'
import { CreditRiskPage } from '@/features/super-admin/commercial/credit-risk/credit-risk-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Advanced Credit Risk' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function AdvancedCreditRisk({ params }: PageProps<'/super-admin/[crm]/credit-risk'>) {
  return (
    <CrmPage params={params} slug={['credit-risk']}>
      {(crm) => <CreditRiskPage crm={crm} />}
    </CrmPage>
  )
}
