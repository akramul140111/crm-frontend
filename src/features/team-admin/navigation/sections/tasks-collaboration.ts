import { CalendarClockIcon, ChartColumnIcon, ListChecksIcon, SquareCheckBigIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Tasks & Collaboration. Assigning and following up work, and the team's announcements and meetings. Team
 * chat is not a page of its own: it is part of the Team Inbox, in Communications. Tasks and team communication are core modules of every plan.
 */
export const tasksCollaborationSection: TeamAdminNavGroup = {
  id: 'tasks-collaboration',
  label: 'Tasks & Collaboration',
  icon: ListChecksIcon,
  items: [
    {
      label: 'Tasks',
      href: '/team-admin/tasks',
      visibility: 'COMMON',
      icon: SquareCheckBigIcon,
      description:
        'Create, assign and follow tasks for the team, with the views, statuses and priorities of the account.',
      source: '8.2 Task management (creation, assignment, statuses, views, priority, recurring)',
      permission: 'task:read',
    },
    {
      label: 'Task Reports',
      href: '/team-admin/task-reports',
      visibility: 'COMMON',
      icon: ChartColumnIcon,
      description: 'Daily, weekly and monthly task reports and the completion of the team.',
      source: '8.2.4 Daily, weekly and monthly task reports',
      permission: 'report:read',
    },
    {
      label: 'Announcements & Meetings',
      href: '/team-admin/announcements-meetings',
      visibility: 'COMMON',
      icon: CalendarClockIcon,
      description: 'Announcements to the team, and meetings with Zoom or Meet links.',
      source: '8.3 Announcements and meetings',
      permission: null,
    },
  ],
}
