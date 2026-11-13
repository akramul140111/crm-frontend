import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { buildUsers } from '@/features/team-admin/people/people-data'
import { UserProfilePage } from '@/features/team-admin/people/users/user-profile-page'
import { CRM_MODULES } from '@/lib/crm-module'

/** The sample users, for each CRM. A user added while the app runs is not listed here and is rendered on demand. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => buildUsers().map((user) => ({ crm, userId: user.id })))
}

type Props = PageProps<'/team-admin/[crm]/users/[userId]'>

/** A user's own page, `/team-admin/<crm>/users/<id>`. The Users page links here; it needs the same permission as the list. */
export default function TeamAdminUserPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, userId } = await params
  // The CRM must be a real one and the Users page must exist in it; which user it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['users'])) notFound()
  return <UserProfilePage userId={userId} />
}
