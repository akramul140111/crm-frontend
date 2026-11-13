import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DataTable, type Column } from '@/components/admin/data-table'

interface Row {
  id: string
  name: string
  size: number
}

const ROWS: Row[] = [
  { id: 'a', name: 'Alpha', size: 3 },
  { id: 'b', name: 'Bravo', size: 1 },
]

const COLUMNS: Column<Row>[] = [
  { id: 'name', header: 'Name', sortable: true, cell: (row) => row.name },
  { id: 'size', header: 'Size', hideBelow: 'md', cell: (row) => row.size },
  { id: 'actions', header: 'Action', srOnlyHeader: true, cell: () => <button>Open</button> },
]

function renderTable(over: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  return render(
    <DataTable
      rows={ROWS}
      columns={COLUMNS}
      getRowId={(row) => row.id}
      caption="Things"
      empty={<p>Nothing here</p>}
      {...over}
    />,
  )
}

describe('DataTable', () => {
  it('shows a header and a row per item, with a caption for screen readers', () => {
    renderTable()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText('Things')).toHaveClass('sr-only')
    expect(screen.getAllByRole('row')).toHaveLength(1 + ROWS.length)
    expect(screen.getByRole('cell', { name: 'Alpha' })).toBeInTheDocument()
  })

  it('shows the empty state instead of a table when there are no rows', () => {
    renderTable({ rows: [] })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })

  it('hides a column below its breakpoint, in the header and in every row', () => {
    renderTable()
    const header = screen.getByRole('columnheader', { name: 'Size' })
    expect(header).toHaveClass('hidden', 'md:table-cell')
    for (const cell of screen.getAllByRole('cell', { name: /^[13]$/ })) {
      expect(cell).toHaveClass('hidden', 'md:table-cell')
    }
  })

  it('shows the row actions header, centred', () => {
    renderTable()
    expect(within(screen.getByRole('columnheader', { name: 'Action' })).getByText('Action')).toHaveClass(
      'text-center',
    )
  })

  it('makes a sortable header a button that asks to sort, and gives other headers no button', async () => {
    const user = userEvent.setup()
    const onSort = vi.fn()
    renderTable({ onSort })
    await user.click(screen.getByRole('button', { name: 'Name' }))
    expect(onSort).toHaveBeenCalledWith('name')
    expect(screen.queryByRole('button', { name: 'Size' })).not.toBeInTheDocument()
  })

  it('does not make a header a button when no sort handler is given', () => {
    renderTable()
    expect(screen.queryByRole('button', { name: 'Name' })).not.toBeInTheDocument()
  })

  it('says which way a column is sorted', () => {
    const { rerender } = renderTable({ sort: { columnId: 'name', direction: 'asc' }, onSort: vi.fn() })
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
    rerender(
      <DataTable
        rows={ROWS}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        caption="Things"
        empty={null}
        sort={{ columnId: 'name', direction: 'desc' }}
        onSort={vi.fn()}
      />,
    )
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending')
  })

  it('has no aria-sort on a column that is not the sorted one', () => {
    renderTable({ sort: { columnId: 'size', direction: 'asc' }, onSort: vi.fn() })
    expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort')
  })

  it('calls onRowClick with the row that was clicked', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    renderTable({ onRowClick })
    await user.click(screen.getByRole('cell', { name: 'Bravo' }))
    expect(onRowClick).toHaveBeenCalledWith(ROWS[1])
  })

  it('shows a header control instead of the header text, and still names the column', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(
      <DataTable
        rows={ROWS}
        columns={[
          {
            id: 'select',
            header: 'Select',
            headerCell: <input type="checkbox" aria-label="Select all things" onChange={onToggle} />,
            cell: () => <input type="checkbox" aria-label="Select thing" />,
          },
          ...COLUMNS,
        ]}
        getRowId={(row) => row.id}
        caption="Things"
        empty={<p>Nothing here</p>}
      />,
    )
    await user.click(screen.getByRole('checkbox', { name: 'Select all things' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('checkbox', { name: 'Select thing' })).toHaveLength(2)
    // The text of a column that has its own control is not repeated beside it.
    expect(within(screen.getAllByRole('columnheader')[0]).queryByText('Select')).not.toBeInTheDocument()
  })
})
