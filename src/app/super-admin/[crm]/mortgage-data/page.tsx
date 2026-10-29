import type { Metadata } from 'next'
import { MortgageDataPage } from '@/features/super-admin/ai-governance/data-governance-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'

export const metadata: Metadata = { title: 'Mortgage Data' }

export function generateStaticParams() {
  return [{ crm: 'mortgage' }]
}

export default function MortgageDataRoute({ params }: PageProps<'/super-admin/[crm]/mortgage-data'>) {
  return (
    <CrmPage params={params} slug={['mortgage-data']}>
      {(crm) => <MortgageDataPage crm={crm} />}
    </CrmPage>
  )
}
