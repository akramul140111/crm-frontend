import Link from 'next/link'
import { BrandMark } from '@/components/brand-mark'
import { CONTAINER, NAV_LINKS } from '@/features/landing/landing-content'

export function LandingFooter() {
  return (
    <footer className="border-t">
      <div className={`${CONTAINER} grid gap-10 py-12 md:grid-cols-3`}>
        <div className="flex flex-col gap-3">
          <BrandMark />
          <p className="text-muted-foreground max-w-xs text-sm">
            An enterprise CRM platform for Mortgage and Realtor businesses, with white-label partners and
            role-based workspaces.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-col gap-2 text-sm">
          <p className="font-medium">Explore</p>
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="text-muted-foreground hover:text-foreground">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex flex-col gap-2 text-sm">
          <p className="font-medium">Access</p>
          <Link href="/login" className="text-muted-foreground hover:text-foreground">
            Sign in
          </Link>
        </div>
      </div>
      <div className="border-t">
        <div
          className={`${CONTAINER} text-muted-foreground flex flex-col gap-1 py-6 text-xs sm:flex-row sm:justify-between`}
        >
          <p>© CLIQ CRM. All rights reserved.</p>
          <p>Enterprise Platform</p>
        </div>
      </div>
    </footer>
  )
}
