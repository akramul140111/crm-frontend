import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModuleDetailPage } from '@/features/team-admin/billing/module-detail-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { selectBillingState } from '@/redux/team-admin/billing-slice'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams(''),
    useRouter: () => ({ push: vi.fn() }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const as = (userId: string, crm: 'mortgage' | 'realtor' = 'mortgage') => {
  pathHolder.current = `/team-admin/${crm}/plan-seats-modules/modules/x`
  signIn(userId)
}
const hero = () => document.querySelector('[data-slot="module-hero"]') as HTMLElement

describe('a module in the plan', () => {
  it('shows what it is, that it is in the plan, and what the plan means for it', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_ai_drafting" />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'AI Drafting & Recommendations' }),
    ).toBeInTheDocument()
    expect(within(hero()).getByText('In the plan')).toBeInTheDocument()
    expect(within(hero()).getByText(/AI-drafted texts, emails and voicemail scripts/)).toBeInTheDocument()
    const strip = screen.getByRole('group', { name: 'This module in your plan' })
    expect(within(strip).getByText('Platinum')).toBeInTheDocument()
    expect(within(strip).getByText('Includes this module')).toBeInTheDocument()
    expect(within(strip).getByText('Comes with the plan')).toBeInTheDocument()
  })

  it('lists every function of the module', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_ai_drafting" />)
    const functions = screen.getByRole('list', { name: 'Functions of this module' })
    expect(within(functions).getAllByRole('listitem')).toHaveLength(4)
    for (const name of [
      'AI-drafted texts',
      'AI-drafted emails',
      'AI-drafted voicemail scripts',
      'Next-step recommendations',
    ])
      expect(within(functions).getByText(name)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Functionality (4)' })).toBeInTheDocument()
  })

  it('links the pages where the module works, for a module that is on', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_ai_drafting" />)
    const pages = screen.getByRole('list', { name: 'Pages of this module' })
    expect(within(pages).getByRole('link', { name: 'AI Draft Approvals' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/ai-draft-approvals',
    )
  })

  it('says a module has no page of its own when it has none', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_esignature" />)
    expect(screen.getByText('This module has no page of its own in the Team Admin yet.')).toBeInTheDocument()
  })

  it('has a way back to the list it belongs to', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_esignature" />)
    expect(screen.getByRole('link', { name: 'Back to modules' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/plan-seats-modules?tab=modules&group=plan',
    )
    expect(screen.getByRole('link', { name: 'Plan, Seats & Modules' })).toBeInTheDocument()
  })

  it('shows, for your plan, what is included, the price, the cap and where it is documented', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_ai_drafting" />)
    const section = screen.getByRole('region', { name: 'For your plan' })
    expect(within(section).getByText('Included in your plan').nextSibling).toHaveTextContent('Yes')
    expect(within(section).getByText('Price').nextSibling).toHaveTextContent('Included')
    expect(within(section).getByText('Documented in').nextSibling).toHaveTextContent('1.3 AI Safety; 4.2')
  })

  it('gives a core module no request button', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_mortgage_crm" />)
    expect(within(hero()).queryByRole('button')).not.toBeInTheDocument()
    expect(within(hero()).getByText('Core')).toBeInTheDocument()
  })

  it('asks to remove an add-on, keeps it in the plan, and lets the request be withdrawn', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<ModuleDetailPage moduleId="module_screen_share" />)
    expect(within(hero()).getByText('Add-on')).toBeInTheDocument()
    await user.click(within(hero()).getByRole('button', { name: 'Request removal' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Request removal of Customer Screen Sharing / Control',
    })
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    expect(selectBillingState(store.getState()).changes[0]).toMatchObject({
      kind: 'ADDON_REMOVE',
      targetId: 'module_screen_share',
    })
    expect(within(hero()).getByText('Removal requested')).toBeInTheDocument()
    await user.click(within(hero()).getByRole('button', { name: 'Withdraw request' }))
    expect(selectBillingState(store.getState()).changes[0].status).toBe('CANCELLED')
    expect(within(hero()).getByRole('button', { name: 'Request removal' })).toBeInTheDocument()
  })
})

describe('a module the organization does not have', () => {
  it('says it is not in the plan, and shows what it would give', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_marketing_tools" />)
    expect(within(hero()).getByText('Not in the plan')).toBeInTheDocument()
    expect(
      screen.getByText('Everything this module would give your organization once it is switched on.'),
    ).toBeInTheDocument()
    const functions = screen.getByRole('list', { name: 'Functions of this module' })
    expect(within(functions).getAllByRole('listitem')).toHaveLength(3)
    expect(within(functions).getByText('Keyword capture')).toBeInTheDocument()
    // its pages are named, but not linked, until the module is on
    const pages = screen.getByRole('list', { name: 'Pages of this module' })
    expect(within(pages).getByText('Campaigns')).toBeInTheDocument()
    expect(within(pages).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to modules' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/plan-seats-modules?tab=modules&group=request',
    )
  })

  it('requests the module from its page, writes it in the audit log, and offers to withdraw it', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<ModuleDetailPage moduleId="module_marketing_tools" />)
    await user.click(within(hero()).getByRole('button', { name: 'Request this module' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request Marketing & Social Media' })
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'For the spring push')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    expect(selectBillingState(store.getState()).changes[0]).toMatchObject({
      kind: 'ADDON_ADD',
      targetId: 'module_marketing_tools',
      note: 'For the spring push',
    })
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'BILLING_CHANGE_REQUESTED',
      entityType: 'MODULE',
      entityId: 'module_marketing_tools',
    })
    expect(within(hero()).getByText('Requested')).toBeInTheDocument()
    expect(within(hero()).queryByRole('button', { name: 'Request this module' })).not.toBeInTheDocument()
    await user.click(within(hero()).getByRole('button', { name: 'Withdraw request' }))
    expect(within(hero()).getByText('Not in the plan')).toBeInTheDocument()
  })

  it('lists the request in the Requests tab, with its note', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_marketing_tools" />)
    await user.click(screen.getByRole('tab', { name: 'Requests' }))
    expect(screen.getByText('No request has been made for this module.')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Functionality (3)' }))
    await user.click(within(hero()).getByRole('button', { name: 'Request this module' }))
    await user.type(await screen.findByLabelText('Note (optional)'), 'Please')
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send request' }))
    await user.click(screen.getByRole('tab', { name: 'Requests' }))
    const table = screen.getByRole('table', { name: 'Requests for this module' })
    expect(within(table).getByText('Add a module')).toBeInTheDocument()
    expect(within(table).getByText('Please')).toBeInTheDocument()
    expect(within(table).getByText('Waiting')).toBeInTheDocument()
  })

  it('shows which plans include it', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_esignature" />)
    await user.click(screen.getByRole('tab', { name: 'Plans' }))
    const table = screen.getByRole('table', { name: 'Plans and this module' })
    const row = (name: string) => within(table).getByRole('row', { name: new RegExp(`^${name}`) })
    expect(within(row('Bronze')).getByText('Not included, can be added')).toBeInTheDocument()
    expect(within(row('Gold')).getByText('Included')).toBeInTheDocument()
    expect(within(row('Platinum')).getByText('Current plan')).toBeInTheDocument()
    expect(within(row('Platinum')).getByText('Included')).toBeInTheDocument()
  })

  it('hides the request button from a person who may not request', () => {
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<ModuleDetailPage moduleId="module_marketing_tools" />)
    expect(within(hero()).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Functions of this module' })).toBeInTheDocument()
  })
})

describe('a module that is not there', () => {
  it('says so, with a way back', () => {
    as('user_010')
    renderWithStore(<ModuleDetailPage moduleId="module_nope" />)
    expect(screen.getByText('Module not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to modules' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/plan-seats-modules?tab=modules',
    )
  })

  it('does not show the Mortgage CRM module to a Realtor organization', () => {
    as('user_020', 'realtor')
    renderWithStore(<ModuleDetailPage moduleId="module_mortgage_crm" />)
    expect(screen.getByText('Module not found')).toBeInTheDocument()
  })

  it('shows a Realtor organization its own module', () => {
    as('user_020', 'realtor')
    renderWithStore(<ModuleDetailPage moduleId="module_realtor_crm" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Realtor CRM' })).toBeInTheDocument()
    expect(within(hero()).getByText('In the plan')).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'This module in your plan' })).getByText('Summit Gold Plus'),
    ).toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<ModuleDetailPage moduleId="module_esignature" />)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})
