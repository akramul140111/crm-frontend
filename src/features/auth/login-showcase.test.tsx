import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoginShowcase } from '@/features/auth/login-showcase'
import { showcaseData } from '@/features/auth/login-showcase-data'

describe('LoginShowcase', () => {
  const data = showcaseData()

  it('is decoration, so it is hidden from screen readers', () => {
    const { container } = render(<LoginShowcase />)
    expect(container.querySelector('[data-slot="login-showcase"]')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('shows CRM content, and nothing about tasks', () => {
    const { container } = render(<LoginShowcase />)
    expect(container.textContent).not.toMatch(/task/i)
    for (const label of [
      'Pipeline volume',
      'Active listings',
      'Leads',
      'Loans closing soon',
      'Loan status',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
  })

  it('shows the mortgage pipeline: volume and the number of open loans', () => {
    render(<LoginShowcase />)
    const card = screen.getByText('Pipeline volume').parentElement as HTMLElement
    expect(card).toHaveTextContent(data.pipelineVolume)
    expect(card).toHaveTextContent(`${data.openLoans} open loans`)
  })

  it('shows the realtor side: active listings out of all listings, with a bar of that share', () => {
    const { container } = render(<LoginShowcase />)
    const card = screen.getByText('Active listings').parentElement as HTMLElement
    expect(card).toHaveTextContent(String(data.activeListings))
    expect(card).toHaveTextContent(`of ${data.totalListings} listings`)
    expect(card.querySelector('[style]')).toHaveStyle({ width: `${data.activeListingShare}%` })
    expect(container.querySelector('[style*="width"]')).not.toBeNull()
  })

  it('shows the lead count with one bar per temperature, labelled for hover', () => {
    const { container } = render(<LoginShowcase />)
    expect(screen.getByText('Leads').parentElement).toHaveTextContent(String(data.totalLeads))
    for (const bar of data.leadBars) {
      expect(container.querySelector(`[title="${bar.label}: ${bar.count}"]`)).not.toBeNull()
    }
  })

  it('lists the loans closing soon with the loan number, borrower and date', () => {
    render(<LoginShowcase />)
    expect(data.closingSoon.length).toBeGreaterThan(0)
    for (const loan of data.closingSoon) {
      expect(screen.getByText(`${loan.loanNumber} · ${loan.borrower}`)).toBeInTheDocument()
      expect(screen.getAllByText(loan.closing).length).toBeGreaterThan(0)
    }
  })

  it('ticks loans that are approved or clear to close, and shows a dashed circle for the rest', () => {
    const { container } = render(<LoginShowcase />)
    const rows = Array.from(container.querySelectorAll('li[title]'))
    expect(rows).toHaveLength(data.closingSoon.length)
    data.closingSoon.forEach((loan, index) => {
      const icon = rows[index].querySelector('svg')
      if (['CONDITIONALLY_APPROVED', 'CLEAR_TO_CLOSE'].includes(loan.status)) {
        expect(icon).toHaveClass('lucide-circle-check', 'text-primary')
      } else {
        expect(icon).toHaveClass('lucide-circle-dashed')
      }
    })
  })

  it('keeps each loan’s status in its tooltip, not as text the floating card could cover', () => {
    const { container } = render(<LoginShowcase />)
    const rows = Array.from(container.querySelectorAll('li[title]'))
    data.closingSoon.forEach((loan, index) => {
      expect(rows[index]).toHaveAttribute('title', loan.statusLabel)
    })
  })

  it('leaves room on the right of every loan row for the floating status card', () => {
    const { container } = render(<LoginShowcase />)
    for (const row of container.querySelectorAll('li[title]')) expect(row).toHaveClass('pr-44')
  })

  it('draws the loan status ring with its total and a legend that matches', () => {
    const { container } = render(<LoginShowcase />)
    const ring = container.querySelector('[data-slot="loan-ring"]') as Element
    // One track circle plus one circle per segment.
    expect(ring.querySelectorAll('circle')).toHaveLength(1 + data.loanStatus.segments.length)
    expect(ring.querySelector('text')?.textContent).toBe(String(data.loanStatus.total))
    expect(ring.textContent).toContain('loans')
    for (const segment of data.loanStatus.segments) {
      expect(screen.getByText(segment.label)).toBeInTheDocument()
    }
  })

  it('sizes each ring segment by its share, starting where the previous one ends', () => {
    const { container } = render(<LoginShowcase />)
    const circumference = 2 * Math.PI * 36
    const segments = Array.from(container.querySelectorAll('[data-slot="loan-ring"] circle')).slice(1)
    segments.forEach((circle, index) => {
      const { share, start } = data.loanStatus.segments[index]
      const [dash] = (circle.getAttribute('stroke-dasharray') ?? '').split(' ').map(Number)
      expect(dash).toBeCloseTo(share * circumference, 5)
      expect(Number(circle.getAttribute('stroke-dashoffset'))).toBeCloseTo(-start * circumference, 5)
    })
  })

  it('uses theme colours only', () => {
    const { container } = render(<LoginShowcase />)
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|oklch\(/i)
  })

  it('accepts a class for positioning', () => {
    const { container } = render(<LoginShowcase className="relative" />)
    expect(container.firstElementChild).toHaveClass('relative')
  })
})
