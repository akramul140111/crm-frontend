'use client'

import { useMemo } from 'react'
import type { Crumb } from '@/components/admin/page-header'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  CommunicationScopeProvider,
  type CommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { useTenantPeople, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import type { CrmModule } from '@/lib/crm-module'

/** The pages that belong to Outreach & Compliance rather than Communications. */
const OUTREACH_PAGES = new Set([
  'Templates & Snippets',
  'Follow-Up Sequences',
  'Post-closing follow-up',
  'Campaigns',
  'SMS keywords',
  'Consent & DNC',
  'Consent vault',
  'Communication Settings',
  'Call windows & frequency caps',
])

/** The breadcrumbs of a page of Communications or Outreach & Compliance: Team Admin, the section, and the page. */
export const communicationsCrumbs = (crm: CrmModule, page: string): Crumb[] => [
  { label: 'Team Admin', href: crmPath(crm, '/team-admin/dashboard') },
  { label: OUTREACH_PAGES.has(page) ? 'Outreach & Compliance' : 'Communications' },
  { label: page },
]

/**
 * Runs a Communication page for the signed-in organization: it sees only that organization's contacts and conversations
 * for the CRM it is in. It may reply, start conversations and place practice calls only with `communication:create`, and
 * assign, resolve and note conversations with the permission to read them.
 */
export function TeamAdminCommunicationScope({
  people,
  children,
}: {
  people: TenantPeople
  children: React.ReactNode
}) {
  // Writing to contacts needs `communication:create`, which the Team Admin role does not hold: loan officers and agents
  // write. Overseeing the inbox (assigning, resolving, noting) needs only the permission to read it.
  const canWork = people.can('communication:create')
  const canManage = people.can('communication:read')
  const scope = useMemo<CommunicationScope>(
    () => ({
      tenantId: people.tenantId,
      crumbs: communicationsCrumbs,
      canWork,
      canManage,
      can: people.can,
      // Inbound call rules are not a Team Admin page.
      callRoutingHref: () => null,
      callLogsHref: (crm) => crmPath(crm, '/team-admin/calls'),
      inboxHref: (crm, channel) => crmPath(crm, channel === 'SMS' ? '/team-admin/sms' : '/team-admin/email'),
    }),
    [people.tenantId, canWork, canManage, people.can],
  )
  return <CommunicationScopeProvider value={scope}>{children}</CommunicationScopeProvider>
}

/** A page of the Communications section: waits for the session, then renders with the organization's scope. */
export function withCommunicationScope(
  Page: (props: { crm: CrmModule; people: TenantPeople }) => React.JSX.Element,
) {
  return function ScopedCommunicationPage() {
    const people = useTenantPeople()
    if (!people) return <ComingSoonSkeleton />
    return (
      <TeamAdminCommunicationScope people={people}>
        <Page crm={people.crm} people={people} />
      </TeamAdminCommunicationScope>
    )
  }
}
