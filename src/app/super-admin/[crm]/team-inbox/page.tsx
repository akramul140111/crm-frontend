import type { Metadata } from 'next'
import { TeamInboxPage } from '@/features/super-admin/communication/inbox/team-inbox-page'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { CRM_MODULES } from '@/lib/crm-module'

export const metadata: Metadata = { title: 'Team Inbox' }

export function generateStaticParams() {
  return CRM_MODULES.map((crm) => ({ crm }))
}

export default function TeamInboxRoute({ params }: PageProps<'/super-admin/[crm]/team-inbox'>) {
  return (
    <CrmPage params={params} slug={['team-inbox']}>
      {(crm) => <TeamInboxPage crm={crm} />}
    </CrmPage>
  )
}
