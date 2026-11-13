'use client'

import { BarChart3Icon, PhoneIcon, SlidersHorizontalIcon } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CallsSettings } from '@/features/team-admin/communications/calls/calls-settings'
import { DialSession } from '@/features/team-admin/communications/calls/dial-session'
import { DialerList } from '@/features/team-admin/communications/calls/dialer-list'
import { dialRows } from '@/features/team-admin/communications/calls/dialer-model'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import type { CrmModule } from '@/lib/crm-module'

/** The tabs of the Calls page, in the order of the page: each is its own address, `?view=<value>`; the first is the page itself. */
export const CALL_TABS = [
  { value: 'dialer', label: 'Dialer', icon: PhoneIcon },
  { value: 'settings', label: 'Settings', icon: SlidersHorizontalIcon },
  { value: 'reports', label: 'Reports', icon: BarChart3Icon },
] as const
export type CallTab = (typeof CALL_TABS)[number]['value']

/**
 * The Calls page as a dialer: a bar of tabs on top (Dialer, Settings, Reports) and under it the list of contacts to call,
 * or the dialing session of one of them, the call settings of the organization, or the call logs and recordings.
 */
export function CallsView({
  crm,
  people,
  reports,
}: {
  crm: CrmModule
  people: TenantPeople
  /** What the Reports tab shows: the call logs and what the calls used. */
  reports: React.ReactNode
}) {
  const router = useRouter()
  const params = useSearchParams()
  const asked = params.get('view')
  const tab: CallTab = CALL_TABS.find((t) => t.value === asked)?.value ?? 'dialer'
  const sessionId = tab === 'dialer' ? params.get('session') : null
  const { data } = useCommunication(crm)
  const rows = useMemo(() => dialRows(data.contacts, data.calls), [data.contacts, data.calls])
  const path = crmPath(crm, '/team-admin/calls')

  return (
    <div className="flex w-full flex-col gap-6">
      <Tabs
        value={tab}
        onValueChange={(value) => router.push(value === 'dialer' ? path : `${path}?view=${value}`)}
      >
        <TabsList aria-label="Call views">
          {CALL_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              <t.icon aria-hidden />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {tab === 'settings' ? (
        <CallsSettings people={people} />
      ) : tab === 'reports' ? (
        reports
      ) : sessionId ? (
        <DialSession crm={crm} people={people} rows={rows} contactId={sessionId} />
      ) : (
        <DialerList crm={crm} />
      )}
    </div>
  )
}
