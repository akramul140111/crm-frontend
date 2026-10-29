import { BlocksIcon, PuzzleIcon } from 'lucide-react'
import type { NavGroup } from '@/features/super-admin/navigation/types'

/** Sidebar section: Add-ons and Optional Modules. */
export const addonsSection: NavGroup = {
  id: 'addons',
  label: 'Add-ons and Optional Modules',
  icon: PuzzleIcon,
  items: [
    {
      label: 'All Add-ons',
      href: '/super-admin/addons',
      visibility: 'COMMON',
      icon: PuzzleIcon,
      description: 'E-signature, marketing tools and AI add-ons, with usage caps per plan.',
      source: '1.2 Tier A; Layer 9 Add-On Modules',
    },
    {
      label: 'All Optional Modules',
      href: '/super-admin/optional-modules',
      visibility: 'COMMON',
      icon: BlocksIcon,
      description: 'Outbound dialing, live transfer, AI voice and screen sharing.',
      source: '1.2 Tier A, Platform & Ecosystem Control',
    },
  ],
}
