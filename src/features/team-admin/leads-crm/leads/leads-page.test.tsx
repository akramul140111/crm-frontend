import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeadsPage } from '@/features/team-admin/leads-crm/leads/leads-page'
import { stagesOf } from '@/features/team-admin/leads-crm/leads-data'
import {
  pathHolder,
  pushMock,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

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

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = (name = 'Leads') => screen.getByRole('table', { name })
const bodyRows = (name = 'Leads') => within(table(name)).getAllByRole('row').slice(1)
const rowOf = (name: string) => within(table()).getByText(name).closest('tr') as HTMLElement
const open = () => renderWithStore(<LeadsPage />)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('LeadsPage for a Mortgage Team Admin', () => {
  beforeEach(() => signIn('user_010'))

  it('counts the leads of this CRM only', () => {
    open()
    expect(screen.getByRole('heading', { level: 1, name: 'Leads' })).toBeInTheDocument()
    expect(card('Total leads')).toHaveTextContent('14')
    expect(card('Total leads')).toHaveTextContent('6 still being worked')
    expect(card('Hot leads')).toHaveTextContent('1')
    expect(card('Stuck leads')).toHaveTextContent('3')
    expect(card('Data issues')).toHaveTextContent('4')
    expect(card('Data issues')).toHaveTextContent('4 contact problems, 0 duplicates')
  })

  it('has breadcrumbs under Leads & CRM, not Users & Teams', () => {
    open()
    const header = document.querySelector('[data-slot="page-header"]') as HTMLElement
    expect(within(header).getByText('Leads & CRM')).toBeInTheDocument()
    expect(within(header).queryByText('Users & Teams')).not.toBeInTheDocument()
  })

  it('pages the leads, and never shows another organization’s or the other CRM’s', () => {
    open()
    expect(bodyRows()).toHaveLength(10)
    expect(screen.getByText('Showing 1 to 10 of 14 leads')).toBeInTheDocument()
    expect(screen.queryByText('Ryan Mitchell')).not.toBeInTheDocument()
  })

  it('shows each lead’s stage, status, agent and value', () => {
    open()
    const row = rowOf('Michael Turner')
    expect(row).toHaveTextContent('Converted')
    expect(row).toHaveTextContent('Sofia Martinez')
  })

  it('searches by name, and filters by status', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'michael turner')
    expect(bodyRows()).toHaveLength(1)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Nurture')
    expect(bodyRows()).toHaveLength(1)
  })

  it('says nothing matches when no lead is unassigned, and offers to reset', async () => {
    const user = userEvent.setup()
    open()
    await pick(user, screen.getByRole('combobox', { name: 'Primary agent' }), 'Unassigned')
    expect(screen.getByText('No leads match')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(bodyRows()).toHaveLength(10)
  })

  it('filters by tag', async () => {
    const user = userEvent.setup()
    open()
    await pick(user, screen.getByRole('combobox', { name: 'Tag' }), 'Rate Watch')
    expect(bodyRows().length).toBeGreaterThan(0)
    expect(bodyRows().length).toBeLessThan(14)
  })

  it('sorts by value in both directions', async () => {
    const user = userEvent.setup()
    open()
    const value = (row: HTMLElement) =>
      Number(within(row).getAllByRole('cell')[7].textContent?.replace(/[^\d]/g, '') || 0)
    await user.click(within(table()).getByRole('button', { name: /^Value/ }))
    const up = bodyRows().map(value)
    expect(up).toEqual([...up].sort((a, b) => a - b))
    await user.click(within(table()).getByRole('button', { name: /^Value/ }))
    const down = bodyRows().map(value)
    expect(down).toEqual([...down].sort((a, b) => b - a))
  })
})

describe('selecting and bulk actions', () => {
  beforeEach(() => signIn('user_010'))

  it('shows a bar with the count when leads are ticked, and clears it', async () => {
    const user = userEvent.setup()
    open()
    expect(document.querySelector('[data-slot="bulk-bar"]')).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'Select Michael Turner' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select Tasha Reed' }))
    const bar = document.querySelector('[data-slot="bulk-bar"]') as HTMLElement
    expect(bar).toHaveTextContent('2 selected')
    await user.click(within(bar).getByRole('button', { name: 'Clear' }))
    expect(document.querySelector('[data-slot="bulk-bar"]')).toBeNull()
  })

  it('selects every lead that matches the filters, across pages', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('checkbox', { name: 'Select all leads' }))
    expect(document.querySelector('[data-slot="bulk-bar"]')).toHaveTextContent('14 selected')
    await user.click(screen.getByRole('checkbox', { name: 'Select all leads' }))
    expect(document.querySelector('[data-slot="bulk-bar"]')).toBeNull()
  })

  it('assigns the ticked leads to one person', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('checkbox', { name: 'Select Michael Turner' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select Tasha Reed' }))
    await user.click(
      within(document.querySelector('[data-slot="bulk-bar"]') as HTMLElement).getByRole('button', {
        name: 'Assign',
      }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Assign 2 leads' })
    expect(within(dialog).getByRole('button', { name: 'Assign' })).toBeDisabled()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Assign to' }), 'Grace Kim')
    await user.click(within(dialog).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const leads = store.getState().teamAdminLeads.leads
    expect(leads.find((l) => l.id === 'lead_001')?.primaryAgentUserId).toBe('user_014')
    expect(leads.find((l) => l.id === 'lead_003')?.primaryAgentUserId).toBe('user_014')
    expect(rowOf('Michael Turner')).toHaveTextContent('Grace Kim')
  })

  it('tags the ticked leads, with an existing tag or a new one', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('checkbox', { name: 'Select Tasha Reed' }))
    await user.click(
      within(document.querySelector('[data-slot="bulk-bar"]') as HTMLElement).getByRole('button', {
        name: 'Tag',
      }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Tag 1 lead' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Tag' }), 'Rate Watch')
    await user.click(within(dialog).getByRole('button', { name: 'Add tag' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
      store
        .getState()
        .teamAdminLeads.tagAssignments.some((a) => a.leadId === 'lead_003' && a.tagId === 'tag_014'),
    ).toBe(true)

    await user.click(
      within(document.querySelector('[data-slot="bulk-bar"]') as HTMLElement).getByRole('button', {
        name: 'Tag',
      }),
    )
    const again = await screen.findByRole('dialog', { name: 'Tag 1 lead' })
    await user.type(within(again).getByLabelText('Or make a new tag'), 'Relocation')
    await user.click(within(again).getByRole('button', { name: 'Add tag' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const created = store
      .getState()
      .teamAdminLeads.tags.find((t) => t.name === 'Relocation' && t.tenantId === 'tenant_001')
    expect(created).toMatchObject({ tenantId: 'tenant_001', category: 'CUSTOM' })
    expect(
      store
        .getState()
        .teamAdminLeads.tagAssignments.some((a) => a.leadId === 'lead_003' && a.tagId === created?.id),
    ).toBe(true)
  })

  it('refuses a new tag whose name already exists', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('checkbox', { name: 'Select Tasha Reed' }))
    await user.click(
      within(document.querySelector('[data-slot="bulk-bar"]') as HTMLElement).getByRole('button', {
        name: 'Tag',
      }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Or make a new tag'), 'rate watch')
    expect(within(dialog).getByText('A tag with this name already exists.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Add tag' })).toBeDisabled()
  })

  it('removes a tag from the ticked leads', async () => {
    const user = userEvent.setup()
    const { store } = open()
    expect(
      store
        .getState()
        .teamAdminLeads.tagAssignments.some((a) => a.leadId === 'lead_001' && a.tagId === 'tag_012'),
    ).toBe(true)
    await user.click(screen.getByRole('checkbox', { name: 'Select Michael Turner' }))
    await user.click(
      within(document.querySelector('[data-slot="bulk-bar"]') as HTMLElement).getByRole('button', {
        name: 'Tag',
      }),
    )
    const dialog = await screen.findByRole('dialog')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Action' }), 'Remove a tag')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Tag' }), 'First-Time Buyer')
    await user.click(within(dialog).getByRole('button', { name: 'Remove tag' }))
    await waitFor(() =>
      expect(
        store
          .getState()
          .teamAdminLeads.tagAssignments.some((a) => a.leadId === 'lead_001' && a.tagId === 'tag_012'),
      ).toBe(false),
    )
  })

  it('will not move leads of different pipelines to one stage, and says why', async () => {
    const user = userEvent.setup()
    open()
    // Michael Turner is in the purchase pipeline and Kevin Alvarez in the refinance one.
    await user.click(screen.getByRole('checkbox', { name: 'Select Michael Turner' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select Kevin Alvarez' }))
    await user.click(
      within(document.querySelector('[data-slot="bulk-bar"]') as HTMLElement).getByRole('button', {
        name: 'Move stage',
      }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/different pipelines/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Move' })).toBeDisabled()
  })

  it('moves one lead to another stage from its row', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('button', { name: 'Actions for Michael Turner' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Move stage' }))
    const dialog = await screen.findByRole('dialog', { name: 'Move 1 lead to a stage' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Move to stage' }), '3. Application')
    await user.click(within(dialog).getByRole('button', { name: 'Move' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const app = stagesOf('pipeline_005').find((s) => s.name === 'Application')
    expect(store.getState().teamAdminLeads.leads.find((l) => l.id === 'lead_001')?.stageId).toBe(app?.id)
  })
})

describe('adding and importing', () => {
  beforeEach(() => signIn('user_010'))

  it('asks for a name, and an email or phone', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: 'Add lead' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a lead' })
    await user.click(within(dialog).getByRole('button', { name: 'Add lead' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Name'), 'Nina Park')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Source' }), 'Zillow')
    await user.click(within(dialog).getByRole('button', { name: 'Add lead' }))
    expect(await within(dialog).findByText('Enter an email or a phone number')).toBeInTheDocument()
  })

  it('rejects a lead that is already there, by email', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('button', { name: 'Add lead' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a lead' })
    await user.type(within(dialog).getByLabelText('Name'), 'Mike Turner')
    await user.type(within(dialog).getByLabelText('Email'), 'MICHAEL.TURNER@example.com')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Source' }), 'Zillow')
    await user.click(within(dialog).getByRole('button', { name: 'Add lead' }))
    expect(await within(dialog).findByText('Already a lead: Michael Turner')).toBeInTheDocument()
    expect(store.getState().teamAdminLeads.leads.some((l) => l.contactName === 'Mike Turner')).toBe(false)
  })

  it('adds a new unassigned lead in the first stage of the pipeline that fits', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('button', { name: 'Add lead' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a lead' })
    await user.type(within(dialog).getByLabelText('Name'), 'Nina Park')
    await user.type(within(dialog).getByLabelText('Email'), 'nina.park@example.com')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Intent' }), 'Refinance')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Source' }), 'Zillow')
    await user.click(within(dialog).getByRole('button', { name: 'Add lead' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const added = store.getState().teamAdminLeads.leads.find((l) => l.contactName === 'Nina Park')
    expect(added).toMatchObject({
      tenantId: 'tenant_001',
      vertical: 'MORTGAGE',
      status: 'NEW',
      primaryAgentUserId: null,
      pipelineId: 'pipeline_006',
      intent: 'REFINANCE',
    })
    expect(card('Total leads')).toHaveTextContent('15')
  })

  it('checks pasted CSV, lists the problems with line numbers, and imports only the good rows', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('button', { name: 'Import leads' }))
    const dialog = await screen.findByRole('dialog', { name: 'Import leads' })
    expect(within(dialog).getByRole('button', { name: 'Check file' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Use the example' }))
    await user.click(within(dialog).getByRole('button', { name: 'Check file' }))
    expect(within(dialog).getByText(/2 leads are ready to import/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Import 2 leads' })).toBeEnabled()
    await user.click(within(dialog).getByRole('button', { name: 'Import 2 leads' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const imported = store
      .getState()
      .teamAdminLeads.leads.filter((l) => ['Jordan Reyes', 'Priya Shah'].includes(l.contactName))
    expect(imported).toHaveLength(2)
    expect(imported.every((l) => l.primaryAgentUserId === null && l.status === 'NEW')).toBe(true)
    expect(card('Total leads')).toHaveTextContent('16')
  })

  it('does not import a file with nothing valid in it', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: 'Import leads' }))
    const dialog = await screen.findByRole('dialog', { name: 'Import leads' })
    await user.type(within(dialog).getByLabelText('CSV'), 'name,email{enter}Bad Row,nope')
    await user.click(within(dialog).getByRole('button', { name: 'Check file' }))
    expect(within(dialog).getByText(/0 leads are ready to import, 1 row has a problem/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Line 2: “nope” is not a valid email/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /^Import/ })).toBeDisabled()
  })
})

describe('moving leads from the list follows the phases', () => {
  beforeEach(() => signIn('user_010'))

  async function chooseStage(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, stage: string) {
    await pick(user, within(dialog).getByRole('combobox', { name: 'Move to stage' }), stage)
    await user.click(within(dialog).getByRole('button', { name: 'Move' }))
  }

  it('opens what is missing when one lead cannot move forward yet', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'jasmine wright')
    await user.click(screen.getByRole('button', { name: 'Actions for Jasmine Wright' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Move stage' }))
    await chooseStage(
      user,
      await screen.findByRole('dialog', { name: 'Move 1 lead to a stage' }),
      '3. Application',
    )
    const gate = await screen.findByRole('dialog', { name: 'Not ready to move Jasmine Wright' })
    expect(within(gate).getByRole('button', { name: 'Move to Application' })).toBeDisabled()
    expect(store.getState().teamAdminLeads.leads.find((l) => l.id === 'lead_008')?.stageId).not.toBe(
      stagesOf('pipeline_005').find((s) => s.name === 'Application')?.id,
    )
  })

  it('moves the leads that can move in a batch, and leaves the rest where they are', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'pipeline')
    await user.click(screen.getByRole('checkbox', { name: 'Select Michael Turner' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select Jasmine Wright' }))
    await user.click(
      within(document.querySelector('[data-slot="bulk-bar"]') as HTMLElement).getByRole('button', {
        name: 'Move stage',
      }),
    )
    await chooseStage(
      user,
      await screen.findByRole('dialog', { name: 'Move 2 leads to a stage' }),
      '2. Pre-Qualification',
    )
    const prequal = stagesOf('pipeline_005').find((s) => s.name === 'Pre-Qualification')
    const leads = store.getState().teamAdminLeads.leads
    // Michael is further along, so he goes back; Jasmine has not finished intake.
    expect(leads.find((l) => l.id === 'lead_001')?.stageId).toBe(prequal?.id)
    expect(leads.find((l) => l.id === 'lead_008')?.stageId).not.toBe(prequal?.id)
    expect(screen.queryByRole('dialog', { name: /Not ready/ })).not.toBeInTheDocument()
  })
})

describe('opening a lead', () => {
  beforeEach(() => signIn('user_010'))

  it('links a lead’s name in the list to its own page, not to a side panel', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'jasmine wright')
    expect(within(table()).getByRole('link', { name: /^Jasmine Wright/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_008',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the lead’s page from the row menu', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'jasmine wright')
    await user.click(screen.getByRole('button', { name: 'Actions for Jasmine Wright' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Open lead' }))
    expect(pushMock).toHaveBeenCalledWith('/team-admin/mortgage/leads/lead_008')
  })

  it('links the names in the stuck and data-quality worklists too', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('tab', { name: 'Stuck' }))
    const stuckLinks = within(table('Stuck leads')).getAllByRole('link')
    expect(stuckLinks.length).toBeGreaterThan(0)
    expect(
      stuckLinks.every((l) => /^\/team-admin\/mortgage\/leads\/lead_\d+$/.test(l.getAttribute('href') ?? '')),
    ).toBe(true)
    await user.click(screen.getByRole('tab', { name: 'Data quality' }))
    expect(within(table('Data quality problems')).getAllByRole('link').length).toBeGreaterThan(0)
  })

  it('opens a lead of the Realtor CRM under the Realtor address', async () => {
    pathHolder.current = '/team-admin/realtor/leads'
    signIn('user_020')
    const user = userEvent.setup()
    open()
    await user.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'sophie larsen')
    expect(within(table()).getByRole('link', { name: /^Sophie Larsen/ })).toHaveAttribute(
      'href',
      '/team-admin/realtor/leads/lead_029',
    )
  })
})

describe('the worklists', () => {
  beforeEach(() => signIn('user_010'))

  it('lists the stuck leads, longest first, with how long', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('tab', { name: 'Stuck' }))
    const rows = bodyRows('Stuck leads')
    expect(rows).toHaveLength(3)
    const days = rows.map((r) => Number(within(r).getAllByRole('cell')[2].textContent?.replace(/\D/g, '')))
    expect(days).toEqual([...days].sort((a, b) => b - a))
    expect(days[0]).toBe(30)
  })

  it('lists the duplicates with the leads’ names, and nothing left to review', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('tab', { name: 'Duplicates' }))
    const rows = bodyRows('Duplicate leads')
    expect(rows).toHaveLength(2)
    expect(within(table('Duplicate leads')).getAllByText(/Wright/).length).toBeGreaterThan(0)
    expect(within(table('Duplicate leads')).queryByText(/lead_0/)).not.toBeInTheDocument()
    expect(within(table('Duplicate leads')).getByText('Merged')).toBeInTheDocument()
    expect(within(table('Duplicate leads')).getByText('Not a duplicate')).toBeInTheDocument()
  })

  it('lists the data problems, open first, and resolves one', async () => {
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('tab', { name: 'Data quality' }))
    const rows = bodyRows('Data quality problems')
    expect(rows).toHaveLength(5)
    expect(rows[0]).toHaveTextContent('Open')
    expect(rows.at(-1)).toHaveTextContent('Resolved')
    await user.click(within(rows[0]).getByRole('button', { name: 'Resolve' }))
    await waitFor(() =>
      expect(
        store
          .getState()
          .teamAdminLeads.flags.filter((f) => f.status === 'OPEN' && f.tenantId === 'tenant_001'),
      ).toHaveLength(3),
    )
  })
})

describe('duplicates across both CRMs', () => {
  it('merges a suspected duplicate after confirming, keeping the lead you choose', async () => {
    pathHolder.current = '/team-admin/realtor/leads'
    signIn('user_040')
    const user = userEvent.setup()
    const { store } = open()
    expect(card('Data issues')).toHaveTextContent('1 duplicates')
    await user.click(screen.getByRole('tab', { name: 'Duplicates' }))
    const row = bodyRows('Duplicate leads').find((r) => r.textContent?.includes('To review')) as HTMLElement
    // A buyer lead here and a borrower lead in the Mortgage CRM for the same customer.
    expect(row).toHaveTextContent('Laura Hendricks and Laura Hendricks')
    await user.click(within(row).getByRole('button', { name: /^Actions for/ }))
    await user.click((await screen.findAllByRole('menuitem', { name: /^Keep Laura Hendricks, merge/ }))[0])
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Merge' }))
    await waitFor(() =>
      expect(store.getState().teamAdminLeads.duplicates.find((d) => d.id === 'dup_match_004')?.status).toBe(
        'MERGED',
      ),
    )
    expect(
      store
        .getState()
        .teamAdminLeads.leads.filter((l) => l.status === 'MERGED' && l.tenantId === 'tenant_004'),
    ).toHaveLength(1)
  })

  it('can say two leads are different people instead', async () => {
    pathHolder.current = '/team-admin/realtor/leads'
    signIn('user_040')
    const user = userEvent.setup()
    const { store } = open()
    await user.click(screen.getByRole('tab', { name: 'Duplicates' }))
    const row = bodyRows('Duplicate leads').find((r) => r.textContent?.includes('To review')) as HTMLElement
    await user.click(within(row).getByRole('button', { name: /^Actions for/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Not a duplicate' }))
    await waitFor(() =>
      expect(store.getState().teamAdminLeads.duplicates.find((d) => d.id === 'dup_match_004')?.status).toBe(
        'DISMISSED',
      ),
    )
  })
})

describe('LeadsPage for a Realtor Team Admin', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/leads'
    signIn('user_020')
  })

  it('counts the Realtor leads of the organization', () => {
    open()
    expect(card('Total leads')).toHaveTextContent('14')
    expect(card('Total leads')).toHaveTextContent('4 still being worked')
    expect(card('Stuck leads')).toHaveTextContent('0')
    expect(card('Data issues')).toHaveTextContent('1 contact problems')
    expect(screen.queryByText('Michael Turner')).not.toBeInTheDocument()
  })

  it('offers buyer, seller and renter as lead types, not borrower', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: 'Add lead' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a lead' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Lead type' }))
    expect(await screen.findByRole('option', { name: 'Buyer' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Seller' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Renter' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Borrower' })).not.toBeInTheDocument()
  })

  it('says nothing is stuck', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('tab', { name: 'Stuck' }))
    expect(await screen.findByText('Nothing is stuck')).toBeInTheDocument()
  })
})

describe('permissions and loading', () => {
  it('offers no add, import, export or bulk actions to a role without the permissions', async () => {
    const user = userEvent.setup()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open()
    expect(screen.queryByRole('button', { name: 'Add lead' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Import leads' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Select Michael Turner' }))
    const bar = document.querySelector('[data-slot="bulk-bar"]') as HTMLElement
    expect(within(bar).queryByRole('button', { name: 'Assign' })).not.toBeInTheDocument()
    expect(within(bar).queryByRole('button', { name: 'Tag' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Actions for Michael Turner' }))
    expect(await screen.findByRole('menuitem', { name: 'Open lead' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Assign' })).not.toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open()
    expect(screen.queryByRole('heading', { level: 1, name: 'Leads' })).not.toBeInTheDocument()
  })
})

describe('the Records column', () => {
  const crmOf = (crm: 'mortgage' | 'realtor', userId: string) => {
    pathHolder.current = `/team-admin/${crm}/leads`
    signIn(userId)
  }

  it('shows the loan file of a Mortgage lead that has one, and None for one that has none', () => {
    crmOf('mortgage', 'user_010')
    open()
    expect(within(table()).getByRole('columnheader', { name: /Records/ })).toBeInTheDocument()
    const turner = rowOf('Michael Turner')
    expect(within(turner).getByRole('link', { name: /Loan file 1/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads/lead_001?tab=records',
    )
    expect(within(rowOf('Jasmine Wright')).getByText('None')).toBeInTheDocument()
    expect(within(rowOf('Jasmine Wright')).queryByRole('link', { name: /Records of this lead/ })).toBeNull()
  })

  it('shows a Realtor seller’s listing and offers, a buyer’s offer and deal, and None for a lead with no records', async () => {
    const user = userEvent.setup()
    crmOf('realtor', 'user_020')
    open()
    const search = screen.getByRole('searchbox', { name: 'Search leads' })
    await user.type(search, 'Grace Liu')
    const seller = rowOf('Grace Liu')
    expect(seller).toHaveTextContent('Listing 1')
    expect(seller).toHaveTextContent('Offers 2')
    expect(seller).not.toHaveTextContent('Deal')
    await user.clear(search)
    await user.type(search, 'James Harper')
    const buyer = rowOf('James Harper')
    expect(buyer).toHaveTextContent('Offers 1')
    expect(buyer).toHaveTextContent('Deal 1')
    expect(buyer).not.toHaveTextContent('Listing')
    await user.clear(search)
    await user.type(search, 'Sophie Larsen')
    expect(within(rowOf('Sophie Larsen')).getByText('None')).toBeInTheDocument()
  })

  it('never shows a loan file in the Realtor CRM or a listing in the Mortgage CRM', () => {
    crmOf('mortgage', 'user_010')
    const first = open()
    expect(within(table()).queryByText(/Listing \d|Offers \d|Deal \d/)).toBeNull()
    first.unmount()
    crmOf('realtor', 'user_020')
    open()
    expect(within(table()).queryByText(/Loan file/)).toBeNull()
  })

  it('sorts by how many records a lead has', async () => {
    const user = userEvent.setup()
    crmOf('mortgage', 'user_010')
    open()
    await user.click(within(table()).getByRole('button', { name: /Records/ }))
    await user.click(within(table()).getByRole('button', { name: /Records/ }))
    expect(bodyRows()[0]).toHaveTextContent('Loan file 1')
  })
})
