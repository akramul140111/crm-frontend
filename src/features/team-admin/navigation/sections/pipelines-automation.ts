import { GitBranchIcon, TimerIcon, WorkflowIcon } from 'lucide-react'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'

/**
 * Sidebar section: Pipelines & Automation. How work moves through the account: its pipelines, the workflows and triggers
 * that act on them, and the SLA timers and escalations. The system and partner pipeline templates are made and pushed by
 * the Super Admin and the White Label Admin, so they are not a page of their own here: they appear as the starting points
 * and the locked pipelines inside Pipelines.
 */
export const pipelinesAutomationSection: TeamAdminNavGroup = {
  id: 'pipelines-automation',
  label: 'Pipelines & Automation',
  icon: WorkflowIcon,
  items: [
    {
      label: 'Pipelines',
      href: '/team-admin/pipelines',
      visibility: 'PRODUCT_SPECIFIC',
      icon: GitBranchIcon,
      description: 'The pipelines of the account, their stages and tasks, and the templates pushed to it.',
      source: '1.7 Pipeline permission table; 1.7 Mortgage and Realtor pipelines; 1.7 Custom pipelines',
      permission: 'pipeline:read',
    },
    {
      label: 'Workflows',
      href: '/team-admin/workflows',
      visibility: 'PRODUCT_SPECIFIC',
      icon: WorkflowIcon,
      description: 'Automations with their triggers and actions, and the builder to create and edit them.',
      source: '1.3 Milestone triggers; 2.2 Milestone automation; 1.2 Tier C automation templates',
      permission: 'workflow_automation:read',
    },
    {
      label: 'SLA & Escalations',
      href: '/team-admin/sla-escalations',
      visibility: 'PRODUCT_SPECIFIC',
      icon: TimerIcon,
      description: 'SLA timers, stuck-file alerts and who a late item is escalated to.',
      source: '1.3 SLA timers and escalation; 2.2 SLA engine and stuck-file alerts',
      permission: 'workflow_automation:read',
    },
  ],
}
