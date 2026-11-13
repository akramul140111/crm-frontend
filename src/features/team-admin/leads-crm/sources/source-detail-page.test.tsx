import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SourceDetailPage } from '@/features/team-admin/leads-crm/sources/source-detail-page'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

/** The query string of the page, such as 'tab=connection'. */
const search = vi.hoisted(() => ({ current: '' }))

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current, useSearchParams: () => new URLSearchParams(search.current) }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  search.current = ''
  signIn('user_010')
})

const open = (id: string) => renderWithStore(<SourceDetailPage sourceId={id} />)
const section = (name: string) => screen.getByRole('region', { name })
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
const hero = () => document.querySelector('[data-slot="source-hero"]') as HTMLElement
const kpis = () => within(hero()).getByLabelText('How the source has done')

describe('the top of a lead source', () => {
  it('says what the source is, how it is connected and whether it is taking leads', () => {
    open('source_zillow')
    expect(screen.getByRole('heading', { level: 1, name: 'Zillow' })).toBeInTheDocument()
    expect(hero()).toHaveTextContent('API intake')
    expect(hero()).toHaveTextContent('Connected')
    expect(hero()).toHaveTextContent('Taking leads')
    expect(hero()).toHaveTextContent('Built in to the platform')
    expect(hero()).toHaveTextContent('through the connection to it')
  })

  it('shows how its leads have done', () => {
    open('source_zillow')
    expect(kpis()).toHaveTextContent('Leads')
    expect(kpis()).toHaveTextContent('100%')
    expect(kpis()).toHaveTextContent('$360,000')
    expect(kpis()).toHaveTextContent('Last lead')
  })

  it('has breadcrumbs and a way back', () => {
    open('source_zillow')
    expect(within(hero()).getByRole('link', { name: 'Back to Lead Sources' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lead-sources',
    )
    expect(
      within(screen.getByRole('navigation', { name: 'breadcrumb' })).getByRole('link', {
        name: 'Lead Sources',
      }),
    ).toHaveAttribute('href', '/team-admin/mortgage/lead-sources')
  })

  it('turns the source off and on with the switch', async () => {
    const user = userEvent.setup()
    const { store } = open('source_zillow')
    const sw = screen.getByRole('switch', { name: 'Zillow takes leads' })
    await user.click(sw)
    expect(store.getState().teamAdminLeads.switchedOff).toEqual([
      { tenantId: 'tenant_001', sourceId: 'source_zillow' },
    ])
    expect(hero()).toHaveTextContent('Off')
    await user.click(sw)
    expect(store.getState().teamAdminLeads.switchedOff).toEqual([])
  })

  it('has no switch for a role that cannot update leads', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('source_zillow')
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })
})

describe('the tabs', () => {
  it('has Overview, Connection, Sync history and Leads for a connected service, starting on Overview', () => {
    open('source_zillow')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Overview',
      'Connection',
      'Sync history',
      'Leads',
    ])
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })

  it('has only Overview and Leads for a built-in source', () => {
    open('source_website')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Overview', 'Leads'])
  })

  it('opens the tab a link asks for, and the overview for one the source does not have', () => {
    search.current = 'tab=connection'
    const { unmount } = open('source_zillow')
    expect(screen.getByRole('tab', { name: 'Connection' })).toHaveAttribute('aria-selected', 'true')
    unmount()
    search.current = 'tab=connection'
    open('source_website')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('the overview', () => {
  it('explains how leads arrive and lists the facts of the source', () => {
    open('source_zillow')
    const s = section('How leads arrive')
    expect(s).toHaveTextContent('Zillow')
    expect(s).toHaveTextContent('API connection')
    expect(s).toHaveTextContent('Connected')
  })

  it('explains in words how a built-in source brings leads in', () => {
    const { unmount } = open('source_sms_keyword')
    expect(section('How leads arrive')).toHaveTextContent('texts a keyword')
    unmount()
    open('source_website')
    expect(section('How leads arrive')).toHaveTextContent('forms on your website')
  })

  it('shows where the leads stand, by status', () => {
    open('source_referral_partner')
    const list = within(section('Where its leads stand')).getByRole('list', { name: 'Leads by status' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  })

  it('says so when no lead has come from the source', () => {
    open('source_credit_karma')
    expect(section('Where its leads stand')).toHaveTextContent('No lead has come from this source yet.')
    expect(section('Newest leads')).toHaveTextContent('No lead has come from this source yet.')
  })

  it('lists its newest leads, each linked to its page', () => {
    open('source_zillow')
    const link = within(section('Newest leads')).getByRole('link', { name: /.+/ })
    expect(link.getAttribute('href')).toMatch(/^\/team-admin\/mortgage\/leads\/lead_/)
  })
})

describe('the connection', () => {
  it('shows the account, the credential masked, who connected it and when', () => {
    open('source_zillow')
    tab('Connection')
    const s = section('Connection')
    expect(s).toHaveTextContent('Connected')
    expect(s).toHaveTextContent('vault://…/zillow')
    expect(s).not.toHaveTextContent('vault://mock/tenant_001/zillow')
    expect(s).toHaveTextContent('No key on record')
    expect(s).toHaveTextContent('Emily Carter')
    expect(s).toHaveTextContent('Last sync')
    expect(s).toHaveTextContent('never kept here')
  })

  it('lists the steps to connect, with the ones the connection shows as done', () => {
    open('source_zillow')
    tab('Connection')
    const steps = within(section('How to connect')).getByRole('list', { name: 'Steps to connect' })
    const items = within(steps).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[0]).toHaveTextContent('Get your access in Zillow')
    expect(items[0]).toHaveTextContent('(done)')
    expect(items[3]).toHaveTextContent('Keep the source on')
  })

  it('says a connection that stopped needs to be reconnected, with the error', () => {
    open('source_facebook_ads')
    tab('Connection')
    expect(screen.getByText(/OAuth token expired - reconnect required/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reconnect' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Disconnect' })).not.toBeInTheDocument()
  })

  it('says a service that is not connected is not, and offers Connect', () => {
    open('source_credit_karma')
    tab('Connection')
    expect(screen.getByText(/Credit Karma is not connected/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Connect' })).toBeInTheDocument()
  })

  it('offers no connect, reconnect or disconnect to a role that cannot update leads', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('source_facebook_ads')
    tab('Connection')
    expect(screen.queryByRole('button', { name: /Connect|Reconnect|Disconnect/ })).not.toBeInTheDocument()
  })
})

describe('connecting, reconnecting and disconnecting', () => {
  it('connects a service with an account and a key, and keeps only the last four characters', async () => {
    const user = userEvent.setup()
    const { store } = open('source_credit_karma')
    tab('Connection')
    await user.click(screen.getByRole('button', { name: 'Connect' }))
    const dialog = await screen.findByRole('dialog', { name: 'Connect Credit Karma' })
    await user.type(within(dialog).getByLabelText('Account name'), 'Main account')
    await user.type(within(dialog).getByLabelText('API key'), 'ck_secret_9876')
    await user.click(within(dialog).getByRole('button', { name: 'Connect' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const c = store
      .getState()
      .teamAdminLeads.connections.find((x) => x.integrationId === 'integration_credit_karma')
    expect(c).toMatchObject({ status: 'CONNECTED', keyHint: '9876', connectedByUserId: 'user_010' })
    expect(JSON.stringify(store.getState())).not.toContain('ck_secret_9876')
    expect(section('Connection')).toHaveTextContent('•••• •••• 9876')
    expect(section('Connection')).toHaveTextContent('Main account')
    expect(hero()).toHaveTextContent('Connected')
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({
      action: 'INTEGRATION_CONNECTED',
      entityType: 'INTEGRATION_CONFIGURATION',
    })
  })

  it('asks for the account and for a key of at least eight characters', async () => {
    const user = userEvent.setup()
    const { store } = open('source_credit_karma')
    tab('Connection')
    await user.click(screen.getByRole('button', { name: 'Connect' }))
    const dialog = await screen.findByRole('dialog', { name: 'Connect Credit Karma' })
    await user.click(within(dialog).getByRole('button', { name: 'Connect' }))
    expect(await within(dialog).findByText('Enter the account name')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Account name'), 'A')
    await user.type(within(dialog).getByLabelText('API key'), 'short')
    await user.click(within(dialog).getByRole('button', { name: 'Connect' }))
    expect(await within(dialog).findByText('Enter the API key (at least 8 characters)')).toBeInTheDocument()
    expect(
      store.getState().teamAdminLeads.connections.some((x) => x.integrationId === 'integration_credit_karma'),
    ).toBe(false)
  })

  it('asks only for the account when the service connects by export and import', async () => {
    const user = userEvent.setup()
    const { store } = open('source_los_import')
    tab('Connection')
    await user.click(screen.getByRole('button', { name: 'Connect' }))
    const dialog = await screen.findByRole('dialog', { name: 'Connect Encompass' })
    expect(within(dialog).queryByLabelText('API key')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Account name'), 'LOS account')
    await user.click(within(dialog).getByRole('button', { name: 'Connect' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
      store.getState().teamAdminLeads.connections.find((x) => x.integrationId === 'integration_encompass'),
    ).toMatchObject({ status: 'CONNECTED', keyHint: null })
  })

  it('does not show the key as typed', async () => {
    const user = userEvent.setup()
    open('source_credit_karma')
    tab('Connection')
    await user.click(screen.getByRole('button', { name: 'Connect' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('API key')).toHaveAttribute('type', 'password')
  })

  it('reconnects a connection that stopped, and clears the error', async () => {
    const user = userEvent.setup()
    const { store } = open('source_facebook_ads')
    tab('Connection')
    await user.click(screen.getByRole('button', { name: 'Reconnect' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reconnect Facebook Ads' })
    await user.type(within(dialog).getByLabelText('Account name'), 'Ads account')
    await user.type(within(dialog).getByLabelText('API key'), 'fb_key_abcd5678')
    await user.click(within(dialog).getByRole('button', { name: 'Reconnect' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const c = store
      .getState()
      .teamAdminLeads.connections.find((x) => x.integrationId === 'integration_facebook_ads')
    expect(c).toMatchObject({ status: 'CONNECTED', lastError: null })
    expect(screen.queryByText(/OAuth token expired/)).not.toBeInTheDocument()
    expect(store.getState().teamAdminReports.audit.at(-1)?.action).toBe('INTEGRATION_RECONNECTED')
  })

  it('disconnects after a confirmation, and can be connected again', async () => {
    const user = userEvent.setup()
    const { store } = open('source_zillow')
    tab('Connection')
    await user.click(screen.getByRole('button', { name: 'Disconnect' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveTextContent('Disconnect Zillow?')
    await user.click(within(confirm).getByRole('button', { name: 'Disconnect' }))
    const c = store
      .getState()
      .teamAdminLeads.connections.find((x) => x.integrationId === 'integration_zillow')
    expect(c?.status).toBe('DISCONNECTED')
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({
      action: 'INTEGRATION_DISCONNECTED',
      changes: [{ field: 'status', oldValue: 'CONNECTED', newValue: 'DISCONNECTED' }],
    })
    expect(await screen.findByRole('button', { name: 'Reconnect' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Disconnect' })).not.toBeInTheDocument()
  })

  it('does not disconnect when the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    const { store } = open('source_zillow')
    tab('Connection')
    await user.click(screen.getByRole('button', { name: 'Disconnect' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(
      store.getState().teamAdminLeads.connections.find((x) => x.integrationId === 'integration_zillow')
        ?.status,
    ).toBe('CONNECTED')
  })
})

describe('the sync history and the leads', () => {
  it('lists the runs of the connection with how many records came in and failed', () => {
    open('source_zillow')
    tab('Sync history')
    const table = within(section('Sync history')).getByRole('table', { name: 'Sync history' })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    expect(table).toHaveTextContent('2 records skipped: duplicate lead detected')
  })

  it('says a service that is not connected has no syncs', () => {
    open('source_credit_karma')
    tab('Sync history')
    expect(section('Sync history')).toHaveTextContent('Connect the service to see its syncs.')
  })

  it('lists every lead of the source', () => {
    open('source_referral_partner')
    tab('Leads')
    const table = within(section('Leads from this source')).getByRole('table', {
      name: 'Leads from this source',
    })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
  })
})

describe('a source that is not there', () => {
  it('says not found for an id that does not exist, with a way back', () => {
    open('source_does_not_exist')
    expect(screen.getByText('Lead source not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Lead Sources' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lead-sources',
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('does not show a source that serves only the other CRM', () => {
    open('source_redfin')
    expect(screen.getByText('Lead source not found')).toBeInTheDocument()
  })

  it('shows a Realtor source in the Realtor CRM', () => {
    pathHolder.current = '/team-admin/realtor/lead-sources/source_redfin'
    signIn('user_020')
    open('source_redfin')
    expect(screen.getByRole('heading', { level: 1, name: 'Redfin' })).toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open('source_zillow')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('Lead source not found')).not.toBeInTheDocument()
  })
})
