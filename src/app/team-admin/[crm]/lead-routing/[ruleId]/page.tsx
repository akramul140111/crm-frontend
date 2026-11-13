import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { buildRules } from '@/features/team-admin/leads-crm/leads-data'
import { RuleDetailPage } from '@/features/team-admin/leads-crm/routing/rule-detail-page'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'

/** The sample routing rules, for each CRM. A rule added while the app runs is not listed here and is rendered on demand. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => buildRules().map((rule) => ({ crm, ruleId: rule.id })))
}

type Props = PageProps<'/team-admin/[crm]/lead-routing/[ruleId]'>

/** A routing rule's own page, `/team-admin/<crm>/lead-routing/<id>`. The Lead Routing page links here; it needs the same permission as the list. */
export default function TeamAdminRulePage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, ruleId } = await params
  // The CRM must be a real one and the Lead Routing page must exist in it; which rule it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['lead-routing'])) notFound()
  return <RuleDetailPage ruleId={ruleId} />
}
