'use client'

import {
  ClockIcon,
  FileCheck2Icon,
  HashIcon,
  HeartHandshakeIcon,
  MegaphoneIcon,
  RepeatIcon,
  Settings2Icon,
  ShieldCheckIcon,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { CampaignsPage } from '@/features/super-admin/communication/campaigns/campaigns-page'
import { ConsentPage } from '@/features/super-admin/communication/consent/consent-page'
import { FollowUpPage } from '@/features/super-admin/communication/follow-up/follow-up-page'
import { SequencesPage } from '@/features/super-admin/communication/sequences/sequences-page'
import { CommunicationSettingsPage } from '@/features/super-admin/communication/settings/settings-page'
import { TemplatesPage } from '@/features/super-admin/communication/templates/templates-page'
import { withCommunicationScope } from '@/features/team-admin/communications/communication-scope'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { ConsentRequest } from '@/mocks/communication/types'
import { CallWindowsView } from '@/features/team-admin/outreach/call-windows-view'
import { ChannelConsentCards } from '@/features/team-admin/outreach/consent-channel-cards'
import { ConsentRequestDialog } from '@/features/team-admin/outreach/consent-details-dialogs'
import { campaignHref } from '@/features/team-admin/outreach/outreach-hrefs'
import { KeywordsView } from '@/features/team-admin/outreach/keywords-view'
import { VaultView } from '@/features/team-admin/outreach/vault-view'

const SEQUENCE_VIEWS: readonly ViewOption[] = [
  { value: 'sequences', label: 'Sequences', icon: RepeatIcon },
  { value: 'post-closing', label: 'Post-closing follow-up', icon: HeartHandshakeIcon },
]
const CAMPAIGN_VIEWS: readonly ViewOption[] = [
  { value: 'campaigns', label: 'Campaigns', icon: MegaphoneIcon },
  { value: 'keywords', label: 'SMS keywords', icon: HashIcon },
]
const CONSENT_VIEWS: readonly ViewOption[] = [
  { value: 'consent', label: 'Consent & do-not-call', icon: ShieldCheckIcon },
  { value: 'vault', label: 'Consent vault', icon: FileCheck2Icon },
]
const SETTINGS_VIEWS: readonly ViewOption[] = [
  { value: 'windows', label: 'Call windows & caps', icon: ClockIcon },
  { value: 'preferences', label: 'Sender & preferences', icon: Settings2Icon },
]

/** Templates & snippets: the texts and emails of the CRM, with the variables they may use. */
export const TemplatesScreen = withCommunicationScope(function TemplatesScreen({ crm }) {
  return <TemplatesPage crm={crm} />
})

/** Follow-up sequences, and the post-closing follow-up playbook. */
export const SequencesScreen = withCommunicationScope(function SequencesScreen({ crm }) {
  const view = useView(SEQUENCE_VIEWS)
  return (
    <div className="flex w-full flex-col gap-6">
      <ViewSwitch
        views={SEQUENCE_VIEWS}
        current={view}
        path={crmPath(crm, '/team-admin/follow-up-sequences')}
        label="Follow-up views"
      />
      {view === 'post-closing' ? <FollowUpPage crm={crm} /> : <SequencesPage crm={crm} />}
    </div>
  )
})

/** Campaigns, and the SMS keywords that bring leads in. */
export const CampaignsScreen = withCommunicationScope(function CampaignsScreen({ crm, people }) {
  const view = useView(CAMPAIGN_VIEWS)
  const router = useRouter()
  return (
    <div className="flex w-full flex-col gap-6">
      <ViewSwitch
        views={CAMPAIGN_VIEWS}
        current={view}
        path={crmPath(crm, '/team-admin/campaigns')}
        label="Campaign views"
      />
      {view === 'keywords' ? (
        <KeywordsView people={people} />
      ) : (
        <CampaignsPage
          crm={crm}
          detail={{
            href: (id) => campaignHref(crm, id),
            open: (id) => router.push(campaignHref(crm, id)),
          }}
        />
      )}
    </div>
  )
})

/** Consent and do-not-call, and the Consent Vault behind them. */
export const ConsentDncScreen = withCommunicationScope(function ConsentDncScreen({ crm }) {
  const view = useView(CONSENT_VIEWS)
  const [request, setRequest] = useState<ConsentRequest | null>(null)
  return (
    <div className="flex w-full flex-col gap-6">
      <ViewSwitch
        views={CONSENT_VIEWS}
        current={view}
        path={crmPath(crm, '/team-admin/consent-dnc')}
        label="Consent views"
      />
      {view === 'vault' ? (
        <VaultView />
      ) : (
        <>
          <ConsentPage crm={crm} aboveTabs={<ChannelConsentCards crm={crm} />} onViewRequest={setRequest} />
          <ConsentRequestDialog
            crm={crm}
            request={request}
            open={request !== null}
            onOpenChange={(open) => !open && setRequest(null)}
          />
        </>
      )}
    </div>
  )
})

/** Call windows and frequency caps, and the sender and preferences of the CRM. */
export const CommunicationSettingsScreen = withCommunicationScope(function CommunicationSettingsScreen({
  crm,
  people,
}) {
  const view = useView(SETTINGS_VIEWS)
  return (
    <div className="flex w-full flex-col gap-6">
      <ViewSwitch
        views={SETTINGS_VIEWS}
        current={view}
        path={crmPath(crm, '/team-admin/communication-settings')}
        label="Settings views"
      />
      {view === 'preferences' ? <CommunicationSettingsPage crm={crm} /> : <CallWindowsView people={people} />}
    </div>
  )
})
