import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { LeadDetailPage } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-page'
import { buildLeads } from '@/features/team-admin/leads-crm/leads-data'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'

/** The sample leads, for each CRM. A lead added while the app runs is not listed here and is rendered on demand. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => buildLeads().map((lead) => ({ crm, leadId: lead.id })))
}

type Props = PageProps<'/team-admin/[crm]/leads/[leadId]'>

/** A lead's own page, `/team-admin/<crm>/leads/<id>`. The Leads page links here; it needs the same permission as the list. */
export default function TeamAdminLeadPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, leadId } = await params
  // The CRM must be a real one and the Leads page must exist in it; which lead it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['leads'])) notFound()
  return <LeadDetailPage leadId={leadId} />
}
