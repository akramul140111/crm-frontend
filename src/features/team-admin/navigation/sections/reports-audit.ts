import {
  BotIcon,
  ChartPieIcon,
  LayoutListIcon,
  ScrollTextIcon,
  TrendingUpIcon,
  TrophyIcon,
} from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Reports & Audit. How the account is doing, and who did what. A Team Admin reads and exports the
 * reports of the whole account and reads its audit log. The platform-wide audit trail and AI governance stay with the
 * Super Admin.
 */
export const reportsAuditSection: TeamAdminNavGroup = {
  id: 'reports-audit',
  label: 'Reports & Audit',
  icon: ChartPieIcon,
  items: [
    {
      label: 'Reports Overview',
      href: '/team-admin/reports',
      visibility: 'PRODUCT_SPECIFIC',
      icon: LayoutListIcon,
      description:
        'All the reports of the account by category (partners, lenders, campaigns, tasks, HR), with export.',
      source: '1.2 Tier C reports and analytics; 7.3 Reports',
      permission: 'report:read',
    },
    {
      label: 'Team Performance',
      href: '/team-admin/team-performance',
      visibility: 'PRODUCT_SPECIFIC',
      icon: TrophyIcon,
      description: 'Response time, activity and conversion by person and team, and progress to goal.',
      source: '7.3 Team performance; 7.4 Goals, MTD and YTD',
      permission: 'report:read',
    },
    {
      label: 'Revenue & Forecast',
      href: '/team-admin/revenue-forecast',
      visibility: 'PRODUCT_SPECIFIC',
      icon: TrendingUpIcon,
      description: 'Closed against projected revenue and units, commission and production.',
      source: '7.4 Stage probability, projections, closed vs projected; 7.3 Commission and production',
      permission: 'report:read',
    },
    {
      label: 'AI Agent Performance',
      href: '/team-admin/ai-agent-performance',
      visibility: 'PRODUCT_SPECIFIC',
      icon: BotIcon,
      description: 'What the account’s AI features did and how well: drafts, nurture bot and AI voice.',
      source: '4.2 AI drafting and nurture bot; 4.9 Voice AI; 1.3 AI safety',
      permission: 'report:read',
      modules: ['module_ai_drafting', 'module_ai_nurture_bot', 'module_ai_voice'],
    },
    {
      label: 'Audit Logs',
      href: '/team-admin/audit-logs',
      visibility: 'COMMON',
      icon: ScrollTextIcon,
      description: 'Who changed what in the account, with previous and new values.',
      source: '1.6 Action audit; 1.2 Tier C activity logs',
      permission: 'audit_log:read',
    },
  ],
}
