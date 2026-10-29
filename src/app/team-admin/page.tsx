import { redirect } from 'next/navigation'
import { homeFor } from '@/lib/auth/roles'

export default function TeamAdminIndex() {
  redirect(homeFor('team-admin'))
}
