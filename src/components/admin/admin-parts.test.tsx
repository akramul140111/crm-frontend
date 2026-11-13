import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GaugeIcon } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid, sparkPath, trendText, trendTone } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'

describe('StatusBadge', () => {
  it('shows its text with a dot that is hidden from screen readers', () => {
    const { container } = render(<StatusBadge tone="success">Active</StatusBadge>)
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).toHaveClass('bg-success')
  })

  it.each([
    ['success', 'bg-success'],
    ['warning', 'bg-warning'],
    ['danger', 'bg-destructive'],
    ['info', 'bg-info'],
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

  it('shows a rise as a green pill beside the number', () => {
    render(<StatCard label="Customers" value="2,420" trend={{ value: 100 }} />)
    expect(screen.getByText('+100%').closest('[data-slot="stat-trend"]')).toHaveClass('text-success')
    expect(screen.getByText('2,420')).toBeInTheDocument()
  })

  it('shows a fall as a red pill', () => {
    render(<StatCard label="Customers" value="2,420" trend={{ value: -40 }} />)
    expect(screen.getByText('-40%').closest('[data-slot="stat-trend"]')).toHaveClass('text-destructive')
  })

  it('writes a trend with its comparison as a line of text', () => {
    render(<StatCard label="Customers" value="2,420" trend={{ value: 40, label: 'vs last month' }} />)
    const line = screen.getByText('vs last month').closest('[data-slot="stat-trend"]')
    expect(line).toHaveTextContent('+40%vs last month')
    expect(line?.querySelector('.text-success')).not.toBeNull()
  })

  it('shows a fall as good when lower is better, and a rise as bad', () => {
    const { rerender } = render(
      <StatCard label="Overdue" value="3" trend={{ value: -20, lowerIsBetter: true }} />,
    )
    expect(screen.getByText('-20%').closest('[data-slot="stat-trend"]')).toHaveClass('text-success')
    rerender(<StatCard label="Overdue" value="3" trend={{ value: 20, lowerIsBetter: true }} />)
    expect(screen.getByText('+20%').closest('[data-slot="stat-trend"]')).toHaveClass('text-destructive')
  })

  it('shows no arrow and a quiet pill when nothing changed', () => {
    const { container } = render(<StatCard label="Customers" value="1" trend={{ value: 0 }} />)
    expect(screen.getByText('0%').closest('[data-slot="stat-trend"]')).toHaveClass('text-muted-foreground')
    expect(container.querySelector('[data-slot="stat-trend"] svg')).toBeNull()
  })

  it('draws a small chart in the colour of the trend, hidden from screen readers', () => {
    const { container } = render(
      <StatCard label="Customers" value="1" trend={{ value: -5 }} spark={[3, 5, 4, 8, 6]} />,
    )
    const spark = container.querySelector('[data-slot="stat-spark"]')
    expect(spark).toHaveAttribute('aria-hidden', 'true')
    expect(spark).toHaveClass('text-destructive')
    expect(spark?.querySelectorAll('path')).toHaveLength(2)
  })

  it('draws no chart for fewer than two values', () => {
    const { container } = render(<StatCard label="Customers" value="1" spark={[4]} />)
    expect(container.querySelector('[data-slot="stat-spark"]')).toBeNull()
  })

  it('shows a badge at the far end of the top line, and a menu in its place when there are actions', () => {
    const { rerender } = render(<StatCard label="Team Members" value="42" badge={<span>Active</span>} />)
    expect(screen.getByText('Active')).toBeInTheDocument()
    rerender(
      <StatCard label="Team Members" value="42" actions={[{ label: 'Export', onSelect: () => undefined }]} />,
    )
    expect(screen.queryByText('Active')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Options for Team Members' })).toBeInTheDocument()
  })

  it('keeps the label, the figure and the trend together, so they read as one block', () => {
    render(
      <StatCard
        label="Team Members"
        value="42"
        icon={GaugeIcon}
        trend={{ value: 12.5, label: 'vs last 30 days' }}
      />,
    )
    const block = screen.getByText('Team Members').parentElement as HTMLElement
    expect(block).toHaveTextContent('42')
    expect(block).toHaveTextContent('+12.5%vs last 30 days')
  })

  it('has a small corner radius, not a pill', () => {
    const { container } = render(<StatCard label="Total" value="1" />)
    const card = container.querySelector('[data-slot="stat-card"]')
    expect(card).toHaveClass('rounded-md')
    expect(card).not.toHaveClass('rounded-2xl')
  })

  it('links to its report', () => {
    render(
      <StatCard label="Customers" value="1" action={{ label: 'View report', href: '/reports/customers' }} />,
    )
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/reports/customers')
  })

  it('opens a menu in the corner and runs the choice', async () => {
    const onSelect = vi.fn()
    render(<StatCard label="Customers" value="1" actions={[{ label: 'Export', onSelect }]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Options for Customers' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Export' }))
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('has no menu button without actions', () => {
    render(<StatCard label="Customers" value="1" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('uses no raw colours, even with an icon, a trend and a chart', () => {
    const { container } = render(
      <StatCard label="C" value="1" icon={GaugeIcon} trend={{ value: 5 }} spark={[1, 2, 3]} />,
    )
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|oklch\(/i)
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

describe('trendText', () => {
  it('writes the change with a sign and one decimal at most', () => {
    expect(trendText(100)).toBe('+100%')
    expect(trendText(-40)).toBe('-40%')
    expect(trendText(0)).toBe('0%')
    expect(trendText(12.34)).toBe('+12.3%')
  })
})

describe('trendTone', () => {
  it('is good for a rise, bad for a fall, and flat for no change', () => {
    expect(trendTone({ value: 5 })).toBe('good')
    expect(trendTone({ value: -5 })).toBe('bad')
    expect(trendTone({ value: 0 })).toBe('flat')
  })
  it('is the other way round when lower is better', () => {
    expect(trendTone({ value: 5, lowerIsBetter: true })).toBe('bad')
    expect(trendTone({ value: -5, lowerIsBetter: true })).toBe('good')
    expect(trendTone({ value: 0, lowerIsBetter: true })).toBe('flat')
  })
})

describe('sparkPath', () => {
  it('gives no line for fewer than two values', () => {
    expect(sparkPath([], 100, 40)).toBe('')
    expect(sparkPath([5], 100, 40)).toBe('')
  })
  it('starts at the left edge and ends at the right edge, the lowest value at the bottom and the highest at the top', () => {
    const d = sparkPath([0, 10], 100, 40, 2)
    expect(d.startsWith('M 0.0 38.0')).toBe(true)
    expect(d.endsWith('100.0 2.0')).toBe(true)
  })
  it('runs a flat series through the middle', () => {
    const d = sparkPath([5, 5, 5], 100, 40)
    expect(d).toContain(' 20.0')
    expect(d).not.toMatch(/NaN/)
  })
  it('makes one curve for each step', () => {
    expect(sparkPath([1, 2, 3, 4], 90, 30).match(/C/g)).toHaveLength(3)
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

  it('has a medium corner radius', () => {
    const { container } = render(<PageHeader title="T" description="D" crumbs={crumbs} />)
    const header = container.querySelector('[data-slot="page-header"]')
    expect(header).toHaveClass('rounded-md')
    expect(header).not.toHaveClass('rounded-2xl')
  })

  it('shows what is passed as children inside the header, under the title', () => {
    const { container } = render(
      <PageHeader title="T" description="D" crumbs={crumbs}>
        <p>Seats: 7 of 16</p>
      </PageHeader>,
    )
    expect(container.querySelector('[data-slot="page-header"]')).toContainElement(
      screen.getByText('Seats: 7 of 16'),
    )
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
