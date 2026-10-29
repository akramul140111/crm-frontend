import {
  ClipboardListIcon,
  HistoryIcon,
  PhoneOffIcon,
  ScaleIcon,
  ScrollTextIcon,
  VaultIcon,
} from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Compliance and Audit Logs. */
export const complianceSection: NavGroup = {
  id: 'compliance',
  label: 'Compliance and Audit Logs',
  icon: ScaleIcon,
  items: [
    {
      label: 'Consent Vault',
      href: '/super-admin/consent-vault',
      visibility: 'COMMON',
      icon: VaultIcon,
      description: 'Unalterable consent records with timestamp, IP, source and disclosure version.',
      source: '1.3 The Consent Vault',
    },
    {
      label: 'Compliance Center',
      href: '/super-admin/compliance-center',
      visibility: 'COMMON',
      icon: ScaleIcon,
      description: 'Platform-wide compliance rules and mandatory consent checks.',
      source: '1.2 Tier A, Compliance & Audit Oversight',
    },
    {
      label: 'AI Activity Logs',
      href: '/super-admin/ai-activity-logs',
      visibility: 'COMMON',
      icon: HistoryIcon,
      description: 'Reasoning and inputs behind every AI decision, searchable by date, lead and type.',
      source: '1.6 AI Transparency Logs',
    },
    {
      // added
      label: 'Audit Trail',
      href: '/super-admin/audit-trail',
      visibility: 'COMMON',
      icon: ScrollTextIcon,
      description: 'Append-only log of who changed what, with previous and new values.',
      source: '1.6 Action Audit',
    },
    {
      // added
      label: 'DNC & Outreach Overrides',
      href: '/super-admin/dnc-overrides',
      visibility: 'COMMON',
      icon: PhoneOffIcon,
      description: 'Consent overrides, DNC release requests and blocked outreach attempts.',
      source: '1.2 Tier A, Compliance & Audit Oversight',
    },
    {
      // added
      label: 'Audit Logs',
      href: '/super-admin/audit-logs',
      visibility: 'COMMON',
      icon: ClipboardListIcon,
      description: 'Every audit record in one list: action audit, AI activity and compliance reviews.',
      source: '1.6 Action Audit; 1.6 AI Transparency Logs; 1.2 Tier A, Compliance & Audit Oversight',
    },
  ],
}
