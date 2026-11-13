import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { TeamAdminDashboard } from '@/features/team-admin/dashboard/team-admin-dashboard'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

type Props = PageProps<'/team-admin/[crm]/dashboard'>

/** Each CRM has its own dashboard: `/team-admin/mortgage/dashboard` and `/team-admin/realtor/dashboard`. */
export default function TeamAdminCrmDashboard({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm } = await params
  const page = resolveTeamAdminPage(crm, ['dashboard'])
  if (!page) notFound()
  return <TeamAdminDashboard crm={page.crm} />
}
