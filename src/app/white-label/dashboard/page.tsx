import type { Metadata } from 'next'
import { RoleHome } from '@/features/role-home/role-home'

export const metadata: Metadata = { title: 'White Label Admin' }

export default function WhiteLabelAdminDashboard() {
  return <RoleHome role="white-label-admin" />
}
