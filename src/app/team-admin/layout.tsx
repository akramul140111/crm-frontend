import type { Metadata } from 'next'
import type { CSSProperties } from 'react'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { TeamAdminAccessGate } from '@/features/team-admin/layout/team-admin-access-gate'
import { TeamAdminHeader } from '@/features/team-admin/layout/team-admin-header'
import { TeamAdminSidebar } from '@/features/team-admin/layout/team-admin-sidebar'

export const metadata: Metadata = { title: { default: 'Team Admin', template: '%s · Team Admin' } }

export default function TeamAdminLayout({ children }: LayoutProps<'/team-admin'>) {
  return (
    // A little wider than the default 16rem, so the longest page names fit without being cut off.
    <SidebarProvider style={{ '--sidebar-width': '17.5rem' } as CSSProperties}>
      <TeamAdminSidebar />
      {/* min-w-0: a flex item never shrinks below its content, so without it a wide table stretches the page. */}
      <SidebarInset className="min-w-0">
        <div className="sticky top-0 z-20">
          <TeamAdminHeader />
        </div>
        <div className="min-w-0 flex-1 p-4 md:p-8">
          <TeamAdminAccessGate>{children}</TeamAdminAccessGate>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
