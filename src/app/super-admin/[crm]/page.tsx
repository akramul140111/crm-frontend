import { notFound, redirect } from 'next/navigation'
import { resolveCrmPage } from '@/features/super-admin/navigation/route-access'
import { crmPath, SUPER_ADMIN_HOME } from '@/features/super-admin/navigation/paths'
import { CRM_MODULES } from '@/lib/crm-module'

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

/** `/super-admin/realtor` goes to that CRM's dashboard. */
export default async function CrmIndex({ params }: PageProps<'/super-admin/[crm]'>) {
  const { crm } = await params
  const page = resolveCrmPage(crm, ['dashboard'])
  if (!page) notFound()
  redirect(crmPath(page.crm, SUPER_ADMIN_HOME))
}
