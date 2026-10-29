import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'

describe('ComingSoonSkeleton', () => {
  it('announces that the page is loading, and has no text of its own', () => {
    render(<ComingSoonSkeleton />)
    expect(screen.getByRole('status', { name: 'Loading page' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('')
  })

  it('draws placeholder blocks for the heading, the line under it and the card', () => {
    const { container } = render(<ComingSoonSkeleton />)
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThanOrEqual(4)
  })
})
