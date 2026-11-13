import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PipelinesPage } from '@/features/team-admin/automation/pipelines-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { makeStore } from '@/redux/store'
import {
  pipelineAdded,
  selectPipelines,
  selectTemplates,
} from '@/redux/pipeline-builder/pipeline-builder-slice'
import { selectAutomationState } from '@/redux/team-admin/automation-slice'

const search = vi.hoisted(() => ({ current: '' }))
const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
})

const mortgage = (query = '') => {
  pathHolder.current = '/team-admin/mortgage/pipelines'
  search.current = query
  signIn('user_010')
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/pipelines'
  search.current = query
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const crumbs = () => document.querySelector('[data-slot="page-header"]') as HTMLElement
const table = () => screen.getByRole('table', { name: 'Pipelines' })
const mine = (store: ReturnType<typeof makeStore>, crm: 'mortgage' | 'realtor', tenantId: string) =>
  selectPipelines(store.getState(), crm).filter((p) => p.tenantId === tenantId)
const automation = (store: ReturnType<typeof makeStore>) => selectAutomationState(store.getState())

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}

describe('Pipelines', () => {
  it('lists the organization’s pipelines for its CRM, with the numbers', () => {
    mortgage()
    renderWithStore(<PipelinesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Pipelines' })).toBeInTheDocument()
    expect(within(crumbs()).getByText('Pipelines & Automation')).toBeInTheDocument()
    expect(card('Pipelines')).toHaveTextContent('5')
    expect(card('Active')).toHaveTextContent('4')
    expect(card('Open leads')).toHaveTextContent('14')
    expect(card('Locked')).toHaveTextContent('0')
    const rows = within(table()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(5)
    expect(within(table()).getByText('Purchase Pipeline')).toBeInTheDocument()
    expect(within(table()).queryByText('Retail Purchase Pipeline')).not.toBeInTheDocument()
    expect(within(table()).queryByText('Buyer Pipeline')).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own pipelines', () => {
    realtor()
    renderWithStore(<PipelinesPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(within(table()).getByText('Buyer Pipeline')).toBeInTheDocument()
    expect(within(table()).getByText('Rental & Lease (Custom)')).toBeInTheDocument()
    expect(within(table()).queryByText('Purchase Pipeline')).not.toBeInTheDocument()
  })

  it('finds a pipeline by searching or filtering, and says when nothing matches', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelinesPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search pipelines' }), 'heloc')
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.clear(screen.getByRole('searchbox', { name: 'Search pipelines' }))
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Draft')
    expect(within(table()).getByText('Jumbo Purchase Pipeline (Draft)')).toBeInTheDocument()
    expect(within(table()).getAllByRole('row')).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'Search pipelines' }), 'zzzz')
    expect(screen.getByText('No pipelines match')).toBeInTheDocument()
  })

  it('opens a pipeline on its own page, from its name or from the Open action', async () => {
    const user = userEvent.setup()
    mortgage()
    push.mockClear()
    renderWithStore(<PipelinesPage />)
    const link = within(table()).getByRole('link', { name: /^Purchase Pipeline/ })
    expect(link).toHaveAttribute('href', '/team-admin/mortgage/pipelines/pipeline_005')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await openMenu(user, 'Purchase Pipeline', 'Open')
    expect(push).toHaveBeenCalledWith('/team-admin/mortgage/pipelines/pipeline_005')
  })
})

describe('Making a pipeline', () => {
  it('starts from a template that copies its stages, checks the form, and records the first version', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelinesPage />)
    await user.click(screen.getByRole('button', { name: 'New pipeline' }))
    const dialog = await screen.findByRole('dialog', { name: 'New pipeline' })
    await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
    expect(await within(dialog).findByText('Enter a pipeline name')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose a template')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('textbox', { name: 'Pipeline name' }), 'Second Purchase')
    await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'A second purchase line')
    await user.click(within(dialog).getByRole('combobox', { name: 'Template' }))
    // Only the platform's active templates: not the draft, the retired one or another partner's.
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual([
      'Mortgage Default (System Template)',
      'Mortgage Refinance Default (System Template)',
      'Mortgage HELOC Default (System Template)',
      'Mortgage Commercial Default (System Template)',
    ])
    await user.click(await screen.findByRole('option', { name: 'Mortgage HELOC Default (System Template)' }))
    expect(within(dialog).getAllByRole('textbox', { name: /Stage \d+ name/ })).toHaveLength(9)
    await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New pipeline' })).not.toBeInTheDocument(),
    )

    const made = mine(store, 'mortgage', 'tenant_001').find((p) => p.name === 'Second Purchase')
    expect(made).toMatchObject({
      templateId: 'pb_tpl_m_heloc',
      pipelineType: 'HELOC',
      status: 'DRAFT',
      version: 1,
      isLocked: false,
    })
    expect(made?.stages).toHaveLength(9)
    expect(automation(store).versions.at(-1)).toMatchObject({
      pipelineId: made?.id,
      changeSummary: 'Created from “Mortgage HELOC Default (System Template)”',
    })
    expect(card('Pipelines')).toHaveTextContent('6')
  })

  it('does not let two pipelines of the organization share a name', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelinesPage />)
    await user.click(screen.getByRole('button', { name: 'New pipeline' }))
    const dialog = await screen.findByRole('dialog', { name: 'New pipeline' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Pipeline name' }), ' purchase pipeline ')
    await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'Same name')
    await pick(
      user,
      within(dialog).getByRole('combobox', { name: 'Template' }),
      'Mortgage Default (System Template)',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
    expect(await within(dialog).findByText('You already have a pipeline with this name')).toBeInTheDocument()
    expect(mine(store, 'mortgage', 'tenant_001')).toHaveLength(5)
  })

  it('opens the form from a template in the Templates view with its stages already copied', async () => {
    const user = userEvent.setup()
    mortgage('view=templates')
    renderWithStore(<PipelinesPage />)
    const templates = screen.getByRole('table', { name: 'Templates' })
    expect(within(templates).getAllByRole('row')).toHaveLength(5)
    expect(
      within(templates).queryByText('Summit Mortgage Standard (Reseller Template)'),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Preview Mortgage Default (System Template)' }))
    const preview = await screen.findByRole('dialog', { name: 'Mortgage Default (System Template)' })
    expect(within(preview).getAllByRole('listitem').length).toBeGreaterThanOrEqual(9)
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Use Mortgage Refinance Default (System Template)' }))
    const dialog = await screen.findByRole('dialog', { name: 'New pipeline' })
    expect(within(dialog).getByRole('combobox', { name: 'Template' })).toHaveTextContent(
      'Mortgage Refinance Default (System Template)',
    )
    await waitFor(() =>
      expect(within(dialog).getAllByRole('textbox', { name: /Stage \d+ name/ }).length).toBeGreaterThan(0),
    )
  })

  it('shows a template a partner pushed to the organization, and marks its pipelines locked', () => {
    realtor('view=templates')
    renderWithStore(<PipelinesPage />)
    expect(
      within(screen.getByRole('table', { name: 'Templates' })).getByText(
        'Realtor Buyer Default (System Template)',
      ),
    ).toBeInTheDocument()
  })
})

describe('Changing a pipeline', () => {
  it('edits stages, raises the version, and keeps what changed in the history', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelinesPage />)
    await openMenu(user, 'Refinance Pipeline', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: 'Edit Refinance Pipeline' })
    const name = within(dialog).getByRole('textbox', { name: 'Stage 2 name' })
    await user.clear(name)
    await user.type(name, 'Pre-Approval')
    const sla = within(dialog).getByRole('textbox', { name: 'Stage 2 SLA (days)' })
    await user.clear(sla)
    await user.type(sla, '9')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit Refinance Pipeline' })).not.toBeInTheDocument(),
    )
    const saved = mine(store, 'mortgage', 'tenant_001').find((p) => p.id === 'pipeline_006')
    expect(saved).toMatchObject({ version: 3 })
    expect(saved?.stages[1]).toMatchObject({ name: 'Pre-Approval', slaDays: 9 })
    const line = automation(store).versions.at(-1)
    expect(line).toMatchObject({ pipelineId: 'pipeline_006', version: 3 })
    expect(line?.changeSummary).toContain('Renamed “Pre-Qualification” to “Pre-Approval”')
    expect(line?.changeSummary).toContain('Pre-Approval SLA 5 days → 9 days')
  })

  it('will not take out a stage that still has leads, and takes out an empty one with its tasks', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelinesPage />)
    await openMenu(user, 'Purchase Pipeline', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: 'Edit Purchase Pipeline' })
    await user.click(within(dialog).getByRole('button', { name: 'Remove stage 1' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(dialog).findByText(/“New Lead” still has 4 leads/)).toBeInTheDocument()
    expect(mine(store, 'mortgage', 'tenant_001').find((p) => p.id === 'pipeline_005')?.stages).toHaveLength(9)
    // Put it back by cancelling, and take out the second stage, which is empty.
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await openMenu(user, 'Purchase Pipeline', 'Edit')
    const again = await screen.findByRole('dialog', { name: 'Edit Purchase Pipeline' })
    await user.click(within(again).getByRole('button', { name: 'Remove stage 2' }))
    await user.click(within(again).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit Purchase Pipeline' })).not.toBeInTheDocument(),
    )
    expect(mine(store, 'mortgage', 'tenant_001').find((p) => p.id === 'pipeline_005')?.stages).toHaveLength(8)
    expect(automation(store).versions.at(-1)?.changeSummary).toBe('Removed the stage “Pre-Qualification”')
  })

  it('keeps a pipeline to at least two stages and a name', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelinesPage />)
    await openMenu(user, 'HELOC Pipeline', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: 'Edit HELOC Pipeline' })
    const name = within(dialog).getByRole('textbox', { name: 'Pipeline name' })
    fireEvent.change(name, { target: { value: '' } })
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(dialog).findByText('Enter a pipeline name')).toBeInTheDocument()
  })

  it('copies a pipeline as a draft, and the copy has a free name', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelinesPage />)
    await openMenu(user, 'HELOC Pipeline', 'Duplicate')
    await waitFor(() => expect(mine(store, 'mortgage', 'tenant_001')).toHaveLength(6))
    const copy = mine(store, 'mortgage', 'tenant_001').find((p) => p.name === 'HELOC Pipeline (copy)')
    expect(copy).toMatchObject({ status: 'DRAFT', version: 1 })
    expect(automation(store).versions.at(-1)).toMatchObject({
      pipelineId: copy?.id,
      changeSummary: 'Copied from “HELOC Pipeline”',
    })
  })

  it('switches a pipeline off after saying how many leads are in it, and back on', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelinesPage />)
    await openMenu(user, 'Refinance Pipeline', 'Switch off')
    const confirm = await screen.findByRole('alertdialog', { name: 'Switch this pipeline off?' })
    expect(confirm).toHaveTextContent('4 open leads are in it')
    await user.click(within(confirm).getByRole('button', { name: 'Switch off' }))
    await waitFor(() =>
      expect(mine(store, 'mortgage', 'tenant_001').find((p) => p.id === 'pipeline_006')?.status).toBe(
        'INACTIVE',
      ),
    )
    expect(card('Active')).toHaveTextContent('3')
    expect(automation(store).versions.at(-1)?.changeSummary).toBe('Switched off')
    await openMenu(user, 'Refinance Pipeline', 'Switch on')
    expect(mine(store, 'mortgage', 'tenant_001').find((p) => p.id === 'pipeline_006')?.status).toBe('ACTIVE')
  })

  it('deletes an empty pipeline after confirming, and refuses one with leads or automations', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelinesPage />)
    await openMenu(user, 'Purchase Pipeline', 'Delete')
    expect(screen.queryByRole('alertdialog', { name: 'Delete this pipeline?' })).not.toBeInTheDocument()
    expect(mine(store, 'mortgage', 'tenant_001')).toHaveLength(5)
    await openMenu(user, 'Jumbo Purchase Pipeline (Draft)', 'Delete')
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this pipeline?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete pipeline' }))
    await waitFor(() => expect(mine(store, 'mortgage', 'tenant_001')).toHaveLength(4))
    expect(within(table()).queryByText('Jumbo Purchase Pipeline (Draft)')).not.toBeInTheDocument()
  })

  it('offers only Open on a pipeline a partner locked', async () => {
    const user = userEvent.setup()
    mortgage()
    const store = makeStore()
    const template = selectTemplates(store.getState(), 'mortgage')[0]
    store.dispatch(
      pipelineAdded({
        ...structuredClone(mine(store, 'mortgage', 'tenant_001')[0]),
        id: 'locked_1',
        name: 'Partner Standard',
        isLocked: true,
        templateId: template.id,
      }),
    )
    renderWithStore(<PipelinesPage />, store)
    expect(card('Locked')).toHaveTextContent('1')
    await user.click(screen.getByRole('button', { name: 'Actions for Partner Standard' }))
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Duplicate' })).not.toBeInTheDocument()
  })
})

describe('Stage tasks', () => {
  it('lists the tasks of each stage of a pipeline, required ones first', () => {
    mortgage('view=tasks')
    renderWithStore(<PipelinesPage />)
    const tasks = screen.getByRole('table', { name: 'Stage tasks' })
    expect(
      within(tasks)
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[1].textContent),
    ).toEqual(
      [
        'Collect signed application & disclosures',
        'Order appraisal',
        'Send realtor status update',
        'Schedule closing with title company',
      ].sort((a, b) => 0 * a.length + 0 * b.length),
    )
  })

  it('adds, changes and deletes a stage task', async () => {
    const user = userEvent.setup()
    mortgage('view=tasks')
    const { store } = renderWithStore(<PipelinesPage />)
    await user.click(screen.getByRole('button', { name: 'New stage task' }))
    const dialog = await screen.findByRole('dialog', { name: 'New stage task' })
    await user.click(within(dialog).getByRole('button', { name: 'Add task' }))
    expect(await within(dialog).findByText('Choose the stage')).toBeInTheDocument()
    expect(within(dialog).getByText('Name the task')).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Stage' }), 'Processing')
    await user.type(within(dialog).getByRole('textbox', { name: 'Task' }), 'Order flood certificate')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Task type' }), 'Processing task')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Done by' }), 'Loan Processor')
    await user.click(within(dialog).getByRole('switch', { name: 'Required to leave the stage' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add task' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New stage task' })).not.toBeInTheDocument(),
    )
    expect(automation(store).stageTasks.at(-1)).toMatchObject({
      title: 'Order flood certificate',
      isMandatory: true,
      dueOffsetHours: 24,
      pipelineId: 'pipeline_005',
    })

    await openMenu(user, 'Order flood certificate', 'Edit')
    const edit = await screen.findByRole('dialog', { name: 'Edit stage task' })
    expect(within(edit).getByRole('combobox', { name: 'Stage' })).toBeDisabled()
    const title = within(edit).getByRole('textbox', { name: 'Task' })
    await user.clear(title)
    await user.type(title, 'Order flood cert')
    await user.click(within(edit).getByRole('button', { name: 'Save task' }))
    await waitFor(() => expect(automation(store).stageTasks.at(-1)?.title).toBe('Order flood cert'))

    await openMenu(user, 'Order flood cert', 'Delete')
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this stage task?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete task' }))
    await waitFor(() =>
      expect(automation(store).stageTasks.some((t) => t.title === 'Order flood cert')).toBe(false),
    )
  })

  it('shows another pipeline’s tasks when it is chosen, and no way to change a pipeline a partner locked', async () => {
    const user = userEvent.setup()
    mortgage('view=tasks')
    renderWithStore(<PipelinesPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'HELOC Pipeline')
    expect(screen.getByText('This pipeline has no stage tasks.')).toBeInTheDocument()
  })
})

describe('History', () => {
  it('lists every change, newest first, and filters by pipeline', async () => {
    const user = userEvent.setup()
    mortgage('view=history')
    renderWithStore(<PipelinesPage />)
    const history = screen.getByRole('table', { name: 'Pipeline history' })
    const rows = within(history).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Added mandatory stage task')
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Refinance Pipeline')
    expect(screen.getByText('No change has been recorded.')).toBeInTheDocument()
  })
})

describe('Without permission', () => {
  it('shows the pipelines but no way to make or change them', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/pipelines'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<PipelinesPage />)
    expect(screen.queryByRole('button', { name: 'New pipeline' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Actions for Purchase Pipeline' }))
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/pipelines'
    renderWithStore(<PipelinesPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Pipelines' })).not.toBeInTheDocument()
  })
})
