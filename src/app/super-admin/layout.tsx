import type { Metadata } from 'next'
import type { CSSProperties } from 'react'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { ImpersonationBanner } from '@/features/super-admin/impersonation/impersonation-banner'
import { SuperAdminHeader } from '@/features/super-admin/layout/super-admin-header'
import { SuperAdminSidebar } from '@/features/super-admin/layout/super-admin-sidebar'

export const metadata: Metadata = { title: { default: 'Super Admin', template: '%s · Super Admin' } }

export default function SuperAdminLayout({ children }: LayoutProps<'/super-admin'>) {
  return (
    // A little wider than the default 16rem, so the longest page names fit without being cut off.
    <SidebarProvider style={{ '--sidebar-width': '17.5rem' } as CSSProperties}>
      <SuperAdminSidebar />
      {/* min-w-0: a flex item never shrinks below its content, so without it a wide table stretches the page. */}
      <SidebarInset className="min-w-0">
        {/* The banner and the header stick together, so the banner stays visible while the page scrolls. */}
        <div className="sticky top-0 z-20">
          <ImpersonationBanner />
          <SuperAdminHeader />
        </div>
        <div className="min-w-0 flex-1 p-4 md:p-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
