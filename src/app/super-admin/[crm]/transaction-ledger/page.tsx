import type { Metadata } from 'next'
import { TransactionLedgerPage } from '@/features/super-admin/commercial/transaction-ledger/transaction-ledger-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Transaction Ledger' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function TransactionLedger({ params }: PageProps<'/super-admin/[crm]/transaction-ledger'>) {
  return (
    <CrmPage params={params} slug={['transaction-ledger']}>
      {(crm) => <TransactionLedgerPage crm={crm} />}
    </CrmPage>
  )
}
