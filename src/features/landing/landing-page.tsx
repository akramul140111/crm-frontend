import { LandingFooter } from '@/features/landing/landing-footer'
import { LandingHeader } from '@/features/landing/landing-header'
import { LandingHero } from '@/features/landing/landing-hero'
import { LandingSections } from '@/features/landing/landing-sections'

export function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <LandingHeader />
      <main className="flex-1">
        <LandingHero />
        <LandingSections />
      </main>
      <LandingFooter />
    </div>
  )
}
