import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { LenderDetailPage } from '@/features/team-admin/partners/lender-detail-page'
import type { makeStore } from '@/redux/store'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'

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

const mortgage = (id = 'lender_003', query = '') => {
  pathHolder.current = `/team-admin/mortgage/lenders/${id}`
  search.current = query
  signIn('user_010')
}
const tab = (name: RegExp | string) => screen.getByRole('tab', { name, hidden: true })
const state = (store: ReturnType<typeof makeStore>) => selectPartnersState(store.getState())
const lenderOf = (store: ReturnType<typeof makeStore>, id: string) =>
  state(store).lenders.find((l) => l.id === id)!
const numbers = () =>
  within(document.querySelector('[aria-label="Key numbers of the lender"]') as HTMLElement)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Lender page', () => {
  it('opens a lender with its name, standing, kind, licensed states and the key numbers', () => {
    mortgage()
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Atlas Capital Mortgage' })).toBeInTheDocument()
    const hero = document.querySelector('[data-slot="lender-hero"]') as HTMLElement
    expect(within(hero).getByText('Active')).toBeInTheDocument()
    expect(within(hero).getByText('Correspondent')).toBeInTheDocument()
    const n = numbers()
    expect(n.getByText('Relationship').parentElement).toHaveTextContent('91')
    expect(n.getByText('Submissions').parentElement).toHaveTextContent('1')
    expect(n.getByText('Approved').parentElement).toHaveTextContent('100%')
    expect(n.getByText('Answer takes').parentElement).toHaveTextContent('12 days')
    expect(n.getByText('Products on').parentElement).toHaveTextContent('2 of 2')
  })

  it('links back to the Lenders page from the breadcrumb and the Back button', () => {
    mortgage()
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(screen.getByRole('link', { name: 'Back to Lenders' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lenders',
    )
    expect(screen.getByRole('link', { name: 'Lenders' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lenders',
    )
  })

  it('shows the performance, the results by answer, the profile and the primary account executive on the Overview', () => {
    mortgage()
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(screen.getByRole('progressbar', { name: 'Relationship score 91' })).toBeInTheDocument()
    expect(screen.getByText('Rank: purchase').parentElement).toHaveTextContent('#3')
    expect(screen.getByText('Rank: refinance').parentElement).toHaveTextContent('#1')
    expect(screen.getByRole('list', { name: 'Submissions by answer' })).toHaveTextContent('Approved')
    expect(screen.getByText('Licensed in', { selector: 'dt' })).toBeInTheDocument()
    expect(screen.getByText('Primary account executive')).toBeInTheDocument()
    expect(screen.getAllByText('Tom Becker').length).toBeGreaterThan(0)
  })

  it('shows each product as a card with what a loan must meet', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(tab(/^Products \(/))
    const list = await screen.findByRole('list', { name: 'Lender products' })
    expect(list.children).toHaveLength(
      state(store).products.filter((p) => p.lenderId === 'lender_003').length,
    )
    expect(within(list).getAllByText('Min credit').length).toBe(list.children.length)
    expect(within(list).getAllByText('Max LTV').length).toBe(list.children.length)
  })

  it('shows the guidelines as links to their documents', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(tab(/^Guidelines \(/))
    const table = await screen.findByRole('table', { name: 'Guidelines' })
    const link = within(table).getByRole('link', { name: /Gift funds policy/ })
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('shows the account executives as cards with their mail and phone as links', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(tab(/^Contacts \(/))
    const cards = await screen.findByRole('list', { name: 'Account executive cards' })
    expect(cards).toHaveTextContent('Tom Becker')
    expect(cards).toHaveTextContent('Primary')
    expect(
      within(cards)
        .getAllByRole('link')
        .some((l) => l.getAttribute('href')?.startsWith('mailto:')),
    ).toBe(true)
  })

  it('shows the loans given to the lender and the loans sent to it, linked to the loan file', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(tab(/^Loans \(/))
    const sent = await screen.findByRole('table', { name: 'Submissions to the lender' })
    expect(
      within(sent)
        .getByRole('link', { name: /BP-2026-0005/ })
        .getAttribute('href'),
    ).toMatch(/^\/team-admin\/mortgage\/loan-files\/loan_\d+$/)
    expect(screen.getByRole('region', { name: 'Loans given to this lender' })).toBeInTheDocument()
  })

  it('opens on the tab the address asks for, and on Overview for one it does not know', () => {
    mortgage('lender_003', 'tab=guidelines')
    const first = renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(tab(/^Guidelines \(/)).toHaveAttribute('aria-selected', 'true')
    first.unmount()
    mortgage('lender_003', 'tab=nonsense')
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(tab('Overview')).toHaveAttribute('aria-selected', 'true')
  })

  it('says so, instead of showing blank tables, for a lender nothing has been sent to', async () => {
    const user = userEvent.setup()
    mortgage('lender_005')
    renderWithStore(<LenderDetailPage lenderId="lender_005" />)
    expect(screen.getByText('No loan has been sent to this lender yet.')).toBeInTheDocument()
    expect(screen.getByText('None answered')).toBeInTheDocument()
    expect(screen.getByText('No time yet')).toBeInTheDocument()
    expect(numbers().getByText('Approved').parentElement).toHaveTextContent('—')
    await user.click(tab(/^Loans \(/))
    expect(await screen.findByText('No loan has been given to this lender.')).toBeInTheDocument()
    expect(screen.getByText('No loan has been sent to this lender.')).toBeInTheDocument()
  })
})

describe('Changing a lender from its page', () => {
  it('edits in the same form as the list', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(screen.getByRole('button', { name: 'Edit lender' }))
    expect(await screen.findByRole('dialog', { name: 'Edit Atlas Capital Mortgage' })).toBeInTheDocument()
  })

  it('puts an active lender on hold after asking, and activates it again without asking', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(screen.getByRole('button', { name: 'Actions for Atlas Capital Mortgage' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Put on hold' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Put this lender on hold?' })
    await user.click(within(confirm).getByRole('button', { name: 'Put on hold' }))
    await waitFor(() => expect(lenderOf(store, 'lender_003').status).toBe('ON_HOLD'))
    expect(screen.queryByRole('button', { name: 'Record a submission' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Actions for Atlas Capital Mortgage' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activate' }))
    expect(lenderOf(store, 'lender_003').status).toBe('ACTIVE')
  })

  it('deactivates after asking', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(screen.getByRole('button', { name: 'Actions for Atlas Capital Mortgage' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Deactivate' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Deactivate this lender?' })
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(lenderOf(store, 'lender_003').status).toBe('INACTIVE'))
  })

  it('records a loan sent to the lender', async () => {
    const user = userEvent.setup()
    mortgage('lender_002')
    renderWithStore(<LenderDetailPage lenderId="lender_002" />)
    await user.click(screen.getByRole('button', { name: 'Record a submission' }))
    expect(await screen.findByRole('dialog', { name: 'Record a submission' })).toBeInTheDocument()
  })

  it('records the lender’s answer with the days it took, and changes it', async () => {
    const user = userEvent.setup()
    mortgage('lender_002', 'tab=loans')
    const { store } = renderWithStore(<LenderDetailPage lenderId="lender_002" />)
    await user.click(screen.getByRole('button', { name: /^Actions for submission of BP-2026-0001/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Record the answer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record the lender’s answer' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Answer' }), 'Declined')
    await user.click(within(dialog).getByRole('button', { name: 'Save answer' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record the lender’s answer' })).not.toBeInTheDocument(),
    )
    expect(state(store).submissions.find((s) => s.id === 'lender_submission_001')?.outcome).toBe('DECLINED')
    await user.click(screen.getByRole('button', { name: /^Actions for submission of BP-2026-0001/ }))
    expect(await screen.findByRole('menuitem', { name: 'Change the answer' })).toBeInTheDocument()
  })

  it('adds, changes and deletes a guideline', async () => {
    const user = userEvent.setup()
    mortgage('lender_003', 'tab=guidelines')
    const { store } = renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(screen.getByRole('button', { name: 'Add guideline' }))
    const dialog = await screen.findByRole('dialog', { name: 'New guideline' })
    await user.click(within(dialog).getByRole('button', { name: 'Add guideline' }))
    expect(await within(dialog).findByText('Enter a title')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter a web address starting with https://')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Credit overlays')
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Document link' }),
      'https://files.example.com/credit.pdf',
    )
    await user.type(within(dialog).getByRole('textbox', { name: 'Summary' }), 'Minimum score 700')
    await user.click(within(dialog).getByRole('button', { name: 'Add guideline' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New guideline' })).not.toBeInTheDocument(),
    )
    expect(state(store).guidelines.at(-1)).toMatchObject({ title: 'Credit overlays', lenderId: 'lender_003' })

    await user.click(screen.getByRole('button', { name: 'Actions for Credit overlays' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const edit = await screen.findByRole('dialog', { name: 'Edit guideline' })
    const title = within(edit).getByRole('textbox', { name: 'Title' })
    await user.clear(title)
    await user.type(title, 'Credit overlays v2')
    await user.click(within(edit).getByRole('button', { name: 'Save guideline' }))
    await waitFor(() => expect(state(store).guidelines.at(-1)?.title).toBe('Credit overlays v2'))

    await user.click(screen.getByRole('button', { name: 'Actions for Credit overlays v2' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this guideline?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete guideline' }))
    await waitFor(() =>
      expect(state(store).guidelines.some((g) => g.title === 'Credit overlays v2')).toBe(false),
    )
  })

  it('adds an account executive as primary, which moves the primary place, and deletes one', async () => {
    const user = userEvent.setup()
    mortgage('lender_003', 'tab=contacts')
    const { store } = renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    const dialog = await screen.findByRole('dialog', { name: 'New account executive' })
    await user.click(within(dialog).getByRole('button', { name: 'Add contact' }))
    expect(await within(dialog).findByText('Enter the name')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Sam Roe')
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'sam@atlas.example.com')
    await user.type(within(dialog).getByRole('textbox', { name: 'Phone' }), '+1 720 555 0101')
    await user.click(within(dialog).getByRole('switch', { name: 'Primary contact' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add contact' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'New account executive' })).not.toBeInTheDocument(),
    )
    const contacts = state(store).contacts.filter((c) => c.lenderId === 'lender_003')
    expect(contacts.find((c) => c.fullName === 'Sam Roe')?.isPrimary).toBe(true)
    expect(contacts.find((c) => c.fullName === 'Tom Becker')?.isPrimary).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Actions for Sam Roe' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this contact?' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete contact' }))
    await waitFor(() =>
      expect(state(store).contacts.find((c) => c.fullName === 'Tom Becker')?.isPrimary).toBe(true),
    )
  })

  it('switches a product off and on, and the count in the header follows', async () => {
    const user = userEvent.setup()
    mortgage('lender_001', 'tab=products')
    const { store } = renderWithStore(<LenderDetailPage lenderId="lender_001" />)
    const first = state(store).products.find((p) => p.lenderId === 'lender_001')!
    await user.click(screen.getByRole('button', { name: `Switch off ${first.name}` }))
    expect(state(store).products.find((p) => p.id === first.id)?.isActive).toBe(false)
    expect(numbers().getByText('Products on').parentElement).toHaveTextContent('1 of 2')
    await user.click(screen.getByRole('button', { name: `Switch on ${first.name}` }))
    expect(state(store).products.find((p) => p.id === first.id)?.isActive).toBe(true)
    expect(numbers().getByText('Products on').parentElement).toHaveTextContent('2 of 2')
  })
})

describe('A lender that is not there, and permissions', () => {
  it('says not found for a lender that does not exist', () => {
    mortgage('nope')
    renderWithStore(<LenderDetailPage lenderId="nope" />)
    expect(screen.getByText('Lender not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Lenders' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/lenders',
    )
  })

  it('says not found for a lender of another organization', () => {
    mortgage('lender_007')
    renderWithStore(<LenderDetailPage lenderId="lender_007" />)
    expect(screen.getByText('Lender not found')).toBeInTheDocument()
  })

  it('says not found in the Realtor CRM, which has no lenders', () => {
    pathHolder.current = '/team-admin/realtor/lenders/lender_003'
    signIn('user_020')
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(screen.getByText('Lender not found')).toBeInTheDocument()
  })

  it('shows the lender but no way to change it without permission', async () => {
    const user = userEvent.setup()
    pathHolder.current = '/team-admin/mortgage/lenders/lender_003'
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Atlas Capital Mortgage' })).toBeInTheDocument()
    for (const name of ['Edit lender', 'Record a submission', 'Actions for Atlas Capital Mortgage']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    await user.click(tab(/^Guidelines \(/))
    expect(screen.queryByRole('button', { name: 'Add guideline' })).not.toBeInTheDocument()
    await user.click(tab(/^Contacts \(/))
    expect(screen.queryByRole('button', { name: 'Add contact' })).not.toBeInTheDocument()
  })

  it('shows the loading skeleton until the session is known', () => {
    pathHolder.current = '/team-admin/mortgage/lenders/lender_003'
    renderWithStore(<LenderDetailPage lenderId="lender_003" />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})
