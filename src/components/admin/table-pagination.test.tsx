import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TablePagination, pageWindow } from '@/components/admin/table-pagination'

describe('pageWindow', () => {
  it('lists every page when there are few', () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3])
    expect(pageWindow(2, 1)).toEqual([1])
  })

  it('shows the first, the last and the pages around the current one, with gaps', () => {
    expect(pageWindow(1, 10)).toEqual([1, 2, 'gap', 10])
    expect(pageWindow(5, 10)).toEqual([1, 'gap', 4, 5, 6, 'gap', 10])
    expect(pageWindow(10, 10)).toEqual([1, 'gap', 9, 10])
  })

  it('has no gap when the pages are next to each other', () => {
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5])
  })
})

const props = { page: 2, pageCount: 4, total: 31, from: 9, to: 16, noun: 'users', onPageChange: vi.fn() }

describe('TablePagination', () => {
  it('says what is shown', () => {
    render(<TablePagination {...props} />)
    expect(screen.getByText('Showing 9 to 16 of 31 users')).toBeInTheDocument()
  })

  it('shows nothing when there are no rows', () => {
    const { container } = render(<TablePagination {...props} total={0} from={0} to={0} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the count but no buttons when everything fits on one page', () => {
    render(<TablePagination {...props} page={1} pageCount={1} total={3} from={1} to={3} />)
    expect(screen.getByText('Showing 1 to 3 of 3 users')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument()
  })

  it('goes to the previous, next and a chosen page', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(<TablePagination {...props} onPageChange={onPageChange} />)
    await user.click(screen.getByRole('button', { name: 'Previous page' }))
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await user.click(screen.getByRole('button', { name: 'Page 4' }))
    expect(onPageChange.mock.calls.map((call) => call[0])).toEqual([1, 3, 4])
  })

  it('marks the current page', () => {
    render(<TablePagination {...props} />)
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Page 3' })).not.toHaveAttribute('aria-current')
  })

  it('turns off previous on the first page and next on the last', () => {
    const { rerender } = render(<TablePagination {...props} page={1} />)
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
    rerender(<TablePagination {...props} page={4} />)
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled()
  })
})
