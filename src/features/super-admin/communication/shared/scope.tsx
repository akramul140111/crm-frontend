'use client'

import { createContext, useContext } from 'react'
import type { Crumb } from '@/components/admin/page-header'
import { communicationCrumbs } from '@/features/super-admin/communication/shared/crumbs'
import { SUPER_ADMIN_HOME, crmPath } from '@/features/super-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/**
 * Where a Communication page is shown. The pages were written for the Super Admin, who sees every organization of a
 * CRM; the Team Admin shows the same pages for one organization. The scope says which organization (if any) to keep, what
 * the breadcrumbs and links are, and whether the signed-in person may write (reply, assign, add notes) or only read.
 */
export interface CommunicationScope {
  /** Keep only this organization's contacts and what hangs off them. Null shows everything of the CRM. */
  tenantId: string | null
  crumbs: (crm: CrmModule, page: string) => Crumb[]
  /** May reply, start a conversation, edit a call note and place practice calls: what the people who talk to contacts do. */
  canWork: boolean
  /** May assign, resolve and archive conversations and add internal notes: what a team lead does to oversee the inbox. */
  canManage: boolean
  /** Whether the signed-in person holds a permission such as `communication_template:update`. */
  can: (permission: string) => boolean
  /** Where inbound call rules live, or null when this area has no such page. */
  callRoutingHref: (crm: CrmModule) => string | null
  /** Where the full list of calls is. */
  callLogsHref: (crm: CrmModule) => string
  /** Where the conversations of a channel are listed (a conversation is opened with `?conversation=<id>`). */
  inboxHref: (crm: CrmModule, channel: 'SMS' | 'EMAIL') => string
}

export const SUPER_ADMIN_SCOPE: CommunicationScope = {
  tenantId: null,
  crumbs: communicationCrumbs,
  canWork: true,
  canManage: true,
  can: () => true,
  callRoutingHref: (crm) => crmPath(crm, '/super-admin/call-routing'),
  callLogsHref: (crm) => crmPath(crm, '/super-admin/call-logs'),
  inboxHref: (crm, channel) =>
    crmPath(crm, channel === 'SMS' ? '/super-admin/sms-inbox' : '/super-admin/email-inbox'),
}

const ScopeContext = createContext<CommunicationScope>(SUPER_ADMIN_SCOPE)

export const CommunicationScopeProvider = ScopeContext.Provider
export const useCommunicationScope = () => useContext(ScopeContext)

/** The breadcrumbs of a Communication page, for the area it is shown in. */
export function useCommunicationCrumbs(crm: CrmModule, page: string): Crumb[] {
  return useCommunicationScope().crumbs(crm, page)
}

export { SUPER_ADMIN_HOME }
