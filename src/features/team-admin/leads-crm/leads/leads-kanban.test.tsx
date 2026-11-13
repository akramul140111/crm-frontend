import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeadsPage } from '@/features/team-admin/leads-crm/leads/leads-page'
import { pipelinesFor, slaState, stagesOf } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { leadsAdded } from '@/redux/team-admin/leads-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  const { pushMock } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current, useRouter: () => ({ push: pushMock }) }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const board = () => screen.getByRole('list', { name: 'Lead pipeline board' })
const column = (name: string) => within(board()).getByRole('listitem', { name })
const card = (name: string) => within(board()).getByRole('article', { name })
const cardsIn = (name: string) => within(column(name)).queryAllByRole('article')
const lead = (store: ReturnType<typeof renderWithStore>['store'], id: string) =>
  store.getState().teamAdminLeads.leads.find((l) => l.id === id) as LeadRecord

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

async function openBoard() {
  const user = userEvent.setup()
  const view = renderWithStore(<LeadsPage />)
  await user.click(screen.getByRole('button', { name: 'Kanban view' }))
  return { user, ...view }
}

describe('slaState', () => {
  const stage = { slaDays: 5, stuckAfterDays: 10 }
  const base = { daysInStage: 0, isStuck: false, status: 'NEW' as const }

  it('is fine while the lead is early in its stage, or just arrived', () => {
    expect(slaState({ ...base, daysInStage: 0 }, stage)).toBeNull()
    expect(slaState({ ...base, daysInStage: 3 }, stage)).toBeNull()
  })

  it('is approaching once 80 percent of the time is used, and still inside the limit', () => {
    expect(slaState({ ...base, daysInStage: 4 }, stage)).toBe('APPROACHING')
    expect(slaState({ ...base, daysInStage: 5 }, stage)).toBe('APPROACHING')
  })

  it('is past the limit after it, and stuck at the stuck threshold or when flagged', () => {
    expect(slaState({ ...base, daysInStage: 6 }, stage)).toBe('PAST')
    expect(slaState({ ...base, daysInStage: 10 }, stage)).toBe('STUCK')
    expect(slaState({ ...base, daysInStage: 1, isStuck: true }, stage)).toBe('STUCK')
  })

  it('is fine for a stage with no limit, for no stage, and for a lead that is done', () => {
    expect(slaState({ ...base, daysInStage: 99 }, { slaDays: null, stuckAfterDays: null })).toBeNull()
    expect(slaState({ ...base, daysInStage: 99 }, undefined)).toBeNull()
    expect(slaState({ ...base, daysInStage: 99, isStuck: true, status: 'CONVERTED' }, stage)).toBeNull()
    expect(slaState({ ...base, daysInStage: 99, status: 'DEAD' }, stage)).toBeNull()
  })

  it('reads the limits of real stages', () => {
    const [first] = stagesOf('pipeline_005')
    expect(first).toMatchObject({ name: 'New Lead', slaDays: 1, stuckAfterDays: 2 })
    expect(stagesOf('pipeline_005').find((s) => s.name === 'Closed')).toMatchObject({
      slaDays: null,
      stuckAfterDays: null,
    })
  })
})

describe('pipelinesFor', () => {
  it('lists the organization’s pipelines for the CRM, by name', () => {
    expect(pipelinesFor('tenant_001', 'MORTGAGE', []).map((p) => p.name)).toEqual([
      'Commercial Pipeline',
      'HELOC Pipeline',
      'Purchase Pipeline',
      'Refinance Pipeline',
    ])
    expect(pipelinesFor('tenant_004', 'MORTGAGE', []).map((p) => p.id)).toEqual(['pipeline_011'])
  })

  it('adds a custom pipeline one of the CRM’s leads is in', () => {
    expect(pipelinesFor('tenant_002', 'REALTOR', []).map((p) => p.id)).not.toContain('pipeline_016')
    const used = pipelinesFor('tenant_002', 'REALTOR', [{ pipelineId: 'pipeline_016' }])
    expect(used.map((p) => p.id)).toContain('pipeline_016')
  })

  it('never lists another organization’s or the platform’s template pipelines', () => {
    expect(pipelinesFor('tenant_001', 'REALTOR', []).map((p) => p.id)).toEqual([])
    expect(pipelinesFor('tenant_does_not_exist', 'MORTGAGE', [])).toEqual([])
  })
})

describe('switching between the list and the board', () => {
  beforeEach(() => signIn('user_010'))

  it('starts on the list, with a switch that says which view is on', () => {
    renderWithStore(<LeadsPage />)
    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Kanban view' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('table', { name: 'Leads' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Lead pipeline board' })).not.toBeInTheDocument()
  })

  it('shows the board on the pipeline with the most leads, and hides the table', async () => {
    await openBoard()
    expect(screen.getByRole('button', { name: 'Kanban view' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('table', { name: 'Leads' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Pipeline' })).toHaveTextContent('Purchase Pipeline')
    expect(screen.getByText('Lead pipeline')).toBeInTheDocument()
  })

  it('keeps the chosen pipeline when going back to the list', async () => {
    const { user } = await openBoard()
    await user.click(screen.getByRole('button', { name: 'List view' }))
    expect(screen.getByText('Showing 1 to 8 of 8 leads')).toBeInTheDocument()
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'All pipelines')
    expect(screen.getByText('Showing 1 to 10 of 14 leads')).toBeInTheDocument()
  })

  it('filters the list by pipeline, and names the pipeline under each stage', async () => {
    const user = userEvent.setup()
    renderWithStore(<LeadsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Refinance Pipeline')
    const rows = within(screen.getByRole('table', { name: 'Leads' }))
      .getAllByRole('row')
      .slice(1)
    expect(rows).toHaveLength(4)
    expect(rows.every((r) => r.textContent?.includes('Refinance Pipeline'))).toBe(true)
  })

  it('finds leads by pipeline name in the search', async () => {
    const user = userEvent.setup()
    renderWithStore(<LeadsPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'heloc')
    expect(
      within(screen.getByRole('table', { name: 'Leads' }))
        .getAllByRole('row')
        .slice(1),
    ).toHaveLength(1)
  })
})

const columnNames = () => Array.from(board().children).map((c) => c.getAttribute('aria-label'))

describe('the board', () => {
  beforeEach(() => signIn('user_010'))

  it('has a column for each phase of the Mortgage workflow, in the documents’ order, with a count', async () => {
    await openBoard()
    expect(columnNames()).toEqual([
      'Lead Intake',
      'Pre-Qualification',
      'Loan Type & Scenario Analysis',
      'Application & Processing',
      'Underwriting & Clear to Close',
      'Closing & Funding',
      'Post-Closing & Retention',
    ])
    expect(within(column('Application & Processing')).getByRole('heading', { level: 3 })).toHaveTextContent(
      '4',
    )
    expect(column('Lead Intake')).toHaveTextContent('4')
    expect(cardsIn('Lead Intake')).toHaveLength(4)
    expect(cardsIn('Application & Processing')).toHaveLength(2)
    expect(cardsIn('Underwriting & Clear to Close')).toHaveLength(1)
    expect(cardsIn('Pre-Qualification')).toHaveLength(0)
    expect(within(column('Pre-Qualification')).getByText('No leads in this phase')).toBeInTheDocument()
  })

  it('numbers the phases as the document does', async () => {
    await openBoard()
    const numbers = within(board())
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.firstChild?.textContent)
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  })

  it('says a phase has no stage in this pipeline, because the documents have a phase the sample stages do not', async () => {
    await openBoard()
    expect(cardsIn('Loan Type & Scenario Analysis')).toHaveLength(0)
    expect(
      within(column('Loan Type & Scenario Analysis')).getByText('This pipeline has no stage for this phase'),
    ).toBeInTheDocument()
  })

  it('names the stage on a card when its phase has more than one stage', async () => {
    await openBoard()
    expect(within(card('Michael Turner')).getByText('Processing')).toBeInTheDocument()
    expect(within(card('Brian Kowalski')).getByText('Application')).toBeInTheDocument()
    expect(card('Jasmine Wright').querySelector('[data-slot="sub-stage"]')).toBeNull()
  })

  it('shows on each card the source, interest, name, agent and days in stage', async () => {
    await openBoard()
    const jasmine = card('Jasmine Wright')
    expect(jasmine).toHaveTextContent('LendingTree')
    expect(jasmine).toHaveTextContent('Hot lead')
    expect(jasmine).toHaveTextContent('Assigned agent:')
    expect(jasmine).toHaveTextContent('Liam Okafor')
    expect(jasmine).toHaveTextContent('Days in stage:')
    expect(jasmine).toHaveTextContent('1 day')
    expect(card('Michael Turner')).toHaveTextContent('12 days')
  })

  it('flags how a lead is doing against its stage’s time limit', async () => {
    await openBoard()
    expect(card('Jasmine Wright')).toHaveTextContent('Approaching SLA')
    expect(card('Diane Holloway')).toHaveTextContent('Stuck')
    expect(card('Greg Sanders')).toHaveTextContent('Stuck')
    // A converted lead is done, so it has no time limit to miss.
    expect(card('Michael Turner')).not.toHaveTextContent(/SLA|Stuck/)
    expect(card('Steven Wu')).not.toHaveTextContent(/SLA|Stuck/)
  })

  it('shows what is wrong with a lead’s contact details', async () => {
    await openBoard()
    expect(card('Diane Holloway')).toHaveTextContent('Missing email')
    expect(card('Greg Sanders')).toHaveTextContent('Invalid phone number +2')
    expect(card('Jasmine Wright')).not.toHaveTextContent(/Missing|Invalid|bounced/i)
  })

  it('shows an unassigned lead in red as Unassigned', async () => {
    const { store } = await openBoard()
    store.dispatch(
      leadsAdded({
        leads: [
          { ...lead(store, 'lead_008'), id: 'lead_900', contactName: 'Nina Park', primaryAgentUserId: null },
        ],
        byUserId: 'user_010',
      }),
    )
    const nina = await screen.findByRole('article', { name: 'Nina Park' })
    expect(within(nina).getByText('Unassigned')).toHaveClass('text-destructive')
  })

  it('links the lead’s name and avatar to the lead’s own page', async () => {
    await openBoard()
    const michael = card('Michael Turner')
    expect(within(michael).getByRole('link', { name: 'Michael Turner' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_001',
    )
    expect(within(michael).getByRole('link', { name: 'Open Michael Turner' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_001',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('switches to another pipeline and shows its phases and leads', async () => {
    const { user } = await openBoard()
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Refinance Pipeline')
    expect(cardsIn('Underwriting & Clear to Close').map((a) => a.getAttribute('aria-label'))).toEqual([
      'Kevin Alvarez',
    ])
    expect(within(board()).queryByRole('article', { name: 'Michael Turner' })).not.toBeInTheDocument()
    expect(cardsIn('Lead Intake')).toHaveLength(2)
  })

  it('offers no “all pipelines” option on the board, because it shows one pipeline', async () => {
    const { user } = await openBoard()
    await user.click(screen.getByRole('combobox', { name: 'Pipeline' }))
    expect(await screen.findByRole('option', { name: 'Purchase Pipeline' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'All pipelines' })).not.toBeInTheDocument()
  })

  it('applies the search and filters to the cards', async () => {
    const { user } = await openBoard()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'jasmine')
    expect(within(board()).getAllByRole('article')).toHaveLength(1)
    expect(cardsIn('Lead Intake')).toHaveLength(1)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(screen.getByRole('combobox', { name: 'Pipeline' })).toHaveTextContent('Purchase Pipeline')
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Converted')
    expect(cardsIn('Lead Intake')).toHaveLength(0)
    expect(cardsIn('Application & Processing')).toHaveLength(2)
  })

  it('keeps the selected pipeline after the filters are reset', async () => {
    const { user } = await openBoard()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'zzzz')
    expect(within(board()).queryAllByRole('article')).toHaveLength(0)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(within(board()).getAllByRole('article')).toHaveLength(8)
  })
})

describe('moving a lead on the board', () => {
  beforeEach(() => signIn('user_010'))

  it('moves a lead back to an earlier phase right away, and logs it', async () => {
    const { store } = await openBoard()
    const prequal = stagesOf('pipeline_005').find((s) => s.name === 'Pre-Qualification')
    fireEvent.dragStart(card('Michael Turner'))
    fireEvent.dragOver(column('Pre-Qualification'))
    expect(column('Pre-Qualification')).toHaveAttribute('data-over')
    fireEvent.drop(column('Pre-Qualification'))
    expect(lead(store, 'lead_001')).toMatchObject({ stageId: prequal?.id, daysInStage: 0 })
    expect(cardsIn('Pre-Qualification').map((a) => a.getAttribute('aria-label'))).toContain('Michael Turner')
    expect(store.getState().teamAdminLeads.events.at(-1)).toMatchObject({
      leadId: 'lead_001',
      summary: 'Moved to Pre-Qualification',
    })
    expect(column('Pre-Qualification')).not.toHaveAttribute('data-over')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens a dialog of what is missing, and does not move the lead, when a phase is not finished', async () => {
    const { store } = await openBoard()
    const before = lead(store, 'lead_008').stageId
    fireEvent.dragStart(card('Jasmine Wright'))
    fireEvent.drop(column('Application & Processing'))
    const dialog = await screen.findByRole('dialog', { name: 'Not ready to move Jasmine Wright' })
    expect(lead(store, 'lead_008').stageId).toBe(before)
    // The move passes phases 1, 2 and 3, so each one's criteria are listed.
    for (const name of ['Lead Intake', 'Pre-Qualification', 'Loan Type & Scenario Analysis']) {
      expect(within(dialog).getByRole('heading', { name: new RegExp(name) })).toBeInTheDocument()
    }
    expect(within(dialog).getByRole('button', { name: /^Move to/ })).toBeDisabled()
  })

  it('lets a person confirm what the records cannot show, then moves the lead', async () => {
    const { user, store } = await openBoard()
    const prequal = stagesOf('pipeline_005').find((s) => s.name === 'Pre-Qualification')
    fireEvent.dragStart(card('Jasmine Wright'))
    fireEvent.drop(column('Pre-Qualification'))
    const dialog = await screen.findByRole('dialog', { name: 'Not ready to move Jasmine Wright' })
    const move = within(dialog).getByRole('button', { name: 'Move to Pre-Qualification' })
    expect(move).toBeDisabled()
    await user.click(
      within(dialog).getByRole('checkbox', { name: 'Lead marked Engaged / Qualified for Review' }),
    )
    expect(move).toBeEnabled()
    await user.click(move)
    await waitFor(() => expect(lead(store, 'lead_008').stageId).toBe(prequal?.id))
    expect(store.getState().teamAdminLeads.events.at(-1)).toMatchObject({
      summary: 'Moved to Pre-Qualification',
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(cardsIn('Pre-Qualification').map((a) => a.getAttribute('aria-label'))).toContain('Jasmine Wright')
  })

  it('takes the confirmation back when the box is unticked', async () => {
    const { user, store } = await openBoard()
    fireEvent.dragStart(card('Jasmine Wright'))
    fireEvent.drop(column('Pre-Qualification'))
    const dialog = await screen.findByRole('dialog', { name: 'Not ready to move Jasmine Wright' })
    const box = within(dialog).getByRole('checkbox', { name: 'Lead marked Engaged / Qualified for Review' })
    await user.click(box)
    expect(store.getState().teamAdminLeads.confirmations).toHaveLength(1)
    await user.click(box)
    expect(store.getState().teamAdminLeads.confirmations).toHaveLength(0)
    expect(within(dialog).getByRole('button', { name: 'Move to Pre-Qualification' })).toBeDisabled()
  })

  it('leaves the lead where it is when the dialog is cancelled', async () => {
    const { user, store } = await openBoard()
    const before = lead(store, 'lead_008').stageId
    fireEvent.dragStart(card('Jasmine Wright'))
    fireEvent.drop(column('Pre-Qualification'))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(lead(store, 'lead_008').stageId).toBe(before)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('does nothing when a card is dropped on its own column or with nothing being dragged', async () => {
    const { store } = await openBoard()
    const before = store.getState().teamAdminLeads.events.length
    fireEvent.dragStart(card('Jasmine Wright'))
    fireEvent.drop(column('Lead Intake'))
    fireEvent.drop(column('Pre-Qualification'))
    expect(store.getState().teamAdminLeads.events).toHaveLength(before)
    expect(cardsIn('Lead Intake')).toHaveLength(4)
  })

  it('cannot drop a card on a phase the pipeline has no stage for', async () => {
    const { store } = await openBoard()
    const before = lead(store, 'lead_001').stageId
    fireEvent.dragStart(card('Michael Turner'))
    fireEvent.drop(column('Loan Type & Scenario Analysis'))
    expect(lead(store, 'lead_001').stageId).toBe(before)
    expect(screen.queryByRole('dialog', { name: /Not ready/ })).not.toBeInTheDocument()
  })

  it('clears the drag when it ends without a drop', async () => {
    await openBoard()
    fireEvent.dragStart(card('Jasmine Wright'))
    expect(card('Jasmine Wright')).toHaveAttribute('data-dragging')
    fireEvent.dragEnd(card('Jasmine Wright'))
    expect(card('Jasmine Wright')).not.toHaveAttribute('data-dragging')
  })

  it('moves a card from its menu, with no mouse drag needed, and not to its own phase', async () => {
    const { user, store } = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Move Michael Turner to another stage' }))
    expect(
      screen.queryByRole('menuitem', { name: 'Move to Application & Processing' }),
    ).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Move to Pre-Qualification' }))
    const stage = stagesOf('pipeline_005').find((s) => s.name === 'Pre-Qualification')
    await waitFor(() => expect(lead(store, 'lead_001').stageId).toBe(stage?.id))
    expect(cardsIn('Pre-Qualification').map((a) => a.getAttribute('aria-label'))).toContain('Michael Turner')
  })

  it('moves between the stages of one phase freely, from the menu', async () => {
    const { user, store } = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Move Brian Kowalski to another stage' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Move to Processing (same phase)' }))
    const stage = stagesOf('pipeline_005').find((s) => s.name === 'Processing')
    await waitFor(() => expect(lead(store, 'lead_006').stageId).toBe(stage?.id))
    expect(screen.queryByRole('dialog', { name: /Not ready/ })).not.toBeInTheDocument()
  })

  it('opens the same dialog when a forward move is picked from the menu', async () => {
    const { user, store } = await openBoard()
    const before = lead(store, 'lead_008').stageId
    await user.click(screen.getByRole('button', { name: 'Move Jasmine Wright to another stage' }))
    expect(screen.queryByRole('menuitem', { name: 'Move to Lead Intake' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Move to Pre-Qualification' }))
    expect(
      await screen.findByRole('dialog', { name: 'Not ready to move Jasmine Wright' }),
    ).toBeInTheDocument()
    expect(lead(store, 'lead_008').stageId).toBe(before)
  })

  it('shows a moved card in the list’s stage column too', async () => {
    const { user } = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Move Brian Kowalski to another stage' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Move to Processing (same phase)' }))
    await user.click(screen.getByRole('button', { name: 'List view' }))
    const row = within(screen.getByRole('table', { name: 'Leads' }))
      .getByText('Brian Kowalski')
      .closest('tr') as HTMLElement
    expect(row).toHaveTextContent('Processing')
  })
})

describe('the board for a role that cannot change leads', () => {
  it('cannot drag cards or open the move menu, but can still read the board', async () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    const user = userEvent.setup()
    const { store } = renderWithStore(<LeadsPage />)
    await user.click(screen.getByRole('button', { name: 'Kanban view' }))
    expect(card('Jasmine Wright')).toHaveAttribute('draggable', 'false')
    expect(screen.queryByRole('button', { name: /to another stage/ })).not.toBeInTheDocument()
    const before = lead(store, 'lead_008').stageId
    fireEvent.dragStart(card('Jasmine Wright'))
    fireEvent.drop(column('Pre-Qualification'))
    expect(lead(store, 'lead_008').stageId).toBe(before)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('the board in the Realtor CRM', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/leads'
    signIn('user_020')
  })

  it('shows the Realtor buyer pipeline with the most leads, with the buyer workflow’s phases', async () => {
    await openBoard()
    expect(screen.getByRole('combobox', { name: 'Pipeline' })).toHaveTextContent('Buyer Pipeline')
    expect(columnNames()).toEqual([
      'Lead Capture',
      'Client Qualification',
      'Buyer Workflow',
      'Offer & Negotiation',
      'Under Contract',
      'Closing',
      'Post-Closing & Relationship Management',
    ])
    expect(
      within(board())
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.firstChild?.textContent),
    ).toEqual(['1', '2', '3A', '4', '5', '6', '7'])
    expect(cardsIn('Buyer Workflow')).toHaveLength(3)
    expect(card('Sophie Larsen')).toHaveTextContent('Hot lead')
  })

  it('holds the contacted and appointment stages together in the qualification phase', async () => {
    await openBoard()
    expect(cardsIn('Client Qualification').map((a) => a.getAttribute('aria-label'))).toEqual([
      'Frank Morrison',
    ])
    expect(within(card('Frank Morrison')).getByText('Contacted')).toBeInTheDocument()
  })

  it('shows the seller workflow on the seller pipeline', async () => {
    const { user } = await openBoard()
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Seller/Listing Pipeline')
    expect(columnNames()).toContain('Seller Workflow')
    expect(columnNames()).not.toContain('Buyer Workflow')
  })

  it('shows a custom pipeline’s own stages, since the documents do not describe it', async () => {
    const { user } = await openBoard()
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Rental & Lease (Custom)')
    expect(columnNames()).toEqual(stagesOf('pipeline_016').map((s) => s.name))
    expect(
      within(board())
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.firstChild?.textContent),
    ).toEqual(stagesOf('pipeline_016').map((s) => s.name))
  })

  it('moves a lead in a custom pipeline freely, because the documents set no rules for it', async () => {
    const { user, store } = await openBoard()
    await pick(user, screen.getByRole('combobox', { name: 'Pipeline' }), 'Rental & Lease (Custom)')
    const last = stagesOf('pipeline_016').at(-1)
    fireEvent.dragStart(card('Jordan Pike'))
    fireEvent.drop(column(last?.name as string))
    expect(lead(store, 'lead_044').stageId).toBe(last?.id)
    expect(screen.queryByRole('dialog', { name: /Not ready/ })).not.toBeInTheDocument()
  })

  it('lists the seller pipeline and the custom one a Realtor lead is in', async () => {
    const { user } = await openBoard()
    await user.click(screen.getByRole('combobox', { name: 'Pipeline' }))
    expect(await screen.findByRole('option', { name: 'Seller/Listing Pipeline' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Rental & Lease (Custom)' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Purchase Pipeline' })).not.toBeInTheDocument()
  })
})
