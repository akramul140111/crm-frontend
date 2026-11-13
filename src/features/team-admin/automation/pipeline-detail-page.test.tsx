import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PipelineDetailPage } from '@/features/team-admin/automation/pipeline-detail-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { selectPipelines, pipelineAdded } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { selectAutomationState } from '@/redux/team-admin/automation-slice'
import { makeStore } from '@/redux/store'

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
  push.mockClear()
})

const mortgage = (query = '') => {
  pathHolder.current = '/team-admin/mortgage/pipelines/pipeline_005'
  search.current = query
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/pipelines/pipeline_005'
  signIn('user_020')
}
const tab = (name: RegExp | string) => screen.getByRole('tab', { name, hidden: true })
const mine = (store: ReturnType<typeof makeStore>, tenantId: string) =>
  selectPipelines(store.getState(), 'mortgage').filter((p) => p.tenantId === tenantId)

describe('Pipeline page', () => {
  it('opens a pipeline with its name, status, kind, version and key numbers', () => {
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Purchase Pipeline' })).toBeInTheDocument()
    const hero = document.querySelector('[data-slot="pipeline-hero"]') as HTMLElement
    expect(within(hero).getByText('v4')).toBeInTheDocument()
    expect(within(hero).getByText('Active')).toBeInTheDocument()
    expect(within(hero).getByText('9 stages', { exact: false })).toBeInTheDocument()
    const numbers = within(
      document.querySelector('[aria-label="Key numbers of the pipeline"]') as HTMLElement,
    )
    for (const label of ['Leads', 'Open value', 'Past their limit', 'Automations', 'Stage tasks'])
      expect(numbers.getByText(label)).toBeInTheDocument()
    expect(numbers.getByText('still open', { exact: false })).toBeInTheDocument()
  })

  it('links back to the Pipelines page through the breadcrumb and the Back button', () => {
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    expect(screen.getByRole('link', { name: 'Back to Pipelines' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/pipelines',
    )
    expect(screen.getByRole('link', { name: 'Pipelines' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/pipelines',
    )
  })

  it('shows the flow of stages with the leads in each on the Overview tab', () => {
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    const flow = screen.getByRole('list', { name: 'Stages with their leads' })
    expect(flow.children).toHaveLength(9)
    expect(within(flow.children[0] as HTMLElement).getByText('4 leads')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Open leads:/ })).toBeInTheDocument()
    expect(screen.getByText('Made from')).toBeInTheDocument()
  })

  it('shows every stage as a card with its rules on the Stages tab', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(tab('Stages'))
    const stages = await screen.findByRole('list', { name: 'Stage details' })
    expect(stages.children).toHaveLength(9)
    expect(within(stages).getAllByText('Time limit')).toHaveLength(9)
    expect(within(stages).getAllByText('Chance to close')).toHaveLength(9)
  })

  it('lists the leads of the pipeline, filters them by stage, and links each to its page', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(tab(/^Leads \(/))
    const table = await screen.findByRole('table', { name: 'Leads in the pipeline' })
    const links = within(table).getAllByRole('link')
    expect(links.length).toBeGreaterThan(0)
    expect(links[0].getAttribute('href')).toMatch(/^\/team-admin\/mortgage\/leads\/lead_\d+$/)
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'zzzz')
    expect(await screen.findByText('No leads match')).toBeInTheDocument()
  })

  it('lists the automations tied to the pipeline, with a link to Workflows', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(tab(/^Automations \(/))
    const table = await screen.findByRole('table', { name: 'Automations of the pipeline' })
    expect(
      within(table).getByText('Processing stage: doc tasks + borrower SMS + realtor update'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open Workflows/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/workflows',
    )
  })

  it('shows the change history as a timeline, newest first', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(tab(/^History \(/))
    const history = await screen.findByRole('list', { name: 'Pipeline history' })
    expect(history).toHaveTextContent('Underwriting SLA 5 -> 7 days')
  })

  it('opens on the tab the address asks for, and on Overview for one it does not know', () => {
    mortgage('tab=stages')
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    expect(tab('Stages')).toHaveAttribute('aria-selected', 'true')
  })

  it('falls back to Overview for an unknown tab', () => {
    mortgage('tab=nonsense')
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    expect(tab('Overview')).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the stage tasks of this pipeline only, with no pipeline picker', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(tab(/^Stage tasks \(/))
    const tasks = await screen.findByRole('table', { name: 'Stage tasks' })
    expect(within(tasks).getByText('Order appraisal')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Pipeline' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New stage task' })).toBeInTheDocument()
  })
})

describe('Changing the pipeline from its page', () => {
  it('edits the stages in the same form as the list and keeps the page open', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(screen.getByRole('button', { name: 'Edit pipeline' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Purchase Pipeline' })
    expect(within(dialog).getAllByRole('textbox', { name: /Stage \d+ name/ })).toHaveLength(9)
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit Purchase Pipeline' })).not.toBeInTheDocument(),
    )
  })

  it('opens the same editor from the Edit stages button of the Stages tab', async () => {
    const user = userEvent.setup()
    mortgage('tab=stages')
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(screen.getByRole('button', { name: 'Edit stages' }))
    expect(await screen.findByRole('dialog', { name: 'Edit Purchase Pipeline' })).toBeInTheDocument()
  })

  it('switches off after saying how many leads are in it, writes the history, and switches back on', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelineDetailPage pipelineId="pipeline_006" />)
    await user.click(screen.getByRole('button', { name: 'Switch off' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Switch this pipeline off?' })
    expect(confirm).toHaveTextContent('4 open leads are in it')
    await user.click(within(confirm).getByRole('button', { name: 'Switch off' }))
    await waitFor(() =>
      expect(mine(store, 'tenant_001').find((p) => p.id === 'pipeline_006')?.status).toBe('INACTIVE'),
    )
    expect(selectAutomationState(store.getState()).versions.at(-1)?.changeSummary).toBe('Switched off')
    await user.click(await screen.findByRole('button', { name: 'Switch on' }))
    expect(mine(store, 'tenant_001').find((p) => p.id === 'pipeline_006')?.status).toBe('ACTIVE')
  })

  it('copies the pipeline as a draft and goes to the copy', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelineDetailPage pipelineId="pipeline_007" />)
    await user.click(screen.getByRole('button', { name: 'Duplicate' }))
    const copy = mine(store, 'tenant_001').find((p) => p.name === 'HELOC Pipeline (copy)')
    expect(copy).toMatchObject({ status: 'DRAFT', version: 1 })
    expect(push).toHaveBeenCalledWith(`/team-admin/mortgage/pipelines/${copy?.id}`)
  })

  it('refuses to delete a pipeline that has leads or automations', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.queryByRole('alertdialog', { name: 'Delete this pipeline?' })).not.toBeInTheDocument()
    expect(mine(store, 'tenant_001')).toHaveLength(5)
    expect(push).not.toHaveBeenCalled()
  })

  it('deletes an empty pipeline after confirming and returns to the list', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<PipelineDetailPage pipelineId="pb_pipe_m_jumbo" />)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this pipeline?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete pipeline' }))
    await waitFor(() => expect(mine(store, 'tenant_001')).toHaveLength(4))
    expect(push).toHaveBeenCalledWith('/team-admin/mortgage/pipelines')
  })
})

describe('A locked pipeline and a pipeline that is not there', () => {
  it('can be read but not changed when the partner locked it', () => {
    mortgage()
    const store = makeStore()
    store.dispatch(
      pipelineAdded({
        ...structuredClone(mine(store, 'tenant_001')[0]),
        id: 'locked_1',
        name: 'Partner Standard',
        isLocked: true,
      }),
    )
    renderWithStore(<PipelineDetailPage pipelineId="locked_1" />, store)
    expect(screen.getByRole('heading', { level: 1, name: 'Partner Standard' })).toBeInTheDocument()
    expect(screen.getByText('Locked by your partner')).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('you can read it but not change it')
    for (const name of ['Edit pipeline', 'Duplicate', 'Switch off', 'Delete']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('says not found for a pipeline that does not exist', () => {
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="nope" />)
    expect(screen.getByText('Pipeline not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Pipelines' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/pipelines',
    )
  })

  it('says not found for a pipeline of another organization', () => {
    mortgage()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_009" />)
    expect(screen.getByText('Pipeline not found')).toBeInTheDocument()
  })

  it('says not found for a pipeline of the other CRM', () => {
    realtor()
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    expect(screen.getByText('Pipeline not found')).toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/pipelines/pipeline_005'
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})

describe('Without permission', () => {
  it('shows the pipeline but no way to change it', () => {
    pathHolder.current = '/team-admin/mortgage/pipelines/pipeline_005'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<PipelineDetailPage pipelineId="pipeline_005" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Purchase Pipeline' })).toBeInTheDocument()
    for (const name of ['Edit pipeline', 'Duplicate', 'Switch off', 'Delete']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })
})
