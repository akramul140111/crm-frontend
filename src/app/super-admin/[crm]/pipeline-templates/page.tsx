import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { TemplatesPage } from '@/features/super-admin/pipeline-builder/templates/templates-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Pipeline Templates' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function PipelineTemplates({ params }: PageProps<'/super-admin/[crm]/pipeline-templates'>) {
  return (
    <CrmPage params={params} slug={['pipeline-templates']}>
      {(crm) => <TemplatesPage crm={crm} />}
    </CrmPage>
  )
}
