import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { AiDraftDetailPage } from '@/features/team-admin/communications/ai-drafts/draft-detail-page'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'
import { aiDrafts } from '@/mocks/modules/ai-features'

/** The sample AI drafts, for each CRM. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => aiDrafts.map((draft) => ({ crm, draftId: draft.id })))
}

type Props = PageProps<'/team-admin/[crm]/ai-draft-approvals/[draftId]'>

/** An AI draft's own page, `/team-admin/<crm>/ai-draft-approvals/<id>`. The AI Draft Approvals page links here; it needs the same permission as the list. */
export default function TeamAdminAiDraftPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, draftId } = await params
  // The CRM must be a real one and the AI Draft Approvals page must exist in it; which draft it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['ai-draft-approvals'])) notFound()
  return <AiDraftDetailPage draftId={draftId} />
}
