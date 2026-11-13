import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ConsentChannelPage } from '@/features/team-admin/outreach/consent-channel-page'
import type { ConsentChannelSlug } from '@/features/team-admin/outreach/outreach-hrefs'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder, pushMock } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(),
    useRouter: () => ({ push: pushMock }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

function mortgage(slug: ConsentChannelSlug) {
  pathHolder.current = `/team-admin/mortgage/consent-dnc/${slug}`
  signIn('user_010')
  return renderWithStore(<ConsentChannelPage slug={slug} />)
}
function realtor(slug: ConsentChannelSlug) {
  pathHolder.current = `/team-admin/realtor/consent-dnc/${slug}`
  signIn('user_020')
  return renderWithStore(<ConsentChannelPage slug={slug} />)
}
const hero = () => document.querySelector('[data-slot="consent-channel-hero"]') as HTMLElement
const names = (table: string) =>
  within(screen.getByRole('table', { name: table }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0].textContent ?? '')
const stateTab = (name: RegExp) => screen.getByRole('tab', { name })

describe('the top of a channel page', () => {
  it('says how many granted, and how the others stand', () => {
    mortgage('sms')
    expect(screen.getByRole('heading', { level: 1, name: 'SMS consent' })).toBeInTheDocument()
    const figures = within(hero()).getByRole('group', { name: 'SMS consent by state' })
    expect(figures).toHaveTextContent('Granted4of 5 contacts')
    expect(figures).toHaveTextContent('Withdrawn1')
    expect(figures).toHaveTextContent('No record0')
    expect(hero()).toHaveTextContent('80% granted')
    expect(
      within(hero()).getByRole('img', { name: /SMS consent: 4 granted, 1 withdrawn, 0 expired/ }),
    ).toBeInTheDocument()
  })

  it('has breadcrumbs and a way back, keeping the CRM', () => {
    mortgage('email')
    const crumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Consent & DNC' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/consent-dnc',
    )
    expect(within(crumbs).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(within(hero()).getByRole('link', { name: 'Back to Consent & DNC' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/consent-dnc',
    )
  })

  it('explains that voicemail is the consent for calls, because the sample has no other', () => {
    mortgage('voicemail')
    expect(screen.getByRole('heading', { level: 1, name: 'Voicemail consent' })).toBeInTheDocument()
    expect(hero()).toHaveTextContent('no separate voicemail consent')
    expect(within(hero()).getByRole('group', { name: 'Voicemail consent by state' })).toHaveTextContent(
      'Granted3of 5 contacts',
    )
  })

  it('counts the Realtor organization’s own contacts', () => {
    realtor('sms')
    const figures = within(hero()).getByRole('group', { name: 'SMS consent by state' })
    expect(figures).toHaveTextContent('Granted6of 7 contacts')
    expect(figures).toHaveTextContent('Requested1')
    expect(hero()).toHaveTextContent('86% granted')
  })
})

describe('the list', () => {
  it('opens on the contacts who granted, and only them', () => {
    mortgage('sms')
    expect(stateTab(/^Granted/)).toHaveAttribute('aria-selected', 'true')
    expect(names('SMS consent by contact').sort()).toEqual(
      ['Grace Liu', 'Michael Turner', 'Priya Nair', 'Robert Kowalski'].map((n) => expect.stringContaining(n)),
    )
    expect(screen.queryByText('Daniel Brooks')).not.toBeInTheDocument()
  })

  it('has a tab for each state with its count, and each shows its own contacts', async () => {
    const user = userEvent.setup()
    mortgage('sms')
    expect(stateTab(/^Granted \(4\)/)).toBeInTheDocument()
    expect(stateTab(/^All \(5\)/)).toBeInTheDocument()
    await user.click(stateTab(/^Withdrawn \(1\)/))
    expect(names('SMS consent by contact')).toEqual([expect.stringContaining('Daniel Brooks')])
    await user.click(stateTab(/^All \(5\)/))
    expect(names('SMS consent by contact')).toHaveLength(5)
  })

  it('says so when no contact is in a state', async () => {
    const user = userEvent.setup()
    mortgage('sms')
    await user.click(stateTab(/^Expired \(0\)/))
    expect(await screen.findByText('No contacts here')).toBeInTheDocument()
    expect(screen.getByText(/"Expired" state for this channel/)).toBeInTheDocument()
  })

  it('shows who has no record for voicemail, which is never read as consent', async () => {
    const user = userEvent.setup()
    mortgage('voicemail')
    await user.click(stateTab(/^No record \(2\)/))
    expect(names('Voicemail consent by contact').sort()).toEqual(
      ['Daniel Brooks', 'Grace Liu'].map((n) => expect.stringContaining(n)),
    )
  })

  it('shows the requests still open for the Realtor organization', async () => {
    const user = userEvent.setup()
    realtor('voicemail')
    await user.click(stateTab(/^Requested \(2\)/))
    expect(names('Voicemail consent by contact').sort()).toEqual(
      ['Carl Jensen', 'Julian Reeves'].map((n) => expect.stringContaining(n)),
    )
  })

  it('shows the phone for text and voicemail and the email for email', () => {
    const { unmount } = mortgage('sms')
    expect(screen.getByRole('columnheader', { name: 'Phone' })).toBeInTheDocument()
    unmount()
    mortgage('email')
    expect(screen.getByRole('columnheader', { name: 'Email' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Phone' })).not.toBeInTheDocument()
  })

  it('shows a contact who cannot be reached whatever the consent says', () => {
    mortgage('sms')
    const grace = within(screen.getByRole('table', { name: 'SMS consent by contact' }))
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('Grace Liu'))!
    expect(grace).toHaveTextContent('On a do-not-call list')
  })

  it('finds a contact by name and says when nobody matches', async () => {
    const user = userEvent.setup()
    mortgage('sms')
    await user.type(screen.getByRole('searchbox', { name: 'Search SMS consent contacts' }), 'priya')
    expect(names('SMS consent by contact')).toEqual([expect.stringContaining('Priya Nair')])
    await user.clear(screen.getByRole('searchbox', { name: 'Search SMS consent contacts' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search SMS consent contacts' }), 'zzzz')
    expect(await screen.findByText('No contacts here')).toBeInTheDocument()
  })

  it('does not show the other organization’s contacts', async () => {
    const user = userEvent.setup()
    mortgage('sms')
    await user.click(stateTab(/^All/))
    expect(screen.queryByText('Chloe Martin')).not.toBeInTheDocument()
  })
})

describe('the details of a contact', () => {
  it('opens from the action menu, with the contact, every channel and what was recorded for this one', async () => {
    const user = userEvent.setup()
    mortgage('sms')
    await user.click(screen.getByRole('button', { name: 'Actions for Michael Turner' }))
    await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
    const dialog = await screen.findByRole('dialog', { name: 'Michael Turner' })
    expect(within(dialog).getByText('Consent by channel')).toBeInTheDocument()
    expect(within(dialog).getByRole('list', { name: 'Consent history of this contact' })).toHaveTextContent(
      'SMS granted',
    )
    expect(dialog).toHaveTextContent('+1')
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: 'Michael Turner' })).not.toBeInTheDocument()
  })

  it('opens from the contact’s name too', async () => {
    const user = userEvent.setup()
    mortgage('sms')
    await user.click(screen.getByRole('button', { name: 'Priya Nair' }))
    expect(await screen.findByRole('dialog', { name: 'Priya Nair' })).toBeInTheDocument()
  })

  it('says a contact who never answered has no record, and that this is not consent', async () => {
    const user = userEvent.setup()
    mortgage('voicemail')
    await user.click(screen.getByRole('tab', { name: /^No record/ }))
    await user.click(await screen.findByRole('button', { name: 'Actions for Daniel Brooks' }))
    await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
    const dialog = await screen.findByRole('dialog', { name: 'Daniel Brooks' })
    expect(dialog).toHaveTextContent('No record is not consent')
  })
})
