import { CalendarCheckIcon, CalendarDaysIcon, ClockIcon, FileChartColumnIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: HR & Attendance. Clock in and out, breaks, corrections, leave and holidays, and the attendance
 * reports. Task Management & HR Tracking is a core module. The PDF names no payroll, so there is no payroll page.
 */
export const hrAttendanceSection: TeamAdminNavGroup = {
  id: 'hr-attendance',
  label: 'HR & Attendance',
  icon: CalendarCheckIcon,
  items: [
    {
      label: 'Attendance',
      href: '/team-admin/attendance',
      visibility: 'COMMON',
      icon: ClockIcon,
      description: 'The team’s clock-ins, breaks and daily status, and the corrections waiting for approval.',
      source: '8.2.2 Attendance: clock in and out, breaks, daily status, corrections',
      permission: 'attendance:read',
    },
    {
      label: 'Leave & Holidays',
      href: '/team-admin/leave-holidays',
      visibility: 'COMMON',
      icon: CalendarDaysIcon,
      description: 'Leave marked and requested, and the holidays of the account.',
      source: '8.2.2 Leave and holidays',
      permission: 'attendance:approve',
    },
    {
      label: 'Attendance Reports',
      href: '/team-admin/attendance-reports',
      visibility: 'COMMON',
      icon: FileChartColumnIcon,
      description: 'Attendance summary and exception reports, with export.',
      source: '8.2.4 Attendance summary and exception reports; 8.2.2 Exports',
      permission: 'attendance:export',
    },
  ],
}
