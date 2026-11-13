import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CampaignDetailPage } from '@/features/team-admin/outreach/campaign-detail-page'
import { percent } from '@/features/team-admin/outreach/campaign-detail-model'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'
import { selectCommunication } from '@/redux/communication/communication-slice'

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

const mortgageCampaign = (id: string) => mortgageCommunication.campaigns.find((c) => c.id === id)!
const realtorCampaign = (id: string) => realtorCommunication.campaigns.find((c) => c.id === id)!

function openMortgage(id: string, role?: string) {
  pathHolder.current = `/team-admin/mortgage/campaigns/${id}`
  signIn('user_010', role ? { roleId: role } : {})
  return renderWithStore(<CampaignDetailPage campaignId={id} />)
}
function openRealtor(id: string) {
  pathHolder.current = `/team-admin/realtor/campaigns/${id}`
  signIn('user_020')
  return renderWithStore(<CampaignDetailPage campaignId={id} />)
}
const hero = () => document.querySelector('[data-slot="campaign-hero"]') as HTMLElement
const statusOf = (store: ReturnType<typeof openMortgage>['store'], id: string) =>
  selectCommunication(store.getState(), 'mortgage').campaigns.find((c) => c.id === id)?.status

describe('the top of a campaign page', () => {
  it('says what the campaign is, its status, type and channel', () => {
    openMortgage('mtg_cmp_01')
    expect(screen.getByRole('heading', { level: 1, name: 'Rate watch - past leads' })).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Active')
    expect(hero()).toHaveTextContent('Re-engagement')
    expect(hero()).toHaveTextContent('Email')
    expect(hero()).toHaveTextContent(mortgageCampaign('mtg_cmp_01').audience)
  })

  it('shows the figures that matter, worked out from the sample data', () => {
    const m = mortgageCampaign('mtg_cmp_01').metrics
    openMortgage('mtg_cmp_01')
    const figures = within(hero()).getByRole('group', { name: 'How the campaign has done' })
    expect(figures).toHaveTextContent('420')
    expect(figures).toHaveTextContent(String(m.sent))
    expect(figures).toHaveTextContent(`${percent(m.delivered, m.sent)}%`)
    expect(figures).toHaveTextContent(`${percent(m.opened, m.delivered)}%`)
    expect(figures).toHaveTextContent(`${percent(m.replied, m.delivered)}%`)
  })

  it('has breadcrumbs and a way back to the list, keeping the CRM', () => {
    openMortgage('mtg_cmp_01')
    const crumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Team Admin' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/dashboard',
    )
    expect(within(crumbs).getByText('Outreach & Compliance')).toBeInTheDocument()
    expect(within(crumbs).getByRole('link', { name: 'Campaigns' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/campaigns',
    )
    expect(within(hero()).getByRole('link', { name: 'Back to campaigns' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/campaigns',
    )
  })

  it('shows a text campaign without an open rate, which text cannot track', () => {
    openMortgage('mtg_cmp_04')
    expect(hero()).toHaveTextContent('Text')
    expect(hero()).toHaveTextContent('Not tracked for text')
    expect(hero()).toHaveTextContent('Paused')
  })

  it('shows a campaign that has not started with dashes, not NaN or zeros that read as results', () => {
    openMortgage('mtg_cmp_06')
    expect(hero()).toHaveTextContent('Draft')
    expect(hero()).toHaveTextContent('Nothing sent yet')
    expect(document.body.textContent).not.toMatch(/NaN|Infinity|undefined|null/)
  })

  it('works for the Realtor CRM, with its own campaigns', () => {
    openRealtor('rlt_cmp_01')
    expect(screen.getByRole('heading', { level: 1, name: 'Monthly market update' })).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Market update')
    expect(within(hero()).getByRole('link', { name: 'Back to campaigns' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/campaigns',
    )
  })
})

describe('the tabs', () => {
  it('opens on the overview, with the details and who it reaches', () => {
    openMortgage('mtg_cmp_01')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    const details = screen.getByRole('region', { name: 'Campaign details' })
    expect(details).toHaveTextContent('mtg_cmp_01')
    expect(details).toHaveTextContent('420 people')
    expect(screen.getByRole('region', { name: 'Who it reaches' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open Consent & DNC/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/consent-dnc',
    )
  })

  it('opens the tab a link asks for', () => {
    search.current = 'tab=steps'
    openMortgage('mtg_cmp_02')
    expect(screen.getByRole('tab', { name: /Message steps/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the delivery funnel with every stage, and the rates and losses beside it', async () => {
    const user = userEvent.setup()
    openMortgage('mtg_cmp_01')
    await user.click(screen.getByRole('tab', { name: 'Results' }))
    const funnel = await screen.findByRole('list', { name: 'Delivery funnel' })
    const stages = within(funnel).getAllByRole('listitem')
    expect(stages).toHaveLength(6)
    ;['Recipients', 'Sent', 'Delivered', 'Opened', 'Clicked', 'Replied'].forEach((label, i) =>
      expect(stages[i]).toHaveTextContent(label),
    )
    expect(funnel).toHaveTextContent('of recipients')
    expect(screen.getByRole('region', { name: 'Rates' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Not reached or opted out' })).toHaveTextContent('Bounced')
  })

  it('has no opens or clicks in the funnel of a text campaign', async () => {
    const user = userEvent.setup()
    openMortgage('mtg_cmp_04')
    await user.click(screen.getByRole('tab', { name: 'Results' }))
    const funnel = await screen.findByRole('list', { name: 'Delivery funnel' })
    expect(within(funnel).getAllByRole('listitem')).toHaveLength(4)
    expect(funnel).not.toHaveTextContent('Opened')
  })

  it('says a campaign that sent nothing has no results', async () => {
    const user = userEvent.setup()
    openMortgage('mtg_cmp_03')
    await user.click(screen.getByRole('tab', { name: 'Results' }))
    expect(await screen.findByText(/has not sent anything yet/)).toBeInTheDocument()
  })

  it('lists the steps in order with when each runs and the message it sends', async () => {
    const user = userEvent.setup()
    const c = mortgageCampaign('mtg_cmp_02')
    openMortgage('mtg_cmp_02')
    expect(screen.getByRole('tab', { name: `Message steps (${c.steps.length})` })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Message steps/ }))
    const steps = await screen.findByRole('list', { name: 'Campaign steps' })
    const items = within(steps).getAllByRole('listitem')
    expect(items).toHaveLength(c.steps.length)
    expect(items[0]).toHaveTextContent('Right away')
    const first = mortgageCommunication.templates.find((t) => t.id === c.steps[0].templateId)!
    expect(items[0]).toHaveTextContent(first.name)
    expect(items[1]).toHaveTextContent(/Day \d+|hours? after the start/)
  })
})

describe('a campaign that is not there', () => {
  it('says so, with a way back', () => {
    openMortgage('mtg_cmp_999')
    expect(screen.getByText('Campaign not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to campaigns' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/campaigns',
    )
  })

  it('does not show the other CRM’s campaign', () => {
    openMortgage(realtorCampaign('rlt_cmp_01').id)
    expect(screen.getByText('Campaign not found')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Monthly market update' })).not.toBeInTheDocument()
  })
})

describe('what a Team Admin can do to a campaign', () => {
  it('pauses an active campaign, and then resumes it', async () => {
    const user = userEvent.setup()
    const { store } = openMortgage('mtg_cmp_01')
    await user.click(within(hero()).getByRole('button', { name: 'Pause' }))
    await waitFor(() => expect(statusOf(store, 'mtg_cmp_01')).toBe('PAUSED'))
    expect(hero()).toHaveTextContent('Paused')
    await user.click(within(hero()).getByRole('button', { name: 'Resume' }))
    await waitFor(() => expect(statusOf(store, 'mtg_cmp_01')).toBe('ACTIVE'))
  })

  it('moves a campaign to completed and to archived from the menu, and restores it as a draft', async () => {
    const user = userEvent.setup()
    const { store } = openMortgage('mtg_cmp_01')
    await user.click(screen.getByRole('button', { name: 'Actions for Rate watch - past leads' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Mark completed' }))
    await waitFor(() => expect(statusOf(store, 'mtg_cmp_01')).toBe('COMPLETED'))
    await user.click(screen.getByRole('button', { name: 'Actions for Rate watch - past leads' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))
    await waitFor(() => expect(statusOf(store, 'mtg_cmp_01')).toBe('ARCHIVED'))
    await user.click(within(hero()).getByRole('button', { name: /^Actions for/ }))
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Restore as draft' }))
    await waitFor(() => expect(statusOf(store, 'mtg_cmp_01')).toBe('DRAFT'))
  })

  it('makes a draft copy without results, and leaves the original alone', async () => {
    const user = userEvent.setup()
    const { store } = openMortgage('mtg_cmp_01')
    const before = selectCommunication(store.getState(), 'mortgage').campaigns.length
    await user.click(screen.getByRole('button', { name: 'Actions for Rate watch - past leads' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }))
    const campaigns = selectCommunication(store.getState(), 'mortgage').campaigns
    expect(campaigns).toHaveLength(before + 1)
    const copy = campaigns.at(-1)!
    expect(copy).toMatchObject({ name: 'Copy of Rate watch - past leads', status: 'DRAFT' })
    expect(copy.metrics.sent).toBe(0)
    expect(statusOf(store, 'mtg_cmp_01')).toBe('ACTIVE')
  })

  it('opens the edit form with the campaign’s own values', async () => {
    const user = userEvent.setup()
    openMortgage('mtg_cmp_01')
    await user.click(within(hero()).getByRole('button', { name: 'Edit campaign' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit campaign' })
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Rate watch - past leads')
  })

  it('offers a draft to be activated', () => {
    openMortgage('mtg_cmp_06')
    expect(within(hero()).getByRole('button', { name: 'Activate' })).toBeInTheDocument()
  })

  it('shows a role that may not change campaigns the page, and no way to change anything', () => {
    openMortgage('mtg_cmp_01', 'role_without_any_permission')
    expect(screen.getByRole('heading', { level: 1, name: 'Rate watch - past leads' })).toBeInTheDocument()
    expect(within(hero()).queryByRole('button', { name: 'Edit campaign' })).not.toBeInTheDocument()
    expect(within(hero()).queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
    expect(within(hero()).queryByRole('button', { name: /^Actions for/ })).not.toBeInTheDocument()
  })
})
