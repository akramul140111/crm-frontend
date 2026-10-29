import { redirect } from 'next/navigation'
import { homeFor } from '@/lib/auth/roles'

export default function WhiteLabelAdminIndex() {
  redirect(homeFor('white-label-admin'))
}
