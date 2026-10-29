import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GaugeIcon } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'

describe('StatusBadge', () => {
  it('shows its text with a dot that is hidden from screen readers', () => {
    const { container } = render(<StatusBadge tone="success">Active</StatusBadge>)
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).toHaveClass('bg-chart-5')
  })

  it.each([
    ['success', 'bg-chart-5'],
    ['warning', 'bg-sidebar-primary'],
    ['danger', 'bg-destructive'],
    ['info', 'bg-primary'],
    ['neutral', 'bg-muted-foreground'],
  ] as const)('uses a theme colour for the %s tone', (tone, dot) => {
    const { container } = render(<StatusBadge tone={tone}>x</StatusBadge>)
    expect(container.querySelector('[aria-hidden="true"]')).toHaveClass(dot)
  })

  it('uses no raw colours', () => {
    const { container } = render(<StatusBadge tone="danger">x</StatusBadge>)
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|oklch\(/i)
  })
})

describe('StatCard', () => {
  it('shows the label, the value and the hint', () => {
    render(<StatCard label="Total" value={42} hint="of everything" />)
    expect(screen.getByText('Total')).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByText('of everything')).toBeInTheDocument()
  })

  it('works without a hint or an icon', () => {
    const { container } = render(<StatCard label="Total" value="0" />)
    expect(screen.getByText('0')).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeNull()
  })

  it('shows its icon, hidden from screen readers', () => {
    const { container } = render(<StatCard label="Rate" value="1" icon={GaugeIcon} />)
    expect(container.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it('can be placed in a grid', () => {
    const { container } = render(
      <StatGrid>
        <StatCard label="A" value="1" />
      </StatGrid>,
    )
    expect(container.querySelector('[data-slot="stat-grid"]')).toHaveClass('grid')
  })
})

describe('PageHeader', () => {
  const crumbs = [{ label: 'Home', href: '/home' }, { label: 'Section' }, { label: 'Page' }]

  it('has one level-one heading, the description and breadcrumbs', () => {
    render(<PageHeader title="Rate Limits" description="About limits" crumbs={crumbs} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Rate Limits' })).toBeInTheDocument()
    expect(screen.getByText('About limits')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/home')
  })

  it('marks the last crumb as the current page, with no address to go to', () => {
    render(<PageHeader title="T" description="D" crumbs={crumbs} />)
    const page = screen.getByText('Page')
    expect(page).toHaveAttribute('aria-current', 'page')
    expect(page).toHaveAttribute('aria-disabled', 'true')
    expect(page).not.toHaveAttribute('href')
  })

  it('does not give a crumb without an address a link to follow', () => {
    render(<PageHeader title="T" description="D" crumbs={crumbs} />)
    expect(screen.getByText('Section')).not.toHaveAttribute('href')
    expect(screen.getAllByRole('link').filter((link) => link.hasAttribute('href'))).toHaveLength(1)
  })

  it('shows a badge and actions when given', () => {
    render(
      <PageHeader
        title="T"
        description="D"
        crumbs={crumbs}
        badge={<span>Badge</span>}
        actions={<button>Go</button>}
      />,
    )
    expect(screen.getByText('Badge')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument()
  })
})

describe('DetailList', () => {
  it('shows label and value pairs as a definition list', () => {
    render(<DetailList items={[{ label: 'Email', value: 'a@b.test' }]} />)
    expect(screen.getByText('Email').tagName).toBe('DT')
    expect(screen.getByText('a@b.test').tagName).toBe('DD')
  })

  it('says "None" for a missing value', () => {
    render(<DetailList items={[{ label: 'Phone', value: null }]} />)
    expect(screen.getByText('None')).toBeInTheDocument()
  })
})

describe('EmptyResults', () => {
  it('shows a title and a description', () => {
    render(<EmptyResults title="No policies" description="Try again." />)
    expect(screen.getByText('No policies')).toBeInTheDocument()
    expect(screen.getByText('Try again.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('offers a reset button when there are filters to clear', async () => {
    const user = userEvent.setup()
    const onReset = vi.fn()
    render(<EmptyResults title="x" description="y" onReset={onReset} />)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('shows another action when given', () => {
    render(<EmptyResults title="x" description="y" action={<button>Create one</button>} />)
    expect(screen.getByRole('button', { name: 'Create one' })).toBeInTheDocument()
  })
})

describe('ConfirmDialog', () => {
  const setup = (over: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) => {
    const onConfirm = vi.fn()
    const onOpenChange = vi.fn()
    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Disable this?"
        description="It will stop."
        confirmLabel="Disable"
        onConfirm={onConfirm}
        {...over}
      />,
    )
    return { onConfirm, onOpenChange }
  }

  it('asks with a title and a description, and does nothing until confirmed', () => {
    const { onConfirm } = setup()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByText('Disable this?')).toBeInTheDocument()
    expect(screen.getByText('It will stop.')).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('confirms and closes', async () => {
    const user = userEvent.setup()
    const { onConfirm, onOpenChange } = setup()
    await user.click(screen.getByRole('button', { name: 'Disable' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('cancels without confirming', async () => {
    const user = userEvent.setup()
    const { onConfirm } = setup()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('is not shown when closed', () => {
    setup({ open: false })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})

describe('RowActionsMenu', () => {
  it('opens a menu named after the row and runs the chosen action', async () => {
    const user = userEvent.setup()
    const onEdit = vi.fn()
    render(
      <RowActionsMenu
        label="Alpha"
        actions={[
          { label: 'Edit', onSelect: onEdit },
          { label: 'Remove', onSelect: vi.fn(), destructive: true, separated: true },
        ]}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Actions for Alpha' }))
    expect(await screen.findByRole('menuitem', { name: 'Remove' })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it('does not run a disabled action', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<RowActionsMenu label="Alpha" actions={[{ label: 'Edit', onSelect, disabled: true }]} />)
    await user.click(screen.getByRole('button', { name: 'Actions for Alpha' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('does not trigger the row click behind it', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    render(
      <div onClick={onRowClick}>
        <RowActionsMenu label="Alpha" actions={[{ label: 'Edit', onSelect: vi.fn() }]} />
      </div>,
    )
    await user.click(screen.getByRole('button', { name: 'Actions for Alpha' }))
    expect(onRowClick).not.toHaveBeenCalled()
  })
})
