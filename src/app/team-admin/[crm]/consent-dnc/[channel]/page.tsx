import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { ConsentChannelPage } from '@/features/team-admin/outreach/consent-channel-page'
import { CONSENT_CHANNEL_SLUGS, isConsentChannelSlug } from '@/features/team-admin/outreach/outreach-hrefs'
import { CRM_MODULES } from '@/lib/crm-module'

/** The three channels the page counts, for each CRM. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) => CONSENT_CHANNEL_SLUGS.map((channel) => ({ crm, channel })))
}

type Props = PageProps<'/team-admin/[crm]/consent-dnc/[channel]'>

/** One consent channel's page, `/team-admin/<crm>/consent-dnc/<sms|email|voicemail>`. The Consent & DNC page links here; it needs the same permission as the list. */
export default function TeamAdminConsentChannelPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, channel } = await params
  // The CRM must be a real one, the Consent & DNC page must exist in it, and the channel must be one of the three.
  if (!resolveTeamAdminPage(crm, ['consent-dnc']) || !isConsentChannelSlug(channel)) notFound()
  return <ConsentChannelPage slug={channel} />
}
