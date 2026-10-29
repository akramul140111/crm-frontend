import type { Metadata } from 'next'
import { ConsentVaultPage } from '@/features/super-admin/compliance/consent-vault-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Consent Vault' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function ConsentVaultRoute({ params }: PageProps<'/super-admin/[crm]/consent-vault'>) {
  return (
    <CrmPage params={params} slug={['consent-vault']}>
      {(crm) => <ConsentVaultPage crm={crm} />}
    </CrmPage>
  )
}
