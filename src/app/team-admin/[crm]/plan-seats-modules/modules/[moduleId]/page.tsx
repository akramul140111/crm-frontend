import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { ModuleDetailPage } from '@/features/team-admin/billing/module-detail-page'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'
import { modules } from '@/mocks/modules/platform-administration'

/** Every module of the catalogue, for each CRM. Which of them the organization may open is checked in the browser. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => modules.map((m) => ({ crm, moduleId: m.id })))
}

type Props = PageProps<'/team-admin/[crm]/plan-seats-modules/modules/[moduleId]'>

/** A module's own page, `/team-admin/<crm>/plan-seats-modules/modules/<id>`. Plan, Seats & Modules links here; it needs the same permission. */
export default function TeamAdminModulePage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, moduleId } = await params
  // The CRM must be a real one and Plan, Seats & Modules must exist in it; which module it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['plan-seats-modules'])) notFound()
  return <ModuleDetailPage moduleId={moduleId} />
}
