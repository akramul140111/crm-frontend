import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { PartnerApplicationsPage } from '@/features/super-admin/white-label/applications/applications-page'
import { summarizeApplications } from '@/features/super-admin/white-label/applications/applications'
import { PartnersPage } from '@/features/super-admin/white-label/partners/partners-page'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmWhiteLabelData } from '@/mocks/white-label/by-crm'
import {
  partnerProvisioned,
  planStatusChanged,
  selectPartnerApplications,
  selectPartnerPlans,
  selectPartners,
} from '@/redux/white-label/white-label-slice'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001', role: 'super-admin' } } }),
}))

type User = ReturnType<typeof userEvent.setup>
const caption = (crm: CrmModule) =>
  `White-label partner applications of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<PartnerApplicationsPage crm={crm} />)
  return { user, ...view }
}
async function show(user: User, text: string) {
  const box = screen.getByRole('searchbox', { name: 'Search applications' })
  await user.clear(box)
  await user.type(box, text)
}
async function menu(user: User, name: string, item: string, search = name) {
  await show(user, search)
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const names = (crm: CrmModule) => {
  const table = screen.queryByRole('table', { name: caption(crm) })
  return table ? rows(caption(crm)).map((r) => r.querySelector('td button')?.textContent ?? '') : []
}
const find = (store: ReturnType<typeof setup>['store'], crm: CrmModule, id: string) =>
  selectPartnerApplications(store.getState(), crm).find((a) => a.id === id)!

describe('PartnerApplicationsPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(
      screen.getByRole('heading', { level: 1, name: 'White Label Partner Applications' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('White Label Partners').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s applications', (crm) => {
    setup(crm)
    const s = summarizeApplications(initialCrmWhiteLabelData(crm).applications)
    expect(cardValue('Total applications')).toBe(String(s.total))
    expect(cardValue('Pending applications')).toBe(String(s.pending))
    expect(cardValue('Under review')).toBe(String(s.underReview))
    expect(cardValue('Approved applications')).toBe(String(s.approved))
    expect(cardValue('Rejected applications')).toBe(String(s.rejected))
    expect(s.pending + s.underReview + s.approved + s.rejected).toBe(s.total)
  })

  it('has its own numbers and rows for each CRM, and pages', async () => {
    const { user, unmount } = setup('mortgage')
    expect(cardValue('Total applications')).toBe('9')
    expect(screen.getByText('Showing 1 to 6 of 9 applications')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 7 to 9 of 9 applications')).toBeInTheDocument()
    unmount()
    setup('realtor')
    expect(cardValue('Total applications')).toBe('7')
    expect(screen.getByText('Showing 1 to 6 of 7 applications')).toBeInTheDocument()
  })

  it('shows Mortgage applications in the Mortgage CRM and never Realtor ones, and the other way round', async () => {
    const { user, unmount } = setup('mortgage')
    await show(user, 'Metro Property')
    expect(names('mortgage')).toEqual([])
    await show(user, 'wapp_r_')
    expect(names('mortgage')).toEqual([])
    await show(user, 'Northbridge')
    expect(names('mortgage')).toEqual(['Northbridge Mortgage Software'])
    unmount()
    const next = setup('realtor')
    await show(next.user, 'Northbridge')
    expect(names('realtor')).toEqual([])
    await show(next.user, 'wapp_m_')
    expect(names('realtor')).toEqual([])
    await show(next.user, 'Metro Property')
    expect(names('realtor')).toEqual(['Metro Property Platforms'])
  })

  describe('search, filters and sorting', () => {
    it('searches by company, applicant, email and application ID', async () => {
      const { user } = setup()
      await show(user, 'Sunbelt')
      expect(names('mortgage')).toEqual(['Sunbelt Lending Tech'])
      await show(user, 'rosalind vega')
      expect(names('mortgage')).toEqual(['Harborline Mortgage Group'])
      await show(user, 'sofia.brandt@evergreenplatforms')
      expect(names('mortgage')).toEqual(['Evergreen Loan Platforms'])
      await show(user, 'wapp_m_004')
      expect(names('mortgage')).toEqual(['QuickRate Referral Group'])
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No applications match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 6 of 9 applications')).toBeInTheDocument()
    })

    it('filters by status, requested plan and submission date, and together', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Application status' }))
      await user.click(await screen.findByRole('option', { name: 'Under review' }))
      expect(names('mortgage').sort()).toEqual(['Evergreen Loan Platforms', 'Northbridge Mortgage Software'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Requested plan' }))
      await user.click(await screen.findByRole('option', { name: 'Platinum' }))
      expect(names('mortgage').sort()).toEqual(['Harborline Mortgage Group', 'Lumen Financial Systems'])
      await user.click(screen.getByRole('combobox', { name: 'Application status' }))
      await user.click(await screen.findByRole('option', { name: 'Pending' }))
      expect(names('mortgage')).toEqual(['Harborline Mortgage Group'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Submitted' }))
      await user.click(await screen.findByRole('option', { name: 'Last 30 days' }))
      const recent = initialCrmWhiteLabelData('mortgage').applications.filter((a) =>
        inDateRange(a.submittedAt, '30'),
      )
      expect(recent.length).toBeGreaterThan(0)
      expect(recent.length).toBeLessThan(9)
      expect(screen.getByText(new RegExp(`of ${recent.length} applications`))).toBeInTheDocument()
    })

    it('offers each CRM only its own platform plans in the filter', async () => {
      const { user } = setup('realtor')
      await user.click(screen.getByRole('combobox', { name: 'Requested plan' }))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(options).toEqual(expect.arrayContaining(['Bronze', 'Gold', 'Platinum']))
      expect(options.some((o) => /custom package/.test(o ?? ''))).toBe(false)
    })

    it('sorts by company', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Application/ }))
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
    })
  })

  describe('details', () => {
    it('opens an application with the company, contact, message, review and notes', async () => {
      const { user } = setup()
      await show(user, 'Northbridge')
      await user.click(screen.getByRole('button', { name: 'Northbridge Mortgage Software' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('wapp_m_006')).toBeInTheDocument()
      expect(within(sheet).getByText('Mortgage CRM')).toBeInTheDocument()
      expect(within(sheet).getByText('Emmett Rooney')).toBeInTheDocument()
      expect(within(sheet).getByText('Gold ($349.00 per month)')).toBeInTheDocument()
      expect(within(sheet).getByText(/already sells to mortgage brokers/)).toBeInTheDocument()
      expect(within(sheet).getByText('Avery Lindqvist')).toBeInTheDocument()
      expect(within(sheet).getByText(/Asked for two references/)).toBeInTheDocument()
    })

    it('shows the partner an approved application created, and the reason of a rejected one', async () => {
      const { user } = setup()
      await show(user, 'Cornerstone')
      await user.click(screen.getByRole('button', { name: 'Cornerstone Broker Network' }))
      expect(within(await screen.findByRole('dialog')).getByText('partner_m_1')).toBeInTheDocument()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await show(user, 'QuickRate')
      await user.click(screen.getByRole('button', { name: 'QuickRate Referral Group' }))
      expect(
        within(await screen.findByRole('dialog')).getByText(/A referral business, not a software reseller/),
      ).toBeInTheDocument()
    })
  })

  describe('reviewing and rejecting', () => {
    it('starts a review: the reviewer is the person acting, and the application is under review', async () => {
      const { user, store } = setup()
      await menu(user, 'Sunbelt Lending Tech', 'Start review', 'Sunbelt')
      expect(find(store, 'mortgage', 'wapp_m_008')).toMatchObject({
        status: 'UNDER_REVIEW',
        reviewerUserId: 'user_001',
      })
      expect(cardValue('Pending applications')).toBe('1')
      expect(cardValue('Under review')).toBe('3')
    })

    it('adds a reviewer note with validation, and next ids on', async () => {
      const { user, store } = setup()
      await menu(user, 'Northbridge Mortgage Software', 'Add reviewer note', 'Northbridge')
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Note'), 'ab')
      await user.click(within(dialog).getByRole('button', { name: 'Add note' }))
      expect(await within(dialog).findByText('Write a note of at least 3 characters')).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Note'))
      await user.type(within(dialog).getByLabelText('Note'), 'References received.')
      await user.click(within(dialog).getByRole('button', { name: 'Add note' }))
      await waitFor(() => expect(find(store, 'mortgage', 'wapp_m_006').notes).toHaveLength(2))
      expect(find(store, 'mortgage', 'wapp_m_006').notes[1]).toMatchObject({
        id: 'wapp_m_006_note_2',
        byUserId: 'user_001',
      })
      expect(find(store, 'mortgage', 'wapp_m_006').status).toBe('UNDER_REVIEW')
    })

    it('wants a reason, rejects, and creates no partner', async () => {
      const { user, store } = setup()
      await menu(user, 'Sunbelt Lending Tech', 'Reject application', 'Sunbelt')
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Reason'), 'too short')
      await user.click(within(dialog).getByRole('button', { name: 'Reject application' }))
      expect(await within(dialog).findByText('Say why in at least 10 characters')).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Reason'))
      await user.type(within(dialog).getByLabelText('Reason'), 'The company is not a reseller.')
      await user.click(within(dialog).getByRole('button', { name: 'Reject application' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'wapp_m_008')).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'The company is not a reseller.',
        decidedByUserId: 'user_001',
        partnerId: null,
      })
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
      expect(selectPartners(store.getState(), 'realtor')).toHaveLength(6)
      expect(cardValue('Rejected applications')).toBe('3')
    })
  })

  describe('approving', () => {
    it('asks first, says what will be created, and does nothing when cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Sunbelt Lending Tech', 'Approve application', 'Sunbelt')
      const confirm = await screen.findByRole('alertdialog')
      expect(
        within(confirm).getByText(
          /Sunbelt Lending Tech will be added as a pending partner of the Mortgage CRM, with a default package copied from the Bronze plan\./,
        ),
      ).toBeInTheDocument()
      expect(within(confirm).getByText(/It will not appear in the other CRM/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'wapp_m_008').status).toBe('PENDING')
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
    })

    it('approves: the partner and its default package are created in this CRM only', async () => {
      const { user, store } = setup()
      await menu(user, 'Sunbelt Lending Tech', 'Approve application', 'Sunbelt')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'wapp_m_008').status).toBe('APPROVED'))
      expect(find(store, 'mortgage', 'wapp_m_008')).toMatchObject({
        partnerId: 'partner_m_5',
        decidedByUserId: 'user_001',
        reviewerUserId: 'user_001',
      })
      const partner = selectPartners(store.getState(), 'mortgage').find((p) => p.id === 'partner_m_5')!
      expect(partner).toMatchObject({
        crm: 'mortgage',
        name: 'Sunbelt Lending Tech',
        contactEmail: 'kaito.mori@sunbeltlendingtech.example.com',
        status: 'PENDING',
        platformSharePercent: 20,
        maxSubTenants: 6,
        applicationId: 'wapp_m_008',
      })
      const plan = selectPartnerPlans(store.getState(), 'mortgage').find((p) => p.id === partner.planId)!
      expect(plan).toMatchObject({ crm: 'mortgage', resellerId: 'partner_m_5', priceMonthly: 149 })
      // Nothing reached the Realtor CRM.
      expect(selectPartners(store.getState(), 'realtor')).toEqual(
        initialCrmWhiteLabelData('realtor').partners,
      )
      expect(selectPartnerPlans(store.getState(), 'realtor')).toEqual(
        initialCrmWhiteLabelData('realtor').plans,
      )
      expect(selectPartnerApplications(store.getState(), 'realtor')).toEqual(
        initialCrmWhiteLabelData('realtor').applications,
      )
      expect(cardValue('Approved applications')).toBe('4')
    })

    it('approves an application under review and keeps its reviewer', async () => {
      const { user, store } = setup()
      await menu(user, 'Northbridge Mortgage Software', 'Approve application', 'Northbridge')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'wapp_m_006').status).toBe('APPROVED'))
      expect(find(store, 'mortgage', 'wapp_m_006').reviewerUserId).toBe('user_001')
    })

    it('shows the new partner in White Label Partners of the same CRM only', async () => {
      const first = setup('realtor')
      await menu(first.user, 'Lakeshore Realty Tech', 'Approve application', 'Lakeshore')
      await first.user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(first.store, 'realtor', 'wapp_r_007').status).toBe('APPROVED'))
      first.unmount()

      const realtorPartners = renderWithStore(<PartnersPage crm="realtor" />, first.store)
      const user = userEvent.setup()
      await user.type(screen.getByRole('searchbox', { name: 'Search partners' }), 'Lakeshore Realty')
      expect(screen.getAllByRole('row').some((r) => r.textContent?.includes('Lakeshore Realty Tech'))).toBe(
        true,
      )
      realtorPartners.unmount()

      renderWithStore(<PartnersPage crm="mortgage" />, first.store)
      await user.type(screen.getByRole('searchbox', { name: 'Search partners' }), 'Lakeshore Realty')
      expect(screen.getByText('No partners match')).toBeInTheDocument()
    })

    it('approves a Realtor application into the Realtor CRM, with a realtor id and plan', async () => {
      const { user, store } = setup('realtor')
      await menu(user, 'Metro Property Platforms', 'Approve application', 'Metro')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'realtor', 'wapp_r_006').status).toBe('APPROVED'))
      expect(selectPartners(store.getState(), 'realtor').at(-1)).toMatchObject({
        id: 'partner_r_4',
        crm: 'realtor',
        applicationId: 'wapp_r_006',
      })
      expect(selectPartnerPlans(store.getState(), 'realtor').at(-1)?.id.startsWith('realtor_plan_')).toBe(
        true,
      )
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
    })

    it('does not approve when the CRM has a partner with that name already, and the application stays pending', async () => {
      const { user, store } = setup()
      const existing = selectPartners(store.getState(), 'mortgage')[0]
      store.dispatch(
        partnerProvisioned({
          partner: { ...existing, id: 'partner_m_9', name: 'Sunbelt Lending Tech' },
          plan: null,
        }),
      )
      await menu(user, 'Sunbelt Lending Tech', 'Approve application', 'Sunbelt')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'wapp_m_008').status).toBe('PENDING')
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(7)
    })

    it('does not approve when the tier asked for is no longer active', async () => {
      const { user, store } = setup()
      store.dispatch(
        planStatusChanged({
          crm: 'mortgage',
          id: 'mortgage_plan_bronze',
          status: 'INACTIVE',
          at: '2026-10-20T16:00:00Z',
        }),
      )
      await menu(user, 'Sunbelt Lending Tech', 'Approve application', 'Sunbelt')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'wapp_m_008').status).toBe('PENDING')
      expect(selectPartners(store.getState(), 'mortgage')).toHaveLength(6)
    })

    it('can approve from the details panel', async () => {
      const { user, store } = setup()
      await show(user, 'Sunbelt')
      await user.click(screen.getByRole('button', { name: 'Sunbelt Lending Tech' }))
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'wapp_m_008').status).toBe('APPROVED'))
    })
  })

  describe('decided applications', () => {
    it('offer no way to approve, reject or review again, only details and notes', async () => {
      const { user } = setup()
      for (const [name, search] of [
        ['Cornerstone Broker Network', 'Cornerstone'],
        ['QuickRate Referral Group', 'QuickRate'],
      ]) {
        await show(user, search)
        await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
        expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual([
          'View details',
          'Add reviewer note',
        ])
        await user.keyboard('{Escape}')
      }
    })

    it('offer review, approval and rejection while open', async () => {
      const { user } = setup()
      await show(user, 'Sunbelt')
      await user.click(screen.getByRole('button', { name: 'Actions for Sunbelt Lending Tech' }))
      expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual([
        'View details',
        'Start review',
        'Add reviewer note',
        'Approve application',
        'Reject application',
      ])
    })
  })
})
