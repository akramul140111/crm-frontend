import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildConnections } from '@/features/team-admin/leads-crm/leads-data'
import { LeadSourcesPage } from '@/features/team-admin/leads-crm/sources/lead-sources-page'
import { connectionState } from '@/features/team-admin/leads-crm/sources/source-detail-data'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: 'Lead sources' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const rowOf = (name: string) => within(table()).getByText(name).closest('tr') as HTMLElement

/** The table has 21 sources over three pages, so find one by searching for it. */
async function find(user: ReturnType<typeof userEvent.setup>, name: string) {
  const search = screen.getByRole('searchbox', { name: 'Search sources' })
  await user.clear(search)
  await user.type(search, name)
  return rowOf(name)
}

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('connectionState', () => {
  const connections = buildConnections().filter((c) => c.tenantId === 'tenant_001')

  it('is built in for a source with no outside connection', () => {
    expect(connectionState({ integrationId: null }, connections)).toBe('BUILT_IN')
  })

  it('is connected for a working connection, and needs attention for one with an error', () => {
    expect(connectionState({ integrationId: 'integration_zillow' }, connections)).toBe('CONNECTED')
    expect(connectionState({ integrationId: 'integration_facebook_ads' }, connections)).toBe('ATTENTION')
  })

  it('is not connected when the organization never set the connection up', () => {
    expect(connectionState({ integrationId: 'integration_tiktok_ads' }, connections)).toBe('NOT_CONNECTED')
    expect(connectionState({ integrationId: 'integration_zillow' }, [])).toBe('NOT_CONNECTED')
  })
})

describe('LeadSourcesPage for a Mortgage Team Admin', () => {
  beforeEach(() => signIn('user_010'))

  it('counts the sources and the leads, and finds the best converting source', () => {
    renderWithStore(<LeadSourcesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Lead Sources' })).toBeInTheDocument()
    expect(card('Sources taking leads')).toHaveTextContent('21')
    expect(card('Leads in this CRM')).toHaveTextContent('14')
    expect(card('Best converting source')).toHaveTextContent(/Referral Partner/)
    expect(card('Best converting source')).toHaveTextContent('50% of 2 leads converted')
    expect(card('Connection problems')).toHaveTextContent('1')
  })

  it('lists only sources that serve this CRM, with leads, conversion and connection state', async () => {
    const user = userEvent.setup()
    renderWithStore(<LeadSourcesPage />)
    expect(within(table()).queryByText('Redfin')).not.toBeInTheDocument()
    const zillow = await find(user, 'Zillow')
    expect(zillow).toHaveTextContent('Connected')
    expect(zillow).toHaveTextContent('100%')
    expect(await find(user, 'Facebook Ads')).toHaveTextContent('Needs attention')
    expect(await find(user, 'Website Form')).toHaveTextContent('Built in')
    const search = screen.getByRole('searchbox', { name: 'Search sources' })
    await user.clear(search)
    await user.type(search, 'redfin')
    expect(screen.getByText('No sources match')).toBeInTheDocument()
  })

  it('searches and filters the sources by kind', async () => {
    const user = userEvent.setup()
    renderWithStore(<LeadSourcesPage />)
    await user.type(screen.getByRole('searchbox', { name: 'Search sources' }), 'zillow')
    expect(bodyRows()).toHaveLength(1)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Kind' }), 'Paid ads')
    expect(bodyRows().length).toBeGreaterThan(0)
    expect(bodyRows().every((r) => /Google Ads|Facebook Ads|LinkedIn|TikTok/.test(r.textContent ?? ''))).toBe(
      true,
    )
  })

  it('turns a source off and on, and filters by it', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<LeadSourcesPage />)
    await find(user, 'Zillow')
    await user.click(screen.getByRole('switch', { name: 'Zillow takes leads' }))
    expect(store.getState().teamAdminLeads.switchedOff).toEqual([
      { tenantId: 'tenant_001', sourceId: 'source_zillow' },
    ])
    expect(card('Sources taking leads')).toHaveTextContent('20')
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Taking leads' }), 'Off')
    expect(bodyRows()).toHaveLength(1)
    await user.click(screen.getByRole('switch', { name: 'Zillow takes leads' }))
    expect(card('Sources taking leads')).toHaveTextContent('21')
  })

  it('keeps one organization’s switch from affecting another', async () => {
    const user = userEvent.setup()
    const first = renderWithStore(<LeadSourcesPage />)
    await find(user, 'Zillow')
    await user.click(screen.getByRole('switch', { name: 'Zillow takes leads' }))
    const store = first.store
    first.unmount()
    pathHolder.current = '/team-admin/realtor/lead-sources'
    signIn('user_020')
    renderWithStore(<LeadSourcesPage />, store)
    await find(userEvent.setup(), 'Zillow')
    expect(screen.getByRole('switch', { name: 'Zillow takes leads' })).toBeChecked()
  })

  it('lists the connections, with the error of a failed one', async () => {
    const user = userEvent.setup()
    renderWithStore(<LeadSourcesPage />)
    await user.click(screen.getByRole('tab', { name: 'Connections' }))
    const list = await screen.findByRole('list', { name: 'Connections' })
    // Calendar and telephony connections do not bring leads in, so they are not here.
    expect(within(list).getAllByRole('listitem')).toHaveLength(5)
    expect(within(list).queryByText('Google Calendar')).not.toBeInTheDocument()
    const facebook = within(list).getByText('Facebook Ads').closest('li') as HTMLElement
    expect(facebook).toHaveTextContent('Error')
    expect(facebook).toHaveTextContent(/Last synced/)
  })
})

describe('opening a source', () => {
  beforeEach(() => signIn('user_010'))

  it('links the name of each source to its own page', async () => {
    const user = userEvent.setup()
    renderWithStore(<LeadSourcesPage />)
    await find(user, 'Zillow')
    expect(within(table()).getByRole('link', { name: 'Zillow' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lead-sources/source_zillow',
    )
  })
})

describe('adding a source', () => {
  beforeEach(() => signIn('user_010'))

  async function openAdd() {
    const user = userEvent.setup()
    const view = renderWithStore(<LeadSourcesPage />)
    await user.click(screen.getByRole('button', { name: 'Add source' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a source' })
    return { user, dialog, ...view }
  }

  it('asks for a name and a kind', async () => {
    const { user, dialog } = await openAdd()
    await user.click(within(dialog).getByRole('button', { name: 'Add source' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Choose a kind').length).toBeGreaterThan(1)
  })

  it('does not accept the name of a source that exists, in any case', async () => {
    const { user, dialog } = await openAdd()
    await user.type(within(dialog).getByLabelText('Source name'), 'zillow')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Kind' }), 'Event')
    await user.click(within(dialog).getByRole('button', { name: 'Add source' }))
    expect(await within(dialog).findByText('Another source already has this name')).toBeInTheDocument()
  })

  it('adds a source of the organization’s own, marked as theirs and with no leads yet', async () => {
    const { user, dialog, store } = await openAdd()
    await user.type(within(dialog).getByLabelText('Source name'), 'Home show booth')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Kind' }), 'Event')
    await user.click(within(dialog).getByRole('button', { name: 'Add source' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(store.getState().teamAdminLeads.sources.at(-1)).toMatchObject({
      name: 'Home show booth',
      tenantId: 'tenant_001',
      verticals: ['MORTGAGE'],
      isSystem: false,
    })
    expect(card('Sources taking leads')).toHaveTextContent('22')
    expect(await find(userEvent.setup(), 'Home show booth')).toHaveTextContent('Yours')
  })
})

describe('LeadSourcesPage for a Realtor Team Admin', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/lead-sources'
    signIn('user_020')
  })

  it('lists the Realtor sources, and shows a disconnected connection as a problem', async () => {
    const user = userEvent.setup()
    renderWithStore(<LeadSourcesPage />)
    expect(within(table()).getByText('Redfin')).toBeInTheDocument()
    expect(within(table()).queryByText('LendingTree')).not.toBeInTheDocument()
    expect(card('Connection problems')).toHaveTextContent('1')
    await user.click(screen.getByRole('tab', { name: 'Connections' }))
    expect(await screen.findByText('Disconnected')).toBeInTheDocument()
  })
})

describe('permissions and loading', () => {
  it('shows On or Off, not switches, and no Add source, to a role without the permission', async () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<LeadSourcesPage />)
    expect(screen.queryByRole('button', { name: 'Add source' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(await find(userEvent.setup(), 'Zillow')).toHaveTextContent('On')
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<LeadSourcesPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Lead Sources' })).not.toBeInTheDocument()
  })
})
