import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'

const barProps = {
  search: '',
  onSearchChange: vi.fn(),
  searchLabel: 'Search things',
  searchPlaceholder: 'Search by name',
  canReset: false,
  onReset: vi.fn(),
}

describe('FilterBar', () => {
  it('has a labelled search box inside a search region', () => {
    render(<FilterBar {...barProps} />)
    expect(screen.getByRole('search')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search things' })).toHaveAttribute(
      'placeholder',
      'Search by name',
    )
  })

  it('reports what is typed', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    render(<FilterBar {...barProps} onSearchChange={onSearchChange} />)
    await user.type(screen.getByRole('searchbox'), 'ab')
    expect(onSearchChange).toHaveBeenNthCalledWith(1, 'a')
    expect(onSearchChange).toHaveBeenNthCalledWith(2, 'b')
  })

  it('shows the typed text it is given', () => {
    render(<FilterBar {...barProps} search="hello" />)
    expect(screen.getByRole('searchbox')).toHaveValue('hello')
  })

  it('shows the reset button only when something is filtered, and resets', async () => {
    const user = userEvent.setup()
    const onReset = vi.fn()
    const { rerender } = render(<FilterBar {...barProps} onReset={onReset} />)
    expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument()
    rerender(<FilterBar {...barProps} onReset={onReset} canReset />)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('shows the filters it is given', () => {
    render(
      <FilterBar {...barProps}>
        <span>extra filter</span>
      </FilterBar>,
    )
    expect(screen.getByText('extra filter')).toBeInTheDocument()
  })
})

describe('FilterSelect', () => {
  const options = [
    { value: 'a', label: 'Option A' },
    { value: 'b', label: 'Option B' },
  ]

  it('is named by its label and shows the chosen option’s text, not its value', () => {
    render(
      <FilterSelect label="Kind" value="b" onValueChange={vi.fn()} options={options} allLabel="All kinds" />,
    )
    const trigger = screen.getByRole('combobox', { name: 'Kind' })
    expect(trigger).toHaveTextContent('Option B')
  })

  it('shows the "all" text when no filter is set', () => {
    render(
      <FilterSelect
        label="Kind"
        value="ALL"
        onValueChange={vi.fn()}
        options={options}
        allLabel="All kinds"
      />,
    )
    expect(screen.getByRole('combobox', { name: 'Kind' })).toHaveTextContent('All kinds')
  })

  it('offers the "all" option and every other, and reports a choice', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <FilterSelect
        label="Kind"
        value="ALL"
        onValueChange={onValueChange}
        options={options}
        allLabel="All kinds"
      />,
    )
    await user.click(screen.getByRole('combobox', { name: 'Kind' }))
    expect(await screen.findByRole('option', { name: 'All kinds' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Option A' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Option B' }))
    expect(onValueChange).toHaveBeenCalledWith('b')
  })

  it('has no "all" option when no all label is given', async () => {
    const user = userEvent.setup()
    render(<FilterSelect label="Kind" value="a" onValueChange={vi.fn()} options={options} />)
    await user.click(screen.getByRole('combobox', { name: 'Kind' }))
    expect(await screen.findByRole('option', { name: 'Option A' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /All/ })).not.toBeInTheDocument()
  })
})
