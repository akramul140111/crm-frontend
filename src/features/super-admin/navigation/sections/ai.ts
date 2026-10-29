import {
  ActivityIcon,
  AudioLinesIcon,
  BotIcon,
  BrainCircuitIcon,
  LandmarkIcon,
  HouseIcon,
} from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: AI Models & Predictive Governance. */
export const aiSection: NavGroup = {
  id: 'ai',
  label: 'AI Models & Predictive Governance',
  icon: BrainCircuitIcon,
  items: [
    {
      label: 'AI Governance Overview',
      href: '/super-admin/ai-governance',
      visibility: 'COMMON',
      icon: BrainCircuitIcon,
      description: 'Global AI settings, scoring behaviour and human-in-the-loop rules.',
      source: '1.2 Tier A, AI Model & Predictive Governance',
    },
    {
      label: 'Behavioral Data',
      href: '/super-admin/behavioral-data',
      visibility: 'COMMON',
      icon: ActivityIcon,
      description: 'Behavioral data workspace for research and automatic lead detection.',
      source: '1.2 Tier A, AI Model & Predictive Governance',
    },
    {
      label: 'Mortgage Data',
      href: '/super-admin/mortgage-data',
      visibility: 'MORTGAGE_ONLY',
      icon: LandmarkIcon,
      description: 'Mortgage data used by the lead qualification and scoring models.',
      source: '1.2 Tier A; Layer 4 (4.1, 4.5)',
    },
    {
      label: 'Realtor Data',
      href: '/super-admin/realtor-data',
      visibility: 'REALTOR_ONLY',
      icon: HouseIcon,
      description: 'Real-estate data used by the buyer and seller models and the Realtor CRM.',
      source: '1.2 Tier A; Layer 4 (4.4)',
    },
    {
      label: 'AI Management',
      href: '/super-admin/ai-management',
      visibility: 'COMMON',
      icon: BotIcon,
      description: 'Train, test and deploy predictive models for lead qualification and scoring.',
      source: '1.2 Tier A, AI Model & Predictive Governance',
    },
    {
      // added
      label: 'AI Call Flows',
      href: '/super-admin/ai-call-flows',
      visibility: 'COMMON',
      icon: AudioLinesIcon,
      description: 'AI call flows, scripts and decision logic.',
      source: '1.2 Tier A; 4.9 Voice AI Compliance Layer',
    },
  ],
}
