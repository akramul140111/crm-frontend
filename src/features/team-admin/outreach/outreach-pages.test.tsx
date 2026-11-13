import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CampaignsScreen,
  CommunicationSettingsScreen,
  ConsentDncScreen,
  SequencesScreen,
  TemplatesScreen,
} from '@/features/team-admin/outreach/outreach-pages'
import {
  pathHolder,
  pushMock,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'

const search = vi.hoisted(() => ({ current: '' }))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder, pushMock } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push: pushMock }),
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

const mortgage = (page: string, query = '') => {
  pathHolder.current = `/team-admin/mortgage/${page}`
  search.current = query
  signIn('user_010')
}
const realtor = (page: string, query = '') => {
  pathHolder.current = `/team-admin/realtor/${page}`
  search.current = query
  signIn('user_020')
}
/** A role with none of the permissions the pages ask for. */
const readOnly = () => signIn('user_010', { roleId: 'role_without_any_permission' })
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const crumbs = () => document.querySelector('[data-slot="page-header"]') as HTMLElement
const switcher = (name: string) => screen.getByRole('navigation', { name })
const bodyRows = (name: string) => within(screen.getByRole('table', { name })).getAllByRole('row').slice(1)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Templates', () => {
  it('lists the CRM’s templates under Outreach & Compliance', () => {
    mortgage('templates')
    renderWithStore(<TemplatesScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Templates & Snippets' })).toBeInTheDocument()
    expect(within(crumbs()).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(within(crumbs()).queryByText('Super Admin')).not.toBeInTheDocument()
    expect(card('Total templates')).toHaveTextContent(String(mortgageCommunication.templates.length))
    expect(screen.queryByText('Realtor welcome text')).not.toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Templates of the Mortgage CRM' })).toBeInTheDocument()
  })

  it('finds a template by searching', async () => {
    const user = userEvent.setup()
    mortgage('templates')
    renderWithStore(<TemplatesScreen />)
    await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'welcome text')
    expect(screen.getByText('Mortgage welcome text')).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own templates', () => {
    realtor('templates')
    renderWithStore(<TemplatesScreen />)
    expect(card('Total templates')).toHaveTextContent(String(realtorCommunication.templates.length))
    expect(screen.getByRole('table', { name: 'Templates of the Realtor CRM' })).toBeInTheDocument()
    expect(screen.queryByText('Mortgage welcome text')).not.toBeInTheDocument()
  })

  it('lets the Team Admin make a template, and checks the variables', async () => {
    const user = userEvent.setup()
    mortgage('templates')
    renderWithStore(<TemplatesScreen />)
    await user.click(screen.getByRole('button', { name: 'New template' }))
    const dialog = await screen.findByRole('dialog', { name: 'New template' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Thanks for applying')
    await pick(user, within(dialog).getByRole('combobox', { name: 'Category' }), 'Nurture')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Text message' }), {
      target: { value: 'Hi {{nickname}}, thanks!' },
    })
    await user.click(within(dialog).getByRole('button', { name: 'Create template' }))
    expect(await within(dialog).findByText(/Unknown variable: \{\{nickname\}\}/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Text message' }), {
      target: { value: 'Hi {{firstName}}, thanks for applying with us!' },
    })
    await user.click(within(dialog).getByRole('button', { name: 'Create template' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(card('Total templates')).toHaveTextContent(String(mortgageCommunication.templates.length + 1))
  })

  it('lets a role without the permissions preview a template but not change it', async () => {
    const user = userEvent.setup()
    mortgage('templates')
    readOnly()
    renderWithStore(<TemplatesScreen />)
    expect(screen.queryByRole('button', { name: 'New template' })).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /^Actions for/ })[0])
    expect(await screen.findByRole('menuitem', { name: 'Preview' })).toBeInTheDocument()
    for (const name of ['Edit', 'Duplicate', 'Archive', 'Delete']) {
      expect(screen.queryByRole('menuitem', { name })).not.toBeInTheDocument()
    }
  })

  it('shows a skeleton while the session loads', () => {
    sessionHolder.current = {}
    renderWithStore(<TemplatesScreen />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})

describe('Follow-Up Sequences', () => {
  it('lists the CRM’s sequences, with the switch to the post-closing playbook', () => {
    mortgage('follow-up-sequences')
    renderWithStore(<SequencesScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Follow-Up Sequences' })).toBeInTheDocument()
    expect(within(crumbs()).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(screen.getByText('New mortgage lead - 7 day multi-touch')).toBeInTheDocument()
    const nav = switcher('Follow-up views')
    expect(within(nav).getByRole('link', { name: 'Sequences' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Post-closing follow-up' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/follow-up-sequences?view=post-closing',
    )
  })

  it('opens the post-closing follow-ups of this organization only', () => {
    mortgage('follow-up-sequences', 'view=post-closing')
    renderWithStore(<SequencesScreen />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Post-Closing & Long-Term Follow-Up' }),
    ).toBeInTheDocument()
    expect(within(crumbs()).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(screen.getAllByText('Robert Kowalski').length).toBeGreaterThan(0)
    expect(screen.queryByText('George Alvarez')).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own sequences and follow-ups', () => {
    realtor('follow-up-sequences')
    const { unmount } = renderWithStore(<SequencesScreen />)
    expect(screen.getByText('New buyer lead - speed to lead')).toBeInTheDocument()
    unmount()
    search.current = 'view=post-closing'
    renderWithStore(<SequencesScreen />)
    expect(screen.getAllByText('George Alvarez').length).toBeGreaterThan(0)
  })

  it('lets the Team Admin start a sequence, and hides it from a role without the permission', () => {
    mortgage('follow-up-sequences')
    const { unmount } = renderWithStore(<SequencesScreen />)
    expect(screen.getByRole('button', { name: 'New sequence' })).toBeInTheDocument()
    unmount()
    readOnly()
    renderWithStore(<SequencesScreen />)
    expect(screen.queryByRole('button', { name: 'New sequence' })).not.toBeInTheDocument()
  })

  it('hides adding and changing post-closing follow-ups from a role without the permission', () => {
    mortgage('follow-up-sequences', 'view=post-closing')
    readOnly()
    renderWithStore(<SequencesScreen />)
    expect(screen.queryByRole('button', { name: 'Add follow-up' })).not.toBeInTheDocument()
  })
})

describe('Campaigns', () => {
  it('lists the CRM’s campaigns, with the switch to SMS keywords', () => {
    mortgage('campaigns')
    renderWithStore(<CampaignsScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Drip & Nurture Campaigns' })).toBeInTheDocument()
    expect(within(crumbs()).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(screen.getByText('Rate watch - past leads')).toBeInTheDocument()
    expect(within(switcher('Campaign views')).getByRole('link', { name: 'SMS keywords' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/campaigns?view=keywords',
    )
    expect(screen.getByRole('button', { name: 'New campaign' })).toBeInTheDocument()
  })

  it('hides creating a campaign from a role without the permission', () => {
    mortgage('campaigns')
    readOnly()
    renderWithStore(<CampaignsScreen />)
    expect(screen.queryByRole('button', { name: 'New campaign' })).not.toBeInTheDocument()
  })

  it('shows the keywords of the organization, with the short code and the campaign', () => {
    realtor('campaigns', 'view=keywords')
    renderWithStore(<CampaignsScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'SMS keywords' })).toBeInTheDocument()
    expect(card('Keywords')).toHaveTextContent('2')
    const rows = bodyRows('SMS keywords')
    expect(rows).toHaveLength(2)
    const home = rows.find((r) => r.textContent?.includes('HOME')) as HTMLElement
    expect(home).toHaveTextContent('Text to 55501')
    expect(home).toHaveTextContent('home value alerts')
    expect(home).toHaveTextContent('Active')
  })

  it('searches and filters the keywords, and says when there are none', async () => {
    const user = userEvent.setup()
    realtor('campaigns', 'view=keywords')
    const { unmount } = renderWithStore(<CampaignsScreen />)
    await user.type(screen.getByRole('searchbox', { name: 'Search keywords' }), 'openhouse')
    expect(bodyRows('SMS keywords')).toHaveLength(1)
    await user.clear(screen.getByRole('searchbox', { name: 'Search keywords' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search keywords' }), 'zzzz')
    expect(screen.getByText('No keywords match')).toBeInTheDocument()
    unmount()
    mortgage('campaigns', 'view=keywords')
    signIn('user_030')
    renderWithStore(<CampaignsScreen />)
    expect(screen.getByText('No keywords yet')).toBeInTheDocument()
  })
})

describe('Consent & DNC', () => {
  it('shows this organization’s contacts and do-not-call entries, under Outreach & Compliance', () => {
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Consent Management' })).toBeInTheDocument()
    expect(within(crumbs()).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(card('Contacts')).toHaveTextContent('5')
    expect(screen.getByText('Michael Turner')).toBeInTheDocument()
    expect(screen.queryByText('Chloe Martin')).not.toBeInTheDocument()
  })

  it('lets the Team Admin read consent but not record it or ask for it', async () => {
    const user = userEvent.setup()
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    await user.click(screen.getAllByRole('button', { name: /^Actions for/ })[0])
    expect(await screen.findByRole('menuitem', { name: 'View details and history' })).toBeInTheDocument()
    for (const name of ['Record consent', 'Withdraw consent', 'Ask permission']) {
      expect(screen.queryByRole('menuitem', { name })).not.toBeInTheDocument()
    }
  })

  it('lets the Team Admin add a contact to the internal do-not-call list', async () => {
    const user = userEvent.setup()
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    await user.click(screen.getByRole('tab', { name: 'Do-not-contact lists' }))
    expect(await screen.findByRole('button', { name: 'Add to internal list' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Do-not-call entries' })).toHaveTextContent('Grace Liu')
  })

  it('hides the do-not-call changes from a role without the permission', async () => {
    const user = userEvent.setup()
    mortgage('consent-dnc')
    readOnly()
    renderWithStore(<ConsentDncScreen />)
    await user.click(screen.getByRole('tab', { name: 'Do-not-contact lists' }))
    expect(screen.queryByRole('button', { name: 'Add to internal list' })).not.toBeInTheDocument()
  })

  it('opens the consent vault, with every documented field of a consent event', () => {
    mortgage('consent-dnc', 'view=vault')
    renderWithStore(<ConsentDncScreen />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Consent vault & compliance records' }),
    ).toBeInTheDocument()
    expect(screen.getByText('The vault is never edited')).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Consent vault' })
    for (const header of ['Contact', 'Channel', 'Status', 'Captured', 'Disclosure']) {
      expect(within(table).getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument()
    }
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    expect(card('Consent events')).toHaveTextContent(/\d+/)
  })

  it('filters the vault, and keeps another organization’s events out', async () => {
    const user = userEvent.setup()
    mortgage('consent-dnc', 'view=vault')
    renderWithStore(<ConsentDncScreen />)
    const total = Number(card('Consent events').textContent?.match(/\d+/)?.[0])
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Granted')
    const granted = Number(
      screen.getByText(/^Showing 1 to \d+ of \d+ events$/).textContent?.match(/of (\d+)/)?.[1],
    )
    expect(granted).toBeLessThanOrEqual(total)
    expect(granted).toBeGreaterThan(0)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await user.type(screen.getByRole('searchbox', { name: 'Search the consent vault' }), 'zzzz')
    expect(screen.getByText('No events match')).toBeInTheDocument()
  })

  it('shows the disclosure versions, the release requests and the bulk scrubs', async () => {
    const user = userEvent.setup()
    mortgage('consent-dnc', 'view=vault')
    renderWithStore(<ConsentDncScreen />)
    await user.click(screen.getByRole('tab', { name: 'Disclosure versions' }))
    expect(
      within(await screen.findByRole('list', { name: 'Disclosure versions' })).getAllByRole('listitem')
        .length,
    ).toBeGreaterThan(0)
    await user.click(screen.getByRole('tab', { name: 'Release requests' }))
    const releases = await screen.findByRole('table', { name: 'Do-not-call release requests' })
    expect(releases).toHaveTextContent('Client emailed asking for calls again')
    expect(releases).toHaveTextContent('Rejected')
    await user.click(screen.getByRole('tab', { name: 'Bulk scrubs' }))
    const scrubs = await screen.findByRole('table', { name: 'Bulk scrub jobs' })
    expect(scrubs).toHaveTextContent('Federal, State, Internal')
    expect(scrubs).toHaveTextContent('120')
  })

  it('shows the Realtor CRM its own contacts and a state do-not-call entry', async () => {
    const user = userEvent.setup()
    realtor('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    expect(card('Contacts')).toHaveTextContent('7')
    await user.click(screen.getByRole('tab', { name: 'Do-not-contact lists' }))
    expect(await screen.findByRole('table', { name: 'Do-not-call entries' })).toHaveTextContent('Carl Jensen')
  })
})

describe('Communication Settings', () => {
  it('shows the organization’s call window and frequency caps, under Outreach & Compliance', () => {
    mortgage('communication-settings')
    renderWithStore(<CommunicationSettingsScreen />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Call windows & frequency caps' }),
    ).toBeInTheDocument()
    expect(within(crumbs()).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(card('Call window')).toHaveTextContent('08:00 - 20:00')
    expect(card('Call window')).toHaveTextContent('Every day')
    expect(card('Texts per contact')).toHaveTextContent('5 a week')
    const form = screen.getByRole('form', { name: 'Call window and caps' })
    expect(within(form).getByRole('textbox', { name: 'Opens at' })).toHaveValue('08:00')
    expect(within(form).getByRole('spinbutton', { name: 'Texts a week' })).toHaveValue(5)
    expect(within(form).getByRole('spinbutton', { name: 'AI calls a month' })).toHaveValue(2)
  })

  it('shows another organization its own rules', () => {
    signIn('user_030')
    pathHolder.current = '/team-admin/mortgage/communication-settings'
    renderWithStore(<CommunicationSettingsScreen />)
    expect(card('Call window')).toHaveTextContent('09:00 - 20:00')
    expect(card('Call window')).toHaveTextContent('Weekdays only')
    expect(card('Texts per contact')).toHaveTextContent('3 a week')
  })

  it('shows each contact on their own clock, and against the caps', () => {
    mortgage('communication-settings')
    renderWithStore(<CommunicationSettingsScreen />)
    const rows = bodyRows('Contacts and the call window')
    expect(rows).toHaveLength(5)
    expect(rows[0]).toHaveTextContent(/\d{2}:\d{2}/)
    expect(rows[0]).toHaveTextContent(/Can be reached now|Outside the window|Weekend/)
    expect(rows[0]).toHaveTextContent(/\d of 5/)
    expect(card('Reachable now')).toHaveTextContent(/\d of 5/)
  })

  it('saves new rules and says who saved them', async () => {
    const user = userEvent.setup()
    mortgage('communication-settings')
    const { store } = renderWithStore(<CommunicationSettingsScreen />)
    const form = screen.getByRole('form', { name: 'Call window and caps' })
    const start = within(form).getByRole('textbox', { name: 'Opens at' })
    await user.clear(start)
    await user.type(start, '09:30')
    const sms = within(form).getByRole('spinbutton', { name: 'Texts a week' })
    await user.clear(sms)
    await user.type(sms, '3')
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument()
    await user.click(within(form).getByRole('button', { name: 'Save rules' }))
    await waitFor(() =>
      expect(
        store.getState().teamAdminCallRules.rules.find((r) => r.tenantId === 'tenant_001'),
      ).toMatchObject({
        callWindow: { start: '09:30', end: '20:00' },
        frequencyCaps: { smsPerContactPerWeek: 3, emailPerContactPerWeek: 4 },
        updatedByUserId: 'user_010',
      }),
    )
    expect(card('Call window')).toHaveTextContent('09:30 - 20:00')
    expect(card('Texts per contact')).toHaveTextContent('3 a week')
    expect(
      store.getState().teamAdminCallRules.rules.find((r) => r.tenantId === 'tenant_002')?.callWindow.start,
    ).toBe('08:00')
  })

  it('refuses a window that ends before it starts, and a cap that is not a number', async () => {
    const user = userEvent.setup()
    mortgage('communication-settings')
    const { store } = renderWithStore(<CommunicationSettingsScreen />)
    const form = screen.getByRole('form', { name: 'Call window and caps' })
    const end = within(form).getByRole('textbox', { name: 'Closes at' })
    await user.clear(end)
    await user.type(end, '07:00')
    const email = within(form).getByRole('spinbutton', { name: 'Emails a week' })
    await user.clear(email)
    await user.click(within(form).getByRole('button', { name: 'Save rules' }))
    expect(await within(form).findByText('The window must end after it starts')).toBeInTheDocument()
    expect(within(form).getByText(/Use 1 or more/)).toBeInTheDocument()
    expect(
      store.getState().teamAdminCallRules.rules.find((r) => r.tenantId === 'tenant_001')?.callWindow.end,
    ).toBe('20:00')
  })

  it('discards changes', async () => {
    const user = userEvent.setup()
    mortgage('communication-settings')
    renderWithStore(<CommunicationSettingsScreen />)
    const form = screen.getByRole('form', { name: 'Call window and caps' })
    const start = within(form).getByRole('textbox', { name: 'Opens at' })
    await user.clear(start)
    await user.type(start, '10:00')
    await user.click(within(form).getByRole('button', { name: 'Discard changes' }))
    expect(within(form).getByRole('textbox', { name: 'Opens at' })).toHaveValue('08:00')
  })

  it('lets a role without the permission read the rules but not change them', () => {
    mortgage('communication-settings')
    readOnly()
    renderWithStore(<CommunicationSettingsScreen />)
    expect(screen.getByText('Your role can read these rules but not change them.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save rules' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Opens at' })).toBeDisabled()
  })

  it('opens the sender and preferences of the CRM, with no link to a page the Team Admin does not have', () => {
    mortgage('communication-settings', 'view=preferences')
    renderWithStore(<CommunicationSettingsScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Communication Settings' })).toBeInTheDocument()
    expect(screen.getByText('Sender identity')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Call Routing' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeEnabled()
  })

  it('keeps the sender and preferences read only for a role without the permission', () => {
    mortgage('communication-settings', 'view=preferences')
    readOnly()
    renderWithStore(<CommunicationSettingsScreen />)
    expect(screen.getByText('Your role can read these settings but not change them.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled()
  })
})

describe('Campaign details open on their own page', () => {
  it('links each campaign’s name to its page, in the CRM it is in', () => {
    mortgage('campaigns')
    renderWithStore(<CampaignsScreen />)
    expect(screen.getByRole('link', { name: 'Rate watch - past leads' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/campaigns/mtg_cmp_01',
    )
  })

  it('links the Realtor campaigns to the Realtor routes', () => {
    realtor('campaigns')
    renderWithStore(<CampaignsScreen />)
    expect(screen.getByRole('link', { name: 'Monthly market update' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/campaigns/rlt_cmp_01',
    )
  })

  it('goes to the page from View details, and does not open a side sheet', async () => {
    const user = userEvent.setup()
    mortgage('campaigns')
    renderWithStore(<CampaignsScreen />)
    await user.click(screen.getByRole('button', { name: 'Actions for Rate watch - past leads' }))
    await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
    expect(pushMock).toHaveBeenCalledWith('/team-admin/mortgage/campaigns/mtg_cmp_01')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('still offers a role that may only read the way to the page', async () => {
    const user = userEvent.setup()
    mortgage('campaigns')
    readOnly()
    renderWithStore(<CampaignsScreen />)
    await user.click(screen.getByRole('button', { name: 'Actions for Rate watch - past leads' }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
  })
})

describe('Consent by channel', () => {
  const channelCard = (channel: 'sms' | 'email' | 'voicemail') =>
    document.querySelector(`[data-slot="consent-channel-card"][data-channel="${channel}"]`) as HTMLElement

  it('shows how many granted SMS, email and voicemail consent, of all the contacts', () => {
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    const cards = screen.getByRole('region', { name: 'Consent by channel' })
    expect(
      within(cards)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(['SMS consent', 'Email consent', 'Voicemail consent'])
    expect(channelCard('sms')).toHaveTextContent('4of 5 contacts · 80%')
    expect(channelCard('email')).toHaveTextContent('5of 5 contacts · 100%')
    expect(channelCard('voicemail')).toHaveTextContent('3of 5 contacts · 60%')
  })

  it('shows the other states of each channel, so a number is not all there is', () => {
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    expect(channelCard('sms')).toHaveTextContent('Withdrawn 1')
    expect(channelCard('voicemail')).toHaveTextContent('No record 2')
    expect(
      within(channelCard('voicemail')).getByRole('img', {
        name: 'Voicemail consent: 3 granted, 0 withdrawn, 0 expired, 0 requested, 2 no record',
      }),
    ).toBeInTheDocument()
  })

  it('counts the Realtor organization’s contacts, with its open requests', () => {
    realtor('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    expect(channelCard('sms')).toHaveTextContent('6of 7 contacts · 86%')
    expect(channelCard('voicemail')).toHaveTextContent('3of 7 contacts · 43%')
    expect(channelCard('voicemail')).toHaveTextContent('Requested 2')
  })

  it('links each card to the list of its channel', () => {
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    expect(screen.getByRole('link', { name: 'View SMS consent list' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/consent-dnc/sms',
    )
    expect(screen.getByRole('link', { name: 'View Email consent list' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/consent-dnc/email',
    )
    expect(screen.getByRole('link', { name: 'View Voicemail consent list' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/consent-dnc/voicemail',
    )
  })

  it('keeps the tables below, unchanged', () => {
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    expect(screen.getByRole('tab', { name: 'Requests' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: /Consent by contact/ })).toBeInTheDocument()
  })
})

describe('The Requests tab: View details', () => {
  const openRequests = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('tab', { name: 'Requests' }))
    return screen.findByRole('table', { name: 'Permission requests' })
  }

  it('is in the action column of every request, answered ones too', async () => {
    const user = userEvent.setup()
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    const table = await openRequests(user)
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(1)
    await user.click(within(rows[0]).getByRole('button', { name: /^Actions for/ }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Mark as answered/ })).not.toBeInTheDocument()
  })

  it('opens the request in a dialog: who, what was asked, how each channel stands, and the history', async () => {
    const user = userEvent.setup()
    mortgage('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    const table = await openRequests(user)
    await user.click(within(table).getByRole('button', { name: /^Actions for/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
    const dialog = await screen.findByRole('dialog', { name: /Permission request to Priya Nair/ })
    expect(dialog).toHaveTextContent('Answered')
    expect(dialog).toHaveTextContent('mtg_cr_04')
    expect(within(dialog).getByText('Where each channel stands now')).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Calls')
    expect(dialog).toHaveTextContent('Call recording')
    expect(dialog).toHaveTextContent('nothing is sent to the contact')
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: /Permission request/ })).not.toBeInTheDocument()
  })

  it('gives a Team Admin only View details on an open request: answering one needs permission to write to contacts', async () => {
    const user = userEvent.setup()
    realtor('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    const table = await openRequests(user)
    const open = within(table)
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('Requested'))!
    await user.click(within(open).getByRole('button', { name: /^Actions for/ }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Mark as answered/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Let it expire' })).not.toBeInTheDocument()
  })

  it('keeps the answer and expire actions, beside View details, for a role that may write to contacts', async () => {
    const user = userEvent.setup()
    realtor('consent-dnc')
    signIn('user_020', { roleId: 'role_super_admin' })
    renderWithStore(<ConsentDncScreen />)
    const table = await openRequests(user)
    const open = within(table)
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('Requested'))!
    await user.click(within(open).getByRole('button', { name: /^Actions for/ }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Mark as answered/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Let it expire' })).toBeInTheDocument()
  })

  it('shows an expired request as expired, with no answer', async () => {
    const user = userEvent.setup()
    realtor('consent-dnc')
    renderWithStore(<ConsentDncScreen />)
    const table = await openRequests(user)
    const expired = within(table)
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('Expired'))!
    await user.click(within(expired).getByRole('button', { name: /^Actions for/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
    const dialog = await screen.findByRole('dialog', { name: /Permission request/ })
    expect(dialog).toHaveTextContent('Expired')
    expect(dialog).toHaveTextContent('Not answered')
  })
})
