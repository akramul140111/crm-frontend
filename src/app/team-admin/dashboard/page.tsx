import type { Metadata } from 'next'
import { TeamAdminLanding } from '@/features/team-admin/pages/team-admin-landing'

export const metadata: Metadata = { title: 'Dashboard' }

/** Where a Team Admin lands after login. It goes on to the dashboard of the organization's CRM. */
export default function TeamAdminDashboard() {
  return <TeamAdminLanding />
}
