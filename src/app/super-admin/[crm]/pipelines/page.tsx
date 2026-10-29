import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { PipelinesPage } from '@/features/super-admin/pipeline-builder/pipelines/pipelines-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Pipelines' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function Pipelines({ params }: PageProps<'/super-admin/[crm]/pipelines'>) {
  return (
    <CrmPage params={params} slug={['pipelines']}>
      {(crm) => <PipelinesPage crm={crm} />}
    </CrmPage>
  )
}
