import { redirect } from 'next/navigation'
import { SUPER_ADMIN_HOME, crmPath } from '@/features/super-admin/navigation/paths'

/** The Super Admin starts in the Mortgage CRM. */
export default function SuperAdminIndex() {
  redirect(crmPath('mortgage', SUPER_ADMIN_HOME))
}
