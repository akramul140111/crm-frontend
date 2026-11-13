'use client'

import { CalendarClockIcon, MegaphoneIcon } from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { Badge } from '@/components/ui/badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { AnnouncementsView } from '@/features/team-admin/tasks/announcements-view'
import { MeetingsView } from '@/features/team-admin/tasks/meetings-view'
import { taskCrumbs } from '@/features/team-admin/tasks/tasks-page'
import { useTenantTasks, type TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'

const VIEWS: readonly ViewOption[] = [
  { value: 'announcements', label: 'Announcements', icon: MegaphoneIcon },
  { value: 'meetings', label: 'Meetings', icon: CalendarClockIcon },
]

/**
 * Announcements to the team, with who has acknowledged each, and the team's meetings with their Zoom or Google Meet links
 * (the same page in both CRMs). Team chat is part of the Team Inbox.
 */
export function AnnouncementsMeetingsPage() {
  const scope = useTenantTasks()
  if (!scope) return <ComingSoonSkeleton />
  return <View scope={scope} />
}

function View({ scope }: { scope: TenantTasks }) {
  const view = useView(VIEWS)
  const { people } = scope
  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/announcements-meetings')}
        label="Team communication views"
      />
      <PageHeader
        title={view === 'meetings' ? 'Meetings' : 'Announcements'}
        description={
          view === 'meetings'
            ? `Meetings of ${people.tenantName}, with a Zoom or Google Meet link for each. Nothing is booked in a calendar or sent.`
            : `Notices to the team at ${people.tenantName}, and who has read them. Nothing is sent: they show here in this session.`
        }
        crumbs={taskCrumbs(scope, 'Announcements & Meetings')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />
      {view === 'meetings' ? <MeetingsView scope={scope} /> : <AnnouncementsView scope={scope} />}
    </div>
  )
}
