import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { findNavMatch } from '@/features/super-admin/navigation/nav-config'
import { ComingSoon } from '@/features/super-admin/pages/coming-soon'

const page = (href: string) => {
  const match = findNavMatch(href)
  if (!match) throw new Error(`No page for ${href}`)
  return match
}

describe('ComingSoon', () => {
  it('names the CRM above a page whose data belongs to it', () => {
    render(<ComingSoon {...page('/super-admin/invoices')} crm="realtor" />)
    expect(screen.getByText('Realtor CRM · Commercial Management')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Invoices' })).toBeInTheDocument()
  })

  it('says a common page is shared by both CRMs, whichever one it is opened in', () => {
    for (const crm of ['mortgage', 'realtor'] as const) {
      const { unmount } = render(<ComingSoon {...page('/super-admin/payment-gateway')} crm={crm} />)
      expect(screen.getByText('Both CRMs · Commercial Management')).toBeInTheDocument()
      unmount()
    }
  })

  it('shows only the section name when no CRM is given', () => {
    render(<ComingSoon {...page('/super-admin/invoices')} />)
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
  })

  it('uses a given title in place of the item name', () => {
    render(<ComingSoon {...page('/super-admin/dashboard')} title="Platform & Ecosystem Control" />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Platform & Ecosystem Control' }),
    ).toBeInTheDocument()
  })

  it('shows what the page will be, its source and that it is planned', () => {
    const match = page('/super-admin/invoices')
    render(<ComingSoon {...match} crm="mortgage" />)
    expect(screen.getByText(match.item.description)).toBeInTheDocument()
    expect(screen.getByText(`Source: features PDF, ${match.item.source}`)).toBeInTheDocument()
    expect(screen.getByText('Planned')).toBeInTheDocument()
  })
})
