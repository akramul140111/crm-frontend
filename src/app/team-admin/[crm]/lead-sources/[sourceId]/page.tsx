import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { buildSources } from '@/features/team-admin/leads-crm/leads-data'
import { SourceDetailPage } from '@/features/team-admin/leads-crm/sources/source-detail-page'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'

/** The sample lead sources, for each CRM. A source added while the app runs is not listed here and is rendered on demand. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => buildSources().map((source) => ({ crm, sourceId: source.id })))
}

type Props = PageProps<'/team-admin/[crm]/lead-sources/[sourceId]'>

/** A lead source's own page, `/team-admin/<crm>/lead-sources/<id>`. The Lead Sources page links here; it needs the same permission as the list. */
export default function TeamAdminSourcePage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, sourceId } = await params
  // The CRM must be a real one and the Lead Sources page must exist in it; which source it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['lead-sources'])) notFound()
  return <SourceDetailPage sourceId={sourceId} />
}
