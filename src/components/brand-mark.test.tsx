import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BrandMark } from '@/components/brand-mark'

describe('BrandMark', () => {
  it('shows the logo image, with a text alternative for screen readers', () => {
    render(<BrandMark />)
    const logo = screen.getByRole('img', { name: 'CLIQ CRM' })
    expect(logo.getAttribute('src')).toContain('logo')
  })

  it('shows only the logo: no text wordmark and no drawn mark', () => {
    const { container } = render(<BrandMark />)
    expect(screen.queryByText('CLIQ CRM')).not.toBeInTheDocument()
    expect(container.querySelector('svg')).toBeNull()
    expect(container.querySelectorAll('img')).toHaveLength(1)
  })

  it('loads the file directly, not through the image optimizer', () => {
    render(<BrandMark />)
    expect(screen.getByRole('img').getAttribute('src')).not.toContain('/_next/image')
  })

  it.each([
    ['sm', 20],
    ['md', 36],
    ['lg', 56],
  ] as const)('draws the %s size %i pixels tall, keeping the logo’s proportions', (size, height) => {
    render(<BrandMark size={size} />)
    const logo = screen.getByRole('img')
    expect(logo).toHaveAttribute('height', String(height))
    expect(Number(logo.getAttribute('width'))).toBe(Math.round(height * (120 / 85)))
  })

  it('defaults to the medium size', () => {
    render(<BrandMark />)
    expect(screen.getByRole('img')).toHaveAttribute('height', '36')
  })

  it('sits on a light tile so the dark parts of the logo stay visible, and does not stretch', () => {
    const { container } = render(<BrandMark />)
    expect(container.firstElementChild).toHaveClass('bg-logo-surface', 'w-fit')
  })

  it('accepts an extra class', () => {
    const { container } = render(<BrandMark className="lg:hidden" />)
    expect(container.firstElementChild).toHaveClass('lg:hidden')
  })
})
