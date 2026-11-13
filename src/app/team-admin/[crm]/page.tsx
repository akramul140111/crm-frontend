import { notFound, redirect } from 'next/navigation'
import { TEAM_ADMIN_HOME, crmPath } from '@/features/team-admin/navigation/paths'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { CRM_MODULES } from '@/lib/crm-module'

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

/** `/team-admin/realtor` goes to that CRM's dashboard. */
export default async function CrmIndex({ params }: PageProps<'/team-admin/[crm]'>) {
  const { crm } = await params
  const page = resolveTeamAdminPage(crm, ['dashboard'])
  if (!page) notFound()
  redirect(crmPath(page.crm, TEAM_ADMIN_HOME))
}
