import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AREAS, CAPABILITIES, CRMS, NAV_LINKS, SECURITY_POINTS } from '@/features/landing/landing-content'
import { LandingFooter } from '@/features/landing/landing-footer'
import { LandingHeader } from '@/features/landing/landing-header'
import { LandingHero } from '@/features/landing/landing-hero'
import { LandingPage } from '@/features/landing/landing-page'
import tenants from '@/mocks/03-tenant-management/tenants.json'

describe('LandingHeader', () => {
  it('links the logo home and Sign in to /login', () => {
    render(<LandingHeader />)
    expect(screen.getByRole('link', { name: 'CLIQ CRM home' })).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('link', { name: 'Sign in' })[0]).toHaveAttribute('href', '/login')
  })

  it('has every section link in the main navigation', () => {
    render(<LandingHeader />)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const link of NAV_LINKS) {
      expect(within(nav).getByRole('link', { name: link.label })).toHaveAttribute('href', link.href)
    }
  })

  it('has a theme switch', () => {
    render(<LandingHeader />)
    expect(screen.getByRole('button', { name: 'Toggle theme' })).toBeInTheDocument()
  })

  it('opens the mobile menu and closes it after choosing a link', async () => {
    const user = userEvent.setup()
    render(<LandingHeader />)
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const mobile = await screen.findByRole('navigation', { name: 'Mobile' })
    expect(within(mobile).getAllByRole('link')).toHaveLength(NAV_LINKS.length + 1) // + Sign in

    await user.click(within(mobile).getByRole('link', { name: 'Security' }))
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument()
  })
})

describe('LandingHero', () => {
  it('has the headline and both calls to action', () => {
    render(<LandingHero />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/mortgage and real estate/i)
    expect(screen.getByRole('link', { name: /Sign in/ })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Explore the platform' })).toHaveAttribute('href', '#platform')
  })

  it('previews real mock numbers, labelled as sample data', () => {
    render(<LandingHero />)
    expect(screen.getByText('Sample data')).toBeInTheDocument()
    const tenantsStat = screen.getByText('Tenants', { selector: 'dt' }).previousElementSibling
    expect(tenantsStat).toHaveTextContent(String(tenants.length))
  })

  it('shows a bar for every tenant status', () => {
    render(<LandingHero />)
    for (const status of ['active', 'trial', 'suspended']) {
      expect(screen.getByText(status)).toBeInTheDocument()
    }
  })
})

describe('LandingFooter', () => {
  it('links to every section and to sign in', () => {
    render(<LandingFooter />)
    const nav = screen.getByRole('navigation', { name: 'Footer' })
    for (const link of NAV_LINKS) {
      expect(within(nav).getByRole('link', { name: link.label })).toHaveAttribute('href', link.href)
    }
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })

  it('has a copyright line without a year that would go stale', () => {
    render(<LandingFooter />)
    expect(screen.getByText(/CLIQ CRM. All rights reserved./)).toBeInTheDocument()
  })
})

describe('LandingPage', () => {
  it('renders a header, one main area and a footer', () => {
    render(<LandingPage />)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })

  it('has one section for every nav link, with the matching id', () => {
    const { container } = render(<LandingPage />)
    for (const link of NAV_LINKS) {
      expect(container.querySelector(link.href)).not.toBeNull()
    }
  })

  it('shows every workspace, capability, CRM and security point', () => {
    render(<LandingPage />)
    for (const item of [...AREAS, ...CAPABILITIES, ...SECURITY_POINTS]) {
      expect(screen.getAllByText(item.title).length).toBeGreaterThan(0)
    }
    for (const crm of CRMS) {
      const stages = screen.getByRole('list', { name: `${crm.title} default stages` })
      expect(within(stages).getAllByRole('listitem')).toHaveLength(crm.stages.length)
    }
  })

  it('uses a single h1', () => {
    render(<LandingPage />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('offers sign in more than once, always to /login', () => {
    render(<LandingPage />)
    const links = screen.getAllByRole('link', { name: /Sign in/ })
    expect(links.length).toBeGreaterThan(2)
    for (const link of links) expect(link).toHaveAttribute('href', '/login')
  })
})

describe('landing call-to-action band', () => {
  it('uses the brand surface colour, so it is dark (not bright blue) in dark mode', () => {
    render(<LandingPage />)
    const band = screen
      .getByRole('heading', { name: 'Ready to open your workspace?' })
      .closest('.rounded-2xl')
    expect(band).toHaveClass('bg-brand-surface', 'text-brand-surface-foreground')
    expect(band).not.toHaveClass('bg-sidebar')
    expect(band).not.toHaveClass('bg-primary')
  })
})

describe('landing content', () => {
  it('has no duplicate nav hrefs and every item has copy', () => {
    expect(new Set(NAV_LINKS.map((l) => l.href)).size).toBe(NAV_LINKS.length)
    for (const f of [...AREAS, ...CAPABILITIES, ...SECURITY_POINTS]) {
      expect(f.title).toBeTruthy()
      expect(f.description.length).toBeGreaterThan(20)
    }
  })
})
