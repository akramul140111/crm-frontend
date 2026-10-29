import type { Metadata } from 'next'
import { PaymentGatewayPage } from '@/features/super-admin/commercial/payment-gateway/payment-gateway-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Payment Gateway' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function PaymentGateway({ params }: PageProps<'/super-admin/[crm]/payment-gateway'>) {
  return (
    <CrmPage params={params} slug={['payment-gateway']}>
      {(crm) => <PaymentGatewayPage crm={crm} />}
    </CrmPage>
  )
}
