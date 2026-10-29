import { GitBranchIcon, LayoutTemplateIcon } from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Pipeline Builder. */
export const pipelineBuilderSection: NavGroup = {
  id: 'pipeline-builder',
  label: 'Pipeline Builder',
  icon: GitBranchIcon,
  items: [
    {
      label: 'Templates',
      href: '/super-admin/pipeline-templates',
      visibility: 'PRODUCT_SPECIFIC',
      icon: LayoutTemplateIcon,
      description: 'System-wide default pipeline templates, pushed to tenants.',
      source: '1.7 Pipeline Customization (access scope)',
    },
    {
      label: 'Pipelines',
      href: '/super-admin/pipelines',
      visibility: 'PRODUCT_SPECIFIC',
      icon: GitBranchIcon,
      description: 'Mortgage and Realtor pipelines, stages, required fields and automation rules.',
      source: '1.7 Pipeline Types & Module Separation',
    },
  ],
}
