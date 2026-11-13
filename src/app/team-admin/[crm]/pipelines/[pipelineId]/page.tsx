import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { PipelineDetailPage } from '@/features/team-admin/automation/pipeline-detail-page'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'
import { initialCrmPipelineBuilderData } from '@/mocks/pipeline-builder/by-crm'

/** The sample pipelines, for each CRM. A pipeline added while the app runs is not listed here and is rendered on demand. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) =>
    initialCrmPipelineBuilderData(crm).pipelines.map((pipeline) => ({ crm, pipelineId: pipeline.id })),
  )
}

type Props = PageProps<'/team-admin/[crm]/pipelines/[pipelineId]'>

/** A pipeline's own page, `/team-admin/<crm>/pipelines/<id>`. The Pipelines page links here; it needs the same permission as the list. */
export default function TeamAdminPipelinePage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, pipelineId } = await params
  // The CRM must be a real one and the Pipelines page must exist in it; which pipeline it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['pipelines'])) notFound()
  return <PipelineDetailPage pipelineId={pipelineId} />
}
