import type { Metadata } from 'next'
import { RoleHome } from '@/features/role-home/role-home'

export const metadata: Metadata = { title: 'Team Admin' }

export default function TeamAdminDashboard() {
  return <RoleHome role="team-admin" />
}
