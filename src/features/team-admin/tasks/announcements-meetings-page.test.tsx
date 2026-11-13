import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { AnnouncementsMeetingsPage } from '@/features/team-admin/tasks/announcements-meetings-page'
import { selectTeamComms } from '@/redux/team-admin/team-comms-slice'

const search = vi.hoisted(() => ({ current: '' }))
vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(search.current),
    useRouter: () => ({ push: vi.fn() }),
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

const mortgage = (query = '', userId = 'user_010') => {
  pathHolder.current = '/team-admin/mortgage/announcements-meetings'
  search.current = query
  // A colleague who is not an admin: signed in under their own id and role.
  if (userId === 'user_010') signIn(userId)
  else signIn('user_010', { id: userId, roleId: 'role_loan_officer' })
}
const realtor = (query = '') => {
  pathHolder.current = '/team-admin/realtor/announcements-meetings'
  search.current = query
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const comms = (store: ReturnType<typeof renderWithStore>['store']) => selectTeamComms(store.getState())
const announcementCard = (title: string) =>
  screen.getByRole('heading', { name: title }).closest('li') as HTMLElement

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Announcements', () => {
  it('lists the organization’s announcements, newest first, with how many have acknowledged each', () => {
    mortgage()
    renderWithStore(<AnnouncementsMeetingsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Announcements' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Team communication views' })).toBeInTheDocument()
    const titles = within(screen.getByRole('list', { name: 'Announcements' }))
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent)
    expect(titles).toEqual(['Thanksgiving office hours', 'New HELOC pipeline is live'])
    expect(card('Announcements')).toHaveTextContent('2')
    expect(
      within(announcementCard('New HELOC pipeline is live')).getByText('3 of 6 acknowledged'),
    ).toBeInTheDocument()
    expect(
      within(announcementCard('Thanksgiving office hours')).getByText('1 of 6 acknowledged'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Q4 listing goals')).not.toBeInTheDocument()
  })

  it('shows who has and has not acknowledged an announcement', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AnnouncementsMeetingsPage />)
    const item = announcementCard('New HELOC pipeline is live')
    await user.click(within(item).getByRole('button', { name: 'Show who' }))
    expect(within(item).getByText('Acknowledged').nextElementSibling).toHaveTextContent(
      'Jordan Ellis, Sofia Martinez',
    )
    expect(within(item).getByText('Not yet')).toBeInTheDocument()
    await user.click(within(item).getByRole('button', { name: 'Hide who' }))
    expect(within(item).queryByText('Not yet')).not.toBeInTheDocument()
  })

  it('posts an announcement to everyone, checking the title and the words first', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(screen.getByRole('button', { name: 'New announcement' }))
    const dialog = await screen.findByRole('dialog', { name: 'New announcement' })
    await user.click(within(dialog).getByRole('button', { name: 'Post announcement' }))
    expect(await within(dialog).findByText('Enter a title')).toBeInTheDocument()
    expect(within(dialog).getByText('Write the announcement')).toBeInTheDocument()
    expect(comms(store).announcements).toHaveLength(4)

    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Holiday party')
    await user.type(within(dialog).getByRole('textbox', { name: 'Message' }), 'Friday at 6.')
    await user.click(within(dialog).getByRole('button', { name: 'Post announcement' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New announcement' })).not.toBeInTheDocument(),
    )
    expect(comms(store).announcements.at(-1)).toMatchObject({
      title: 'Holiday party',
      channelId: null,
      postedByUserId: 'user_010',
      tenantId: 'tenant_001',
    })
    const titles = within(screen.getByRole('list', { name: 'Announcements' })).getAllByRole('heading', {
      level: 2,
    })
    expect(titles[0]).toHaveTextContent('Holiday party')
    // Six active people less the poster make five who have to acknowledge it, and nobody has yet.
    expect(within(announcementCard('Holiday party')).getByText('0 of 5 acknowledged')).toBeInTheDocument()
  })

  it('posts an announcement to one chat channel only', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(screen.getByRole('button', { name: 'New announcement' }))
    const dialog = await screen.findByRole('dialog', { name: 'New announcement' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Processing only')
    await user.type(within(dialog).getByRole('textbox', { name: 'Message' }), 'Cut-off is 4 pm.')
    await pick(
      user,
      within(dialog).getByRole('combobox', { name: 'Who it is for' }),
      'processing (3 members)',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Post announcement' }))
    await waitFor(() => expect(comms(store).announcements.at(-1)?.channelId).toBe('chat_channel_002'))
    expect(within(announcementCard('Processing only')).getByText('processing')).toBeInTheDocument()
    expect(within(announcementCard('Processing only')).getByText('0 of 3 acknowledged')).toBeInTheDocument()
  })

  it('rewords an announcement, asks everyone to acknowledge again, and says it was edited', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(
      within(announcementCard('New HELOC pipeline is live')).getByRole('button', { name: 'Edit' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Edit announcement' })
    expect(within(dialog).queryByRole('combobox', { name: 'Who it is for' })).not.toBeInTheDocument()
    const body = within(dialog).getByRole('textbox', { name: 'Message' })
    await user.clear(body)
    await user.type(body, 'Use it from Monday.')
    await user.click(within(dialog).getByRole('button', { name: 'Save announcement' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit announcement' })).not.toBeInTheDocument(),
    )
    const item = announcementCard('New HELOC pipeline is live')
    expect(within(item).getByText('Use it from Monday.')).toBeInTheDocument()
    expect(within(item).getByText(/· edited/)).toBeInTheDocument()
    expect(within(item).getByText('0 of 6 acknowledged')).toBeInTheDocument()
    expect(
      comms(store).announcements.find((a) => a.id === 'announcement_001')?.acknowledgedByUserIds,
    ).toEqual([])
  })

  it('deletes an announcement after confirming', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(
      within(announcementCard('Thanksgiving office hours')).getByRole('button', { name: 'Delete' }),
    )
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this announcement?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete announcement' }))
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Thanksgiving office hours' })).not.toBeInTheDocument(),
    )
    expect(comms(store).announcements).toHaveLength(3)
  })

  it('lets a person acknowledge an announcement meant for them, once', async () => {
    const user = userEvent.setup()
    mortgage('', 'user_012')
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    expect(card('Waiting for you')).toHaveTextContent('1')
    const item = announcementCard('Thanksgiving office hours')
    expect(
      within(announcementCard('New HELOC pipeline is live')).getByText('You acknowledged this'),
    ).toBeInTheDocument()
    await user.click(within(item).getByRole('button', { name: 'Acknowledge' }))
    expect(
      comms(store).announcements.find((a) => a.id === 'announcement_002')?.acknowledgedByUserIds,
    ).toContain('user_012')
    expect(within(item).getByText('You acknowledged this')).toBeInTheDocument()
    expect(within(item).queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument()
    expect(within(item).getByText('2 of 6 acknowledged')).toBeInTheDocument()
    expect(card('Waiting for you')).toHaveTextContent('0')
  })

  it('does not offer posting, editing or deleting to someone who cannot manage the team', () => {
    mortgage('', 'user_012')
    renderWithStore(<AnnouncementsMeetingsPage />)
    expect(screen.queryByRole('button', { name: 'New announcement' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('does not ask the person who posted an announcement to acknowledge it', () => {
    mortgage()
    renderWithStore(<AnnouncementsMeetingsPage />)
    expect(card('Waiting for you')).toHaveTextContent('0')
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM only its own organization’s announcements', () => {
    realtor()
    renderWithStore(<AnnouncementsMeetingsPage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Q4 listing goals' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Thanksgiving office hours' })).not.toBeInTheDocument()
  })
})

describe('Meetings', () => {
  it('lists the organization’s meetings with their call, time and join link', () => {
    mortgage('view=meetings')
    renderWithStore(<AnnouncementsMeetingsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Meetings' })).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Meetings' })
    expect(within(table).getByText('Stuck files review')).toBeInTheDocument()
    expect(within(table).getByText(/Wed, Oct 21, 2026, 15:00 - 15:45 UTC/)).toBeInTheDocument()
    expect(within(table).getByText('Not connected')).toBeInTheDocument()
    expect(within(table).getByRole('link', { name: 'Join Stuck files review' })).toHaveAttribute(
      'href',
      'https://meet.example.com/mock/4',
    )
    expect(within(table).queryByText('Weekly sales meeting')).not.toBeInTheDocument()
  })

  it('shows the Realtor CRM its own meetings, with the Zoom account connected', () => {
    realtor('view=meetings')
    renderWithStore(<AnnouncementsMeetingsPage />)
    const table = screen.getByRole('table', { name: 'Meetings' })
    expect(within(table).getAllByText('Weekly sales meeting')).toHaveLength(2)
    expect(within(table).getAllByText('Connected')).toHaveLength(2)
    expect(card('Completed')).toHaveTextContent('1')
  })

  it('filters by status and finds a meeting by searching', async () => {
    const user = userEvent.setup()
    realtor('view=meetings')
    renderWithStore(<AnnouncementsMeetingsPage />)
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Completed')
    const table = screen.getByRole('table', { name: 'Meetings' })
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Search meetings' }), 'zzzz')
    expect(screen.getByText('No meetings match')).toBeInTheDocument()
  })

  it('schedules a meeting, checking the title, the people and the hours first', async () => {
    const user = userEvent.setup()
    mortgage('view=meetings')
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(screen.getByRole('button', { name: 'Schedule meeting' }))
    const dialog = await screen.findByRole('dialog', { name: 'Schedule a meeting' })
    await user.click(within(dialog).getByRole('button', { name: 'Schedule meeting' }))
    expect(await within(dialog).findByText('Enter a title')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose at least one attendee')).toBeInTheDocument()
    // Zoom is not connected for this organization.
    expect(within(dialog).getByText('Zoom is not connected')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Pipeline kick-off')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Sofia Martinez' }))
    const end = within(dialog).getByRole('textbox', { name: 'Ends (UTC)' })
    await user.clear(end)
    await user.type(end, '14:00')
    await user.click(within(dialog).getByRole('button', { name: 'Schedule meeting' }))
    expect(await within(dialog).findByText('The meeting must end after it starts')).toBeInTheDocument()
    expect(comms(store).meetings).toHaveLength(4)

    await user.clear(end)
    await user.type(end, '16:30')
    await user.click(within(dialog).getByRole('button', { name: 'Schedule meeting' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Schedule a meeting' })).not.toBeInTheDocument(),
    )
    expect(comms(store).meetings.at(-1)).toMatchObject({
      title: 'Pipeline kick-off',
      organizerUserId: 'user_010',
      attendeeUserIds: ['user_012'],
      provider: 'ZOOM',
      status: 'SCHEDULED',
      integrationConfigurationId: null,
      joinUrl: 'https://meet.example.com/mock/5',
    })
    expect(
      within(screen.getByRole('table', { name: 'Meetings' })).getByText('Pipeline kick-off'),
    ).toBeInTheDocument()
  })

  it('does not warn about the call provider when the organization has connected it', async () => {
    const user = userEvent.setup()
    realtor('view=meetings')
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(screen.getByRole('button', { name: 'Schedule meeting' }))
    const dialog = await screen.findByRole('dialog', { name: 'Schedule a meeting' })
    expect(within(dialog).queryByText('Zoom is not connected')).not.toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Call provider' }), 'Google Meet')
    expect(within(dialog).getByText('Google Meet is not connected')).toBeInTheDocument()
    expect(comms(store).meetings.filter((m) => m.tenantId === 'tenant_002')).toHaveLength(2)
  })

  it('edits a meeting that has not happened, keeping its join link', async () => {
    const user = userEvent.setup()
    mortgage('view=meetings')
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for Stuck files review' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit meeting' })
    const title = within(dialog).getByRole('textbox', { name: 'Title' })
    expect(title).toHaveValue('Stuck files review')
    await user.clear(title)
    await user.type(title, 'Stuck files and conditions')
    await user.click(within(dialog).getByRole('button', { name: 'Save meeting' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit meeting' })).not.toBeInTheDocument(),
    )
    expect(comms(store).meetings.find((m) => m.id === 'team_meeting_004')).toMatchObject({
      title: 'Stuck files and conditions',
      joinUrl: 'https://meet.example.com/mock/4',
    })
  })

  it('cancels a meeting, hides its join link, puts it back, and marks it completed', async () => {
    const user = userEvent.setup()
    mortgage('view=meetings')
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for Stuck files review' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel meeting' }))
    expect(comms(store).meetings.find((m) => m.id === 'team_meeting_004')?.status).toBe('CANCELLED')
    expect(screen.queryByRole('link', { name: 'Join Stuck files review' })).not.toBeInTheDocument()
    expect(card('Cancelled')).toHaveTextContent('1')

    await user.click(screen.getByRole('button', { name: 'Actions for Stuck files review' }))
    expect(screen.queryByRole('menuitem', { name: 'Mark completed' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Put back on the calendar' }))
    expect(comms(store).meetings.find((m) => m.id === 'team_meeting_004')?.status).toBe('SCHEDULED')

    await user.click(screen.getByRole('button', { name: 'Actions for Stuck files review' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Mark completed' }))
    expect(comms(store).meetings.find((m) => m.id === 'team_meeting_004')?.status).toBe('COMPLETED')
    expect(card('Completed')).toHaveTextContent('1')
  })

  it('deletes a meeting after confirming', async () => {
    const user = userEvent.setup()
    mortgage('view=meetings')
    const { store } = renderWithStore(<AnnouncementsMeetingsPage />)
    await user.click(screen.getByRole('button', { name: 'Actions for Stuck files review' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this meeting?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete meeting' }))
    await waitFor(() => expect(comms(store).meetings.some((m) => m.id === 'team_meeting_004')).toBe(false))
    expect(screen.getByText('No meetings yet')).toBeInTheDocument()
  })

  it('shows the meetings but no way to change them to someone who cannot manage the team', () => {
    mortgage('view=meetings', 'user_012')
    renderWithStore(<AnnouncementsMeetingsPage />)
    expect(screen.getByText('Stuck files review')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Schedule meeting' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Stuck files review' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join Stuck files review' })).toBeInTheDocument()
  })

  it('switches between the two views', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AnnouncementsMeetingsPage />)
    const nav = screen.getByRole('navigation', { name: 'Team communication views' })
    expect(within(nav).getByRole('link', { name: /Announcements/ })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: /Meetings/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/announcements-meetings?view=meetings',
    )
    await user.click(within(nav).getByRole('link', { name: /Meetings/ }))
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/announcements-meetings'
    renderWithStore(<AnnouncementsMeetingsPage />)
    expect(screen.queryByRole('heading', { level: 1, name: 'Announcements' })).not.toBeInTheDocument()
  })
})
