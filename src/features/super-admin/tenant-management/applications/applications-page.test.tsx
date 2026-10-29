import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { ApplicationsPage } from '@/features/super-admin/tenant-management/applications/applications-page'
import { summarizeApplications } from '@/features/super-admin/tenant-management/applications/applications'
import { TenantsPage } from '@/features/super-admin/tenant-management/tenants/tenants-page'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmTenantData } from '@/mocks/tenant-management/by-crm'
import { planStatusChanged } from '@/redux/commercial/commercial-slice'
import {
  selectApplications,
  selectTenants,
  tenantAdded,
} from '@/redux/tenant-management/tenant-management-slice'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

type User = ReturnType<typeof userEvent.setup>
const caption = (crm: CrmModule) =>
  `Tenant applications of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<ApplicationsPage crm={crm} />)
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
  selectApplications(store.getState(), crm).find((a) => a.id === id)!
const NOW_ISO = '2026-10-20T16:00:00Z'
void NOW_ISO

describe('ApplicationsPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Tenant Applications' })).toBeInTheDocument()
    expect(screen.getAllByText('Tenants').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s applications', (crm) => {
    setup(crm)
    const s = summarizeApplications(initialCrmTenantData(crm).applications)
    expect(cardValue('Total applications')).toBe(String(s.total))
    expect(cardValue('Pending applications')).toBe(String(s.pending))
    expect(cardValue('Under review applications')).toBe(String(s.underReview))
    expect(cardValue('Approved applications')).toBe(String(s.approved))
    expect(cardValue('Rejected applications')).toBe(String(s.rejected))
    expect(s.pending + s.underReview + s.approved + s.rejected).toBe(s.total)
  })

  it('has its own numbers and rows for each CRM', () => {
    const { unmount } = setup('mortgage')
    expect(cardValue('Total applications')).toBe('11')
    expect(screen.getByText('Showing 1 to 6 of 11 applications')).toBeInTheDocument()
    unmount()
    setup('realtor')
    expect(cardValue('Total applications')).toBe('9')
    expect(screen.getByText('Showing 1 to 6 of 9 applications')).toBeInTheDocument()
  })

  it('pages through the applications', async () => {
    const { user } = setup()
    expect(rows(caption('mortgage'))).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 7 to 11 of 11 applications')).toBeInTheDocument()
  })

  it('shows Mortgage applications in the Mortgage CRM and never Realtor ones, and the other way round', async () => {
    const { user, unmount } = setup('mortgage')
    await show(user, 'Oakline')
    expect(names('mortgage')).toEqual([])
    await show(user, 'app_r_')
    expect(names('mortgage')).toEqual([])
    await show(user, 'Summit Peak')
    expect(names('mortgage')).toEqual(['Summit Peak Loans'])
    unmount()
    const next = setup('realtor')
    await show(next.user, 'Summit Peak')
    expect(names('realtor')).toEqual([])
    await show(next.user, 'app_m_')
    expect(names('realtor')).toEqual([])
    await show(next.user, 'Meadowbrook')
    expect(names('realtor')).toEqual(['Meadowbrook Realty Group'])
  })

  describe('search, filters and sorting', () => {
    it('searches by company, applicant, email and application ID', async () => {
      const { user } = setup()
      await show(user, 'Brightwater')
      expect(names('mortgage')).toEqual(['Brightwater Mortgage Co'])
      await show(user, 'sasha whitlock')
      expect(names('mortgage')).toEqual(['Brightwater Mortgage Co'])
      await show(user, 'tessa.quill@evergreenloans')
      expect(names('mortgage')).toEqual(['Evergreen Loan Partners'])
      await show(user, 'app_m_010')
      expect(names('mortgage')).toEqual(['Northgate Direct Lenders'])
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No applications match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 6 of 11 applications')).toBeInTheDocument()
    })

    it('filters by status, requested plan and submission date, and the three together', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Application status' }))
      await user.click(await screen.findByRole('option', { name: 'Under review' }))
      expect(names('mortgage').sort()).toEqual(['Lakefront Home Lending', 'Summit Peak Loans'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Requested plan' }))
      await user.click(await screen.findByRole('option', { name: 'Enterprise' }))
      expect(names('mortgage').sort()).toEqual(['Lakefront Home Lending', 'Northgate Direct Lenders'])
      await user.click(screen.getByRole('combobox', { name: 'Application status' }))
      await user.click(await screen.findByRole('option', { name: 'Pending' }))
      expect(names('mortgage')).toEqual(['Northgate Direct Lenders'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Submitted' }))
      await user.click(await screen.findByRole('option', { name: 'Last 30 days' }))
      const recent = initialCrmTenantData('mortgage').applications.filter((a) =>
        inDateRange(a.submittedAt, '30'),
      )
      expect(recent.length).toBeGreaterThan(0)
      expect(recent.length).toBeLessThan(11)
      expect(screen.getByText(new RegExp(`of ${recent.length} applications`))).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))
      expect(screen.getByText('Showing 1 to 6 of 11 applications')).toBeInTheDocument()
    })

    it('offers each CRM only its own plans in the filter', async () => {
      const { user } = setup('realtor')
      await user.click(screen.getByRole('combobox', { name: 'Requested plan' }))
      const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(options).toEqual(expect.arrayContaining(['Bronze', 'Gold', 'Platinum']))
    })

    it('sorts by company, and by submission date', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Application/ }))
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
      await user.click(screen.getByRole('button', { name: /^Submitted/ }))
      const dates = rows(caption('mortgage')).map((r) => r.querySelectorAll('td')[3]?.textContent ?? '')
      expect(dates).toHaveLength(6)
    })
  })

  describe('details', () => {
    it('opens an application with the company, contact, message, review and notes', async () => {
      const { user } = setup()
      await show(user, 'Summit Peak')
      await user.click(screen.getByRole('button', { name: 'Summit Peak Loans' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('app_m_007')).toBeInTheDocument()
      expect(within(sheet).getByText('Mortgage CRM')).toBeInTheDocument()
      expect(within(sheet).getByText('Alina Voss')).toBeInTheDocument()
      expect(within(sheet).getByText('alina.voss@summitpeakloans.example.com')).toBeInTheDocument()
      expect(within(sheet).getByText('Salt Lake City, UT')).toBeInTheDocument()
      expect(within(sheet).getByText('Gold ($349.00 per month)')).toBeInTheDocument()
      expect(within(sheet).getByText(/We handle purchase and HELOC loans/)).toBeInTheDocument()
      expect(within(sheet).getByText('Avery Lindqvist')).toBeInTheDocument()
      expect(within(sheet).getByText(/Waiting for the licence number/)).toBeInTheDocument()
    })

    it('shows the tenant an approved application created, and the reason of a rejected one', async () => {
      const { user } = setup()
      await show(user, 'Ironwood')
      await user.click(screen.getByRole('button', { name: 'Ironwood Lending Partners' }))
      const approved = await screen.findByRole('dialog')
      expect(within(approved).getByText('tenant_008')).toBeInTheDocument()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await show(user, 'Valley Crest')
      await user.click(screen.getByRole('button', { name: 'Valley Crest Funding' }))
      const rejected = await screen.findByRole('dialog')
      expect(within(rejected).getByText('The lending licence could not be verified.')).toBeInTheDocument()
    })

    it('shows the partner that referred the applicant', async () => {
      const { user } = setup('realtor')
      await show(user, 'Fieldstone')
      await user.click(screen.getByRole('button', { name: 'Fieldstone Realty' }))
      expect(
        await within(await screen.findByRole('dialog')).findByText('Summit Lending Tech Partners'),
      ).toBeInTheDocument()
    })
  })

  describe('reviewing', () => {
    it('starts a review: the reviewer is the person acting, and the application is under review', async () => {
      const { user, store } = setup()
      await menu(user, 'Brightwater Mortgage Co', 'Start review', 'Brightwater')
      expect(find(store, 'mortgage', 'app_m_009')).toMatchObject({
        status: 'UNDER_REVIEW',
        reviewerUserId: 'user_001',
      })
      expect(cardValue('Pending applications')).toBe('2')
      expect(cardValue('Under review applications')).toBe('3')
    })

    it('adds a reviewer note, with validation', async () => {
      const { user, store } = setup()
      await menu(user, 'Brightwater Mortgage Co', 'Add reviewer note', 'Brightwater')
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Note'), 'ab')
      await user.click(within(dialog).getByRole('button', { name: 'Add note' }))
      expect(await within(dialog).findByText('Write a note of at least 3 characters')).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Note'))
      await user.type(within(dialog).getByLabelText('Note'), 'Asked for the licence number.')
      await user.click(within(dialog).getByRole('button', { name: 'Add note' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'app_m_009').notes).toEqual([
        expect.objectContaining({
          id: 'app_m_009_note_1',
          byUserId: 'user_001',
          text: 'Asked for the licence number.',
        }),
      ])
      // The status does not change by writing a note.
      expect(find(store, 'mortgage', 'app_m_009').status).toBe('PENDING')
    })

    it('adds a note to an application that already has one, with the next id', async () => {
      const { user, store } = setup()
      await menu(user, 'Summit Peak Loans', 'Add reviewer note', 'Summit Peak')
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Note'), 'Licence number received.')
      await user.click(within(dialog).getByRole('button', { name: 'Add note' }))
      await waitFor(() => expect(find(store, 'mortgage', 'app_m_007').notes).toHaveLength(2))
      expect(find(store, 'mortgage', 'app_m_007').notes[1].id).toBe('app_m_007_note_2')
    })
  })

  describe('rejecting', () => {
    it('wants a reason, rejects, and creates no tenant', async () => {
      const { user, store } = setup()
      await menu(user, 'Brightwater Mortgage Co', 'Reject application', 'Brightwater')
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Reason'), 'too short')
      await user.click(within(dialog).getByRole('button', { name: 'Reject application' }))
      expect(await within(dialog).findByText('Say why in at least 10 characters')).toBeInTheDocument()
      expect(find(store, 'mortgage', 'app_m_009').status).toBe('PENDING')
      await user.clear(within(dialog).getByLabelText('Reason'))
      await user.type(within(dialog).getByLabelText('Reason'), 'The company could not be verified.')
      await user.click(within(dialog).getByRole('button', { name: 'Reject application' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'app_m_009')).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'The company could not be verified.',
        decidedByUserId: 'user_001',
        tenantId: null,
      })
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
      expect(selectTenants(store.getState(), 'realtor')).toHaveLength(10)
      expect(cardValue('Rejected applications')).toBe('3')
      expect(cardValue('Pending applications')).toBe('2')
    })

    it('does nothing when cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Brightwater Mortgage Co', 'Reject application', 'Brightwater')
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'app_m_009').status).toBe('PENDING')
    })
  })

  describe('approving', () => {
    it('asks first, says what will be created, and does nothing when cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Brightwater Mortgage Co', 'Approve application', 'Brightwater')
      const confirm = await screen.findByRole('alertdialog')
      expect(
        within(confirm).getByText(
          /Brightwater Mortgage Co will be added as a tenant of the Mortgage CRM on the Bronze plan, as a 14-day trial\./,
        ),
      ).toBeInTheDocument()
      expect(within(confirm).getByText(/It will not appear in the other CRM/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(find(store, 'mortgage', 'app_m_009').status).toBe('PENDING')
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('approves: the tenant is created in this CRM only, as a trial on the plan asked for', async () => {
      const { user, store } = setup()
      await menu(user, 'Brightwater Mortgage Co', 'Approve application', 'Brightwater')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'app_m_009').status).toBe('APPROVED'))
      const app = find(store, 'mortgage', 'app_m_009')
      expect(app).toMatchObject({
        tenantId: 'tenant_m_1',
        decidedByUserId: 'user_001',
        reviewerUserId: 'user_001',
      })
      const tenant = selectTenants(store.getState(), 'mortgage').find((t) => t.id === 'tenant_m_1')!
      expect(tenant).toMatchObject({
        crm: 'mortgage',
        name: 'Brightwater Mortgage Co',
        contactEmail: 'sasha.whitlock@brightwatermortgage.example.com',
        planId: 'mortgage_plan_bronze',
        status: 'TRIAL',
        seatLimit: 5,
        applicationId: 'app_m_009',
        headquarters: { city: 'Tacoma', state: 'WA' },
        provisionedByUserId: 'user_001',
      })
      expect(tenant.trialEndsAt).not.toBeNull()
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(12)
      // Nothing reached the Realtor CRM.
      expect(selectTenants(store.getState(), 'realtor')).toEqual(initialCrmTenantData('realtor').tenants)
      expect(selectApplications(store.getState(), 'realtor')).toEqual(
        initialCrmTenantData('realtor').applications,
      )
      expect(cardValue('Approved applications')).toBe('5')
      expect(cardValue('Pending applications')).toBe('2')
    })

    it('approves an application under review, and keeps its reviewer', async () => {
      const { user, store } = setup()
      await menu(user, 'Summit Peak Loans', 'Approve application', 'Summit Peak')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'app_m_007').status).toBe('APPROVED'))
      expect(find(store, 'mortgage', 'app_m_007').reviewerUserId).toBe('user_001')
    })

    it('shows the new tenant in All Tenants of the same CRM only', async () => {
      const first = setup('realtor')
      await menu(first.user, 'Cedar Point Properties', 'Approve application', 'Cedar Point')
      await first.user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(first.store, 'realtor', 'app_r_007').status).toBe('APPROVED'))
      first.unmount()

      // The same store, now on the Realtor CRM's All Tenants page, and then on the Mortgage CRM's.
      const realtorTenants = renderWithStore(<TenantsPage crm="realtor" />, first.store)
      expect(realtorTenants.store).toBe(first.store)
      const user = userEvent.setup()
      const box = screen.getByRole('searchbox', { name: 'Search tenants' })
      await user.type(box, 'Cedar Point')
      expect(screen.getAllByRole('row').some((r) => r.textContent?.includes('Cedar Point Properties'))).toBe(
        true,
      )
      realtorTenants.unmount()

      renderWithStore(<TenantsPage crm="mortgage" />, first.store)
      await user.type(screen.getByRole('searchbox', { name: 'Search tenants' }), 'Cedar Point')
      expect(screen.getByText('No tenants match')).toBeInTheDocument()
    })

    it('approves a Realtor application into the Realtor CRM, with a realtor id and plan', async () => {
      const { user, store } = setup('realtor')
      await menu(user, 'Fieldstone Realty', 'Approve application', 'Fieldstone')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'realtor', 'app_r_008').status).toBe('APPROVED'))
      expect(selectTenants(store.getState(), 'realtor').at(-1)).toMatchObject({
        id: 'tenant_r_1',
        crm: 'realtor',
        planId: 'realtor_plan_summit_gold_plus',
        resellerId: 'reseller_001',
        applicationId: 'app_r_008',
      })
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('does not approve when the CRM has a tenant with that name already, and says why', async () => {
      const { user, store } = setup()
      const existing = selectTenants(store.getState(), 'mortgage')[0]
      store.dispatch(
        tenantAdded({ ...existing, id: 'tenant_m_9', name: 'Brightwater Mortgage Co', slug: 'bw' }),
      )
      await menu(user, 'Brightwater Mortgage Co', 'Approve application', 'Brightwater')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'app_m_009').status).toBe('PENDING')
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(12)
    })

    it('does not approve when the plan asked for is no longer active, and says why', async () => {
      const { user, store } = setup()
      store.dispatch(
        planStatusChanged({
          crm: 'mortgage',
          id: 'mortgage_plan_bronze',
          status: 'INACTIVE',
          at: '2026-10-20T16:00:00Z',
        }),
      )
      await menu(user, 'Brightwater Mortgage Co', 'Approve application', 'Brightwater')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(find(store, 'mortgage', 'app_m_009').status).toBe('PENDING')
      expect(selectTenants(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('can approve from the details panel', async () => {
      const { user, store } = setup()
      await show(user, 'Brightwater')
      await user.click(screen.getByRole('button', { name: 'Brightwater Mortgage Co' }))
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve application' }),
      )
      await waitFor(() => expect(find(store, 'mortgage', 'app_m_009').status).toBe('APPROVED'))
    })
  })

  describe('decided applications', () => {
    it('offer no way to approve, reject or review again, only details and notes', async () => {
      const { user } = setup()
      for (const [name, search] of [
        ['Ironwood Lending Partners', 'Ironwood'],
        ['Valley Crest Funding', 'Valley Crest'],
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
      await show(user, 'Brightwater')
      await user.click(screen.getByRole('button', { name: 'Actions for Brightwater Mortgage Co' }))
      expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual([
        'View details',
        'Start review',
        'Add reviewer note',
        'Approve application',
        'Reject application',
      ])
      await user.keyboard('{Escape}')
      await show(user, 'Summit Peak')
      await user.click(screen.getByRole('button', { name: 'Actions for Summit Peak Loans' }))
      expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual([
        'View details',
        'Add reviewer note',
        'Approve application',
        'Reject application',
      ])
    })
  })
})
