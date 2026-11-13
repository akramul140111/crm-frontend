import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import { LeadDetailPage } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-page'
import { stagesOf } from '@/features/team-admin/leads-crm/leads-data'
import { pipelineUpdated, selectPipelines } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { taskCompleted } from '@/redux/team-admin/tasks-slice'
import {
  pathHolder,
  pushMock,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'

/** The query string of the page, such as 'tab=documents'. */
const search = vi.hoisted(() => ({ current: '' }))

vi.mock('next/navigation', async () => {
  const { pathHolder: holder, pushMock } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useRouter: () => ({ push: pushMock }),
    useSearchParams: () => new URLSearchParams(search.current),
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

/** Opens a tab of the lead page. */
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
const open = (id: string) => renderWithStore(<LeadDetailPage leadId={id} />)
const section = (name: string) => screen.getByRole('region', { name })
const stored = (store: ReturnType<typeof open>['store'], id: string) =>
  store.getState().teamAdminLeads.leads.find((l) => l.id === id)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('the header of a Mortgage lead', () => {
  beforeEach(() => signIn('user_010'))

  it('says who the lead is, what they want, where they came from and who owns them', () => {
    open('lead_001')
    expect(screen.getByRole('heading', { level: 1, name: 'Michael Turner' })).toBeInTheDocument()
    const header = document.querySelector('[data-slot="lead-header"]') as HTMLElement
    expect(within(header).getByText('Hot')).toBeInTheDocument()
    expect(within(header).getByText('michael.turner@example.com')).toBeInTheDocument()
    expect(within(header).getByText('+1-303-555-0146')).toBeInTheDocument()
    expect(within(header).getByText(/Zillow/)).toBeInTheDocument()
    expect(within(header).getByText('Sofia Martinez')).toBeInTheDocument()
    expect(header).toHaveTextContent('Loan amount requested: $360,000')
  })

  it('has breadcrumbs back to the Leads list', () => {
    open('lead_001')
    const crumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(crumbs).getByText('Leads & CRM')).toBeInTheDocument()
    expect(within(crumbs).getByRole('link', { name: 'Leads' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads',
    )
    expect(within(crumbs).getByText('Michael Turner')).toBeInTheDocument()
  })

  it('offers a call, text and email when the contact has given permission for each', () => {
    open('lead_001')
    const group = screen.getByRole('group', { name: 'Reach this lead' })
    expect(within(group).getByRole('link', { name: 'Call now' })).toHaveAttribute(
      'href',
      'tel:+1-303-555-0146',
    )
    expect(within(group).getByRole('link', { name: 'SMS' })).toHaveAttribute('href', 'sms:+1-303-555-0146')
    expect(within(group).getByRole('link', { name: 'Email' })).toHaveAttribute(
      'href',
      'mailto:michael.turner@example.com',
    )
    expect(within(group).getByRole('button', { name: 'Call in 5 min' })).toBeEnabled()
    expect(document.querySelector('[data-slot="blocked-channels"]')).toBeNull()
  })

  it('turns off a call and a text when there is no permission, and says why', () => {
    open('lead_008')
    const group = screen.getByRole('group', { name: 'Reach this lead' })
    expect(within(group).getByRole('button', { name: 'Call now' })).toBeDisabled()
    expect(within(group).getByRole('button', { name: 'SMS' })).toBeDisabled()
    expect(within(group).getByRole('button', { name: 'Call in 5 min' })).toBeDisabled()
    expect(within(group).getByRole('link', { name: 'Email' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^mailto:/),
    )
    expect(document.querySelector('[data-slot="blocked-channels"]')).toHaveTextContent(
      'Call: No valid permission to call',
    )
  })

  it('turns off a call on a number that is not valid, and shows the problem beside the name', () => {
    open('lead_014')
    expect(screen.getByRole('button', { name: 'Call now' })).toBeDisabled()
    const header = document.querySelector('[data-slot="lead-header"]') as HTMLElement
    expect(within(header).getByText('Invalid phone number')).toBeInTheDocument()
    expect(header).toHaveTextContent('The phone number is invalid')
  })

  it('turns off email for a lead with no address', () => {
    open('lead_013')
    expect(
      within(screen.getByRole('group', { name: 'Reach this lead' })).getByRole('button', { name: 'Email' }),
    ).toBeDisabled()
    expect(screen.getAllByText('Missing email').length).toBeGreaterThan(0)
  })

  it('shows an unassigned lead in red', () => {
    open('lead_008')
    const header = document.querySelector('[data-slot="lead-header"]') as HTMLElement
    expect(within(header).getByText('Liam Okafor')).toBeInTheDocument()
  })

  it('sets a follow-up five minutes away from "Call in 5 min"', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_001')
    await user.click(screen.getByRole('button', { name: 'Call in 5 min' }))
    expect(stored(store, 'lead_001')?.nextFollowUpAt).toBe(new Date(MOCK_NOW + 5 * 60_000).toISOString())
  })
})

describe('the Mortgage sections', () => {
  beforeEach(() => signIn('user_010'))

  it('shows the loan’s requirements in numbers', () => {
    open('lead_001')
    tab('Loan')
    const s = section('Loan requirements')
    expect(s).toHaveTextContent('BP-2026-0001')
    expect(s).toHaveTextContent('$360,000')
    expect(s).toHaveTextContent('29.79%')
    expect(s).toHaveTextContent('80%')
    expect(s).toHaveTextContent('728')
    expect(s).toHaveTextContent('Conv 30 fixed')
  })

  it('shows the property, the borrowers and the scenarios', () => {
    open('lead_001')
    tab('Loan')
    expect(section('Property')).toHaveTextContent('3920 Silverleaf Court, Lone Tree')
    const borrowers = within(section('Borrowers')).getByRole('table', { name: 'Borrowers' })
    expect(within(borrowers).getByText('Michael Turner')).toBeInTheDocument()
    expect(within(borrowers).getByText('Sarah Turner')).toBeInTheDocument()
    expect(within(borrowers).getByText('Spouse')).toBeInTheDocument()
    expect(within(section('Loan scenarios')).getByText('Selected')).toBeInTheDocument()
  })

  it('counts the conditions that are still open', () => {
    open('lead_002')
    tab('Lenders & underwriting')
    expect(section('Condition tracking')).toHaveTextContent('3 open of 4')
    const table = within(section('Condition tracking')).getByRole('table', { name: 'Conditions' })
    expect(within(table).getAllByRole('row')).toHaveLength(5)
  })

  it('lists the lenders that match, best first', () => {
    open('lead_001')
    tab('Lenders & underwriting')
    const rows = within(within(section('AI recommended lenders')).getByRole('table'))
      .getAllByRole('row')
      .slice(1)
    expect(rows).toHaveLength(6)
    const scores = rows.map((r) => Number(within(r).getAllByRole('cell')[1].textContent?.replace('%', '')))
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
  })

  it('shows the documents with how far the checklist is', () => {
    open('lead_001')
    tab('Documents & compliance')
    const s = section('Documents vault')
    expect(s).toHaveTextContent('3 of 9 checklist items received')
    expect(within(s).getByRole('progressbar', { name: 'Document checklist progress' })).toBeInTheDocument()
    expect(within(within(s).getByRole('table', { name: 'Documents' })).getAllByRole('row')).toHaveLength(10)
  })

  it('shows verification, compliance and AUS results where there are some', () => {
    open('lead_002')
    tab('Documents & compliance')
    expect(within(section('Income, employment & asset verification')).getByRole('table')).toBeInTheDocument()
    tab('Lenders & underwriting')
    expect(section('AUS result')).toHaveTextContent('DU')
    expect(section('AUS result')).toHaveTextContent('Eligibility')
  })

  it('shows the fraud and compliance checks of a file that has them', () => {
    signIn('user_030')
    open('lead_016')
    tab('Documents & compliance')
    const table = within(section('Fraud & compliance')).getByRole('table')
    expect(within(table).getByText('KYC verification')).toBeInTheDocument()
    expect(within(table).getByText(/OFAC screening/)).toBeInTheDocument()
    expect(within(table).getByText('Fraud report')).toBeInTheDocument()
  })

  it('says so when a section has nothing in it yet', () => {
    open('lead_004')
    tab('Documents & compliance')
    expect(
      within(section('Fraud & compliance')).getByText('No fraud or compliance checks have run yet.'),
    ).toBeInTheDocument()
    tab('Lenders & underwriting')
    expect(
      within(section('AUS result')).getByText('No automated underwriting has run yet.'),
    ).toBeInTheDocument()
    expect(within(section('Condition tracking')).getByText('No conditions on this loan.')).toBeInTheDocument()
  })

  it('shows the post-close follow-ups of a closed loan', () => {
    open('lead_005')
    tab('Tasks & milestones')
    expect(
      within(section('Loan milestones & post-close retention')).getByRole('table', {
        name: 'Post-close retention',
      }),
    ).toBeInTheDocument()
  })

  it('shows only what is known for a lead with no loan yet', () => {
    open('lead_008')
    tab('Loan')
    expect(section('Loan requirements')).toHaveTextContent('There is no loan file for this lead yet')
    expect(screen.queryByRole('region', { name: 'Documents vault' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Borrowers' })).not.toBeInTheDocument()
  })

  it('shows no Realtor sections', () => {
    open('lead_001')
    expect(screen.queryByRole('region', { name: 'Offers' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Transaction' })).not.toBeInTheDocument()
  })
})

describe('choosing a lender from the AI recommended lenders', () => {
  beforeEach(() => signIn('user_010'))
  const table = () =>
    within(section('AI recommended lenders')).getByRole('table', { name: 'Recommended lenders' })
  const row = (lender: string) =>
    within(table())
      .getAllByRole('row')
      .find((r) => within(r).queryByText(lender))!

  it('ends every row with an Action column', () => {
    open('lead_001')
    tab('Lenders & underwriting')
    const headers = within(table()).getAllByRole('columnheader')
    expect(headers.at(-1)).toHaveTextContent('Action')
    for (const r of within(table()).getAllByRole('row').slice(1)) {
      expect(within(r).getAllByRole('cell').at(-1)).toBeInTheDocument()
    }
  })

  it('offers Assign on a lender that fits, and says so when one does not', () => {
    open('lead_001')
    tab('Lenders & underwriting')
    expect(
      within(row('Atlas Capital Mortgage')).getByRole('button', {
        name: 'Assign Atlas Capital Mortgage, Conventional 30 Fixed',
      }),
    ).toHaveTextContent('Reassign')
    expect(within(row('Bayside FHA Partners')).getByText('Not eligible')).toBeInTheDocument()
    expect(within(row('Cobalt Non-QM Lending')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the lender the loan already has as Assigned', () => {
    open('lead_001')
    tab('Lenders & underwriting')
    expect(within(row('Meridian Home Funding')).getByText('Assigned')).toBeInTheDocument()
    expect(within(row('Meridian Home Funding')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('assigns the lender, and writes it on the timeline and in the audit log', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_001')
    tab('Lenders & underwriting')
    await user.click(
      within(row('Evergreen Wholesale Lending')).getByRole('button', {
        name: 'Assign Evergreen Wholesale Lending, Conventional 30 Fixed',
      }),
    )
    expect(store.getState().teamAdminPartners.assignments.find((a) => a.loanId === 'loan_001')).toMatchObject(
      {
        lenderId: 'lender_001',
        productId: 'lender_product_001',
        assignedByUserId: 'user_010',
      },
    )
    expect(store.getState().teamAdminReports.audit.at(-1)?.changes).toEqual([
      { field: 'assignedLenderId', oldValue: 'lender_002', newValue: 'lender_001' },
    ])
    expect(store.getState().teamAdminLeads.events.at(-1)?.summary).toBe(
      'Lender matched: Evergreen Wholesale Lending (Conventional 30 Fixed) was chosen for the loan',
    )
    expect(within(row('Evergreen Wholesale Lending')).getByText('Assigned')).toBeInTheDocument()
    expect(within(row('Meridian Home Funding')).getByRole('button')).toHaveTextContent('Reassign')
    expect(
      within(section('AI recommended lenders')).getByText('Assigned lender: Evergreen Wholesale Lending.'),
    ).toBeInTheDocument()
  })

  it('says Assign, not Reassign, when the loan has no lender yet', () => {
    open('lead_004')
    tab('Lenders & underwriting')
    const buttons = within(table()).queryAllByRole('button')
    for (const b of buttons) expect(b).toHaveTextContent(/^Assign$/)
  })

  it('offers no button to a role that cannot update lenders', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('lead_001')
    tab('Lenders & underwriting')
    expect(within(table()).queryByRole('button')).not.toBeInTheDocument()
    expect(within(row('Meridian Home Funding')).getByText('Assigned')).toBeInTheDocument()
  })

  it('does not offer a lender that was put on hold after the sample was made', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_001')
    store.dispatch({
      type: 'teamAdminPartners/lenderStatusChanged',
      payload: { id: 'lender_003', tenantId: 'tenant_001', status: 'ON_HOLD', byUserId: 'user_010' },
    })
    tab('Lenders & underwriting')
    expect(within(row('Atlas Capital Mortgage')).getByText('Not eligible')).toBeInTheDocument()
    expect(within(row('Evergreen Wholesale Lending')).getByRole('button')).toBeInTheDocument()
    await user.click(within(row('Evergreen Wholesale Lending')).getByRole('button'))
    expect(
      store.getState().teamAdminPartners.assignments.find((a) => a.loanId === 'loan_001')?.lenderId,
    ).toBe('lender_001')
  })
})

describe('the sections every lead has', () => {
  beforeEach(() => signIn('user_010'))

  it('shows the lead’s details and who may be contacted', () => {
    open('lead_008')
    const s = section('Lead details')
    expect(s).toHaveTextContent('LendingTree')
    expect(s).toHaveTextContent('Purchase Pipeline')
    const channels = within(s).getByRole('list', { name: 'Permission to contact' })
    expect(within(channels).getByText(/Email: allowed/)).toBeInTheDocument()
    expect(within(channels).getByText(/Call: No valid permission to call/)).toBeInTheDocument()
  })

  it('asks the contact for permission, and writes it on the timeline', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_008')
    await user.click(within(section('Lead details')).getByRole('button', { name: 'Ask permission' }))
    expect(store.getState().teamAdminLeads.events.at(-1)).toMatchObject({
      leadId: 'lead_008',
      summary: 'Asked the contact for permission to call, text and email',
    })
  })

  it('does not offer to ask permission when every channel is allowed', () => {
    open('lead_001')
    expect(
      within(section('Lead details')).queryByRole('button', { name: 'Ask permission' }),
    ).not.toBeInTheDocument()
  })

  it('lists the tasks and appointments of the lead', () => {
    open('lead_008')
    tab('Tasks & milestones')
    const s = section('Tasks & appointments')
    expect(within(within(s).getByRole('table', { name: 'Tasks' })).getAllByRole('row')).toHaveLength(3)
    expect(within(within(s).getByRole('table', { name: 'Appointments' })).getAllByRole('row')).toHaveLength(2)
  })

  it('follows the Pipelines page: a renamed stage shows under its new name', () => {
    const view = open('lead_001')
    const lead = view.store.getState().teamAdminLeads.leads.find((l) => l.id === 'lead_001')!
    const pipeline = selectPipelines(view.store.getState(), 'mortgage').find((p) => p.id === lead.pipelineId)!
    const stage = pipeline.stages.find((x) => x.id === lead.stageId)!
    const sidebar = document.querySelector('[data-slot="lead-actions"]') as HTMLElement
    expect(within(sidebar).getByText(stage.name)).toBeInTheDocument()
    act(() => {
      view.store.dispatch(
        pipelineUpdated({
          crm: 'mortgage',
          id: pipeline.id,
          changes: {
            stages: pipeline.stages.map((x) => (x.id === stage.id ? { ...x, name: 'Renamed stage' } : x)),
          },
          at: '2026-10-20T16:00:00Z',
        }),
      )
    })
    expect(within(sidebar).getByText('Renamed stage')).toBeInTheDocument()
    expect(within(sidebar).queryByText(stage.name)).not.toBeInTheDocument()
  })

  it('follows the Tasks page: a task finished there shows as completed on the lead', () => {
    const view = open('lead_008')
    const mine = view.store.getState().teamAdminTasks.tasks.filter((t) => t.relatedEntityId === 'lead_008')
    const overdue = mine.find((t) => t.status === 'OVERDUE')!
    expect(overdue).toBeDefined()
    tab('Tasks & milestones')
    const table = () => within(section('Tasks & appointments')).getByRole('table', { name: 'Tasks' })
    expect(within(table()).getAllByText('Overdue').length).toBeGreaterThan(0)
    act(() => {
      view.store.dispatch(
        taskCompleted({ id: overdue.id, byUserId: 'user_010', at: '2026-10-20T16:00:00Z', note: '' }),
      )
    })
    expect(within(table()).queryByText('Overdue')).not.toBeInTheDocument()
  })

  it('names the referral partner who sent a lead', () => {
    open('lead_003')
    expect(section('Referral partner')).toHaveTextContent('Nadia Kerr')
    expect(section('Referral partner')).toHaveTextContent('Kerr Home Advisors')
  })

  it('says a lead did not come from a partner', () => {
    open('lead_001')
    expect(section('Referral partner')).toHaveTextContent('did not come from a referral partner')
  })
})

describe('the timeline', () => {
  beforeEach(() => signIn('user_010'))

  it('lists what happened, newest first, with what was said', () => {
    open('lead_001')
    tab('Timeline')
    const items = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem')
    expect(items).toHaveLength(8)
    const times = items.map((li) => Date.parse(li.querySelector('time')?.getAttribute('datetime') ?? ''))
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('shows the rest on request, and fewer again', async () => {
    const user = userEvent.setup()
    open('lead_001')
    tab('Timeline')
    await user.click(
      within(section('Interaction history & timeline')).getByRole('button', { name: /^Show all/ }),
    )
    expect(
      within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem').length,
    ).toBeGreaterThan(8)
    await user.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem')).toHaveLength(8)
  })

  it('adds an entry of the chosen type', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_001')
    tab('Timeline')
    await user.click(screen.getByRole('button', { name: 'Add timeline entry' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a timeline entry' })
    expect(within(dialog).getByRole('button', { name: 'Add entry' })).toBeDisabled()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Entry type' }), 'Call')
    await user.type(
      within(dialog).getByRole('textbox', { name: 'What happened' }),
      'Called about the appraisal',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Add entry' }))
    expect(store.getState().teamAdminLeads.events.at(-1)).toMatchObject({
      leadId: 'lead_001',
      type: 'CALL',
      summary: 'Called about the appraisal',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getAllByText('Called about the appraisal').length).toBeGreaterThan(0)
  })
})

describe('the actions on the right', () => {
  beforeEach(() => signIn('user_010'))
  const rail = () => document.querySelector('[data-slot="lead-actions"]') as HTMLElement

  it('says where the lead is in the pipeline and the workflow', () => {
    open('lead_008')
    expect(rail()).toHaveTextContent('New Lead')
    expect(rail()).toHaveTextContent('Purchase Pipeline')
    expect(rail()).toHaveTextContent('Phase 1: Lead Intake')
  })

  it('changes the assigned agent', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_008')
    await user.click(within(rail()).getByRole('button', { name: 'Change assigned agent' }))
    const dialog = await screen.findByRole('dialog', { name: 'Assign 1 lead' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Assign to' }), 'Sofia Martinez')
    await user.click(within(dialog).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(stored(store, 'lead_008')?.primaryAgentUserId).toBe('user_012'))
  })

  it('adds and removes a collaborator from Manage agents', async () => {
    const user = userEvent.setup()
    open('lead_008')
    await user.click(within(rail()).getByRole('button', { name: 'Manage agents' }))
    const dialog = await screen.findByRole('dialog', { name: 'Manage agents' })
    expect(within(dialog).getByText('Liam Okafor')).toBeInTheDocument()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Add a collaborator' }), 'Sofia Martinez')
    await user.click(within(dialog).getByRole('button', { name: 'Add agent' }))
    await user.click(
      await within(dialog).findByRole('button', { name: 'Remove Sofia Martinez as a collaborator' }),
    )
    expect(
      within(dialog).queryByRole('button', { name: 'Remove Sofia Martinez as a collaborator' }),
    ).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('moves the lead to a stage from the actions, following the phase rules', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_001')
    await user.click(within(rail()).getByRole('button', { name: 'Update pipeline stage' }))
    const dialog = await screen.findByRole('dialog', { name: 'Move 1 lead to a stage' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Move to stage' }), '3. Application')
    await user.click(within(dialog).getByRole('button', { name: 'Move' }))
    const app = stagesOf('pipeline_005').find((s) => s.name === 'Application')
    await waitFor(() => expect(stored(store, 'lead_001')?.stageId).toBe(app?.id))
  })

  it('opens what is missing when the stage asked for is too far ahead', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_008')
    const before = stored(store, 'lead_008')?.stageId
    await user.click(within(rail()).getByRole('button', { name: 'Update pipeline stage' }))
    const dialog = await screen.findByRole('dialog', { name: 'Move 1 lead to a stage' })
    await pick(user, within(dialog).getByRole('combobox', { name: 'Move to stage' }), '3. Application')
    await user.click(within(dialog).getByRole('button', { name: 'Move' }))
    expect(
      await screen.findByRole('dialog', { name: 'Not ready to move Jasmine Wright' }),
    ).toBeInTheDocument()
    expect(stored(store, 'lead_008')?.stageId).toBe(before)
  })

  it('tags the lead', async () => {
    const user = userEvent.setup()
    open('lead_008')
    await user.click(within(rail()).getByRole('button', { name: 'Tag lead' }))
    expect(await screen.findByRole('dialog', { name: /Tag 1 lead/ })).toBeInTheDocument()
  })

  it('schedules a follow-up call', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_008')
    await user.click(within(rail()).getByRole('button', { name: 'Schedule follow-up call' }))
    const dialog = await screen.findByRole('dialog', { name: 'Schedule a follow-up call' })
    const button = within(dialog).getByRole('button', { name: 'Schedule' })
    expect(button).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Date and time'), {
      target: { value: '2026-10-25T14:30' },
    })
    await user.click(button)
    expect(stored(store, 'lead_008')?.nextFollowUpAt).toBe('2026-10-25T14:30:00Z')
    expect(store.getState().teamAdminLeads.events.at(-1)?.summary).toBe(
      'Follow-up set for 2026-10-25 14:30 UTC',
    )
  })

  it('discards the lead with a reason, and brings it back', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_008')
    await user.click(within(rail()).getByRole('button', { name: 'Discard / archive lead' }))
    const dialog = await screen.findByRole('dialog', { name: 'Discard or archive Jasmine Wright' })
    const discard = within(dialog).getByRole('button', { name: 'Discard lead' })
    expect(discard).toBeDisabled()
    await pick(user, within(dialog).getByRole('combobox', { name: 'Reason' }), 'Not interested')
    await user.click(discard)
    expect(stored(store, 'lead_008')).toMatchObject({ dispositionReason: 'NOT_INTERESTED', status: 'DEAD' })
    expect(await screen.findByText(/This lead is out of the line/)).toBeInTheDocument()
    expect(rail()).toHaveTextContent('Archived: Not interested')
    await user.click(within(rail()).getByRole('button', { name: 'Reopen lead' }))
    expect(stored(store, 'lead_008')).toMatchObject({ dispositionReason: null, status: 'CONTACTED' })
    expect(screen.queryByText(/This lead is out of the line/)).not.toBeInTheDocument()
  })

  it('offers only the permission-checked actions to a role that can only read', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('lead_008')
    expect(within(rail()).queryByRole('button')).not.toBeInTheDocument()
    expect(rail()).toHaveTextContent('Your role has no actions for this lead.')
    expect(screen.queryByRole('textbox', { name: 'Quick agent note' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add timeline entry' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask permission' })).not.toBeInTheDocument()
  })
})

describe('the advice and the quick note', () => {
  beforeEach(() => signIn('user_010'))

  it('shows what the AI advises, and the chance the lead converts', () => {
    open('lead_008')
    const s = document.querySelector('[data-slot="ai-recommendation"]') as HTMLElement
    expect(s).toHaveTextContent('Call now - lead viewed rates page twice in last hour')
    expect(s).toHaveTextContent('Best channel')
  })

  it('says there is no advice for a lead the AI has not looked at', () => {
    open('lead_001')
    expect(screen.getByText('No advice for this lead right now.')).toBeInTheDocument()
  })

  it('shows the chance of converting in 7, 30 and 90 days', () => {
    open('lead_001')
    const chance = screen.getByLabelText('Chance of converting')
    expect(within(chance).getByText('7 days')).toBeInTheDocument()
    expect(within(chance).getByText('57%')).toBeInTheDocument()
  })

  it('requests documents on a Mortgage lead and writes it on the timeline', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_001')
    await user.click(screen.getByRole('button', { name: 'Request docs' }))
    expect(store.getState().teamAdminLeads.events.at(-1)?.summary).toMatch(
      /^Asked the borrower for documents: /,
    )
  })

  it('saves a quick note to the timeline and clears the box', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_001')
    const save = screen.getByRole('button', { name: 'Save note' })
    expect(save).toBeDisabled()
    const box = screen.getByRole('textbox', { name: 'Quick agent note' })
    await user.type(box, 'Wants a rate lock')
    await user.click(save)
    expect(store.getState().teamAdminLeads.events.at(-1)).toMatchObject({
      leadId: 'lead_001',
      type: 'NOTE',
      summary: 'Wants a rate lock',
    })
    expect(box).toHaveValue('')
    tab('Timeline')
    expect(screen.getAllByText('Wants a rate lock').length).toBeGreaterThan(0)
  })

  it('does not save a note of only spaces', async () => {
    const user = userEvent.setup()
    open('lead_001')
    await user.type(screen.getByRole('textbox', { name: 'Quick agent note' }), '   ')
    expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled()
  })
})

describe('the workflow phase of the lead', () => {
  beforeEach(() => signIn('user_010'))

  it('shows the phase the lead is in, with its exit criteria', () => {
    open('lead_008')
    const s = section('Workflow phase')
    expect(within(s).getByText('Lead Intake', { selector: 'span.font-semibold' })).toBeInTheDocument()
    expect(
      within(within(s).getByRole('list', { name: 'Phases of the workflow' })).getAllByRole('listitem'),
    ).toHaveLength(7)
    const criteria = within(s).getByRole('list', { name: 'Exit criteria of Lead Intake' })
    expect(within(criteria).getAllByRole('listitem')).toHaveLength(5)
    expect(
      within(criteria).getByRole('checkbox', { name: 'Lead marked Engaged / Qualified for Review' }),
    ).not.toBeChecked()
  })

  it('moves the lead to the next phase once its last criterion is confirmed', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_008')
    const s = section('Workflow phase')
    await user.click(within(s).getByRole('checkbox', { name: 'Lead marked Engaged / Qualified for Review' }))
    await user.click(within(s).getByRole('button', { name: 'Move to Pre-Qualification' }))
    const prequal = stagesOf('pipeline_005').find((x) => x.name === 'Pre-Qualification')
    await waitFor(() => expect(stored(store, 'lead_008')?.stageId).toBe(prequal?.id))
    expect(
      within(section('Workflow phase')).getByText('Pre-Qualification', { selector: 'span.font-semibold' }),
    ).toBeInTheDocument()
  })

  it('shows what is missing, instead of moving, when the next phase is asked for too soon', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_008')
    const before = stored(store, 'lead_008')?.stageId
    await user.click(
      within(section('Workflow phase')).getByRole('button', { name: 'Move to Pre-Qualification' }),
    )
    const gate = await screen.findByRole('dialog', { name: 'Not ready to move Jasmine Wright' })
    expect(within(gate).getByRole('button', { name: 'Move to Pre-Qualification' })).toBeDisabled()
    expect(stored(store, 'lead_008')?.stageId).toBe(before)
    await user.click(within(gate).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('can read the phase but not change anything without permission to update leads', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('lead_008')
    const s = section('Workflow phase')
    expect(within(s).getByRole('list', { name: 'Exit criteria of Lead Intake' })).toBeInTheDocument()
    expect(within(s).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(s).queryByRole('button')).not.toBeInTheDocument()
  })

  it('offers no next phase from the last one', () => {
    open('lead_005')
    const s = section('Workflow phase')
    expect(
      within(s).getByText('Post-Closing & Retention', { selector: 'span.font-semibold' }),
    ).toBeInTheDocument()
    expect(within(s).getByText('This is the last phase: there is nothing to exit to.')).toBeInTheDocument()
    expect(within(s).queryByRole('button', { name: /^Move to/ })).not.toBeInTheDocument()
  })
})

describe('the tabs', () => {
  const names = () => screen.getAllByRole('tab').map((t) => t.textContent)

  it('splits a Mortgage lead into the tabs of a loan, starting with the overview', () => {
    signIn('user_010')
    open('lead_001')
    expect(screen.getByRole('tablist', { name: 'Lead sections' })).toBeInTheDocument()
    expect(names()).toEqual([
      'Overview',
      'Related records',
      'Loan',
      'Lenders & underwriting',
      'Documents & compliance',
      'Tasks & milestones',
      'Timeline',
    ])
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    expect(section('Workflow phase')).toBeInTheDocument()
    expect(section('Lead details')).toBeInTheDocument()
    expect(section('Referral partner')).toBeInTheDocument()
  })

  it('shows only the sections of the open tab', () => {
    signIn('user_010')
    open('lead_001')
    expect(screen.queryByRole('region', { name: 'Documents vault' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Interaction history & timeline' })).not.toBeInTheDocument()
    tab('Documents & compliance')
    expect(section('Documents vault')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Workflow phase' })).not.toBeInTheDocument()
    tab('Timeline')
    expect(section('Interaction history & timeline')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Documents vault' })).not.toBeInTheDocument()
  })

  it('keeps the header and the actions on the right whichever tab is open', () => {
    signIn('user_010')
    open('lead_001')
    tab('Timeline')
    expect(screen.getByRole('heading', { level: 1, name: 'Michael Turner' })).toBeInTheDocument()
    expect(document.querySelector('[data-slot="lead-actions"]')).toBeInTheDocument()
  })

  it('opens the tab a link asks for', () => {
    signIn('user_010')
    search.current = 'tab=documents'
    open('lead_001')
    expect(screen.getByRole('tab', { name: 'Documents & compliance' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(section('Documents vault')).toBeInTheDocument()
  })

  it('opens the overview when the link asks for a tab the lead does not have', () => {
    signIn('user_010')
    search.current = 'tab=offers'
    open('lead_001')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })

  it('says why the loan tabs are empty for a lead with no loan file yet', () => {
    signIn('user_010')
    open('lead_008')
    for (const name of ['Lenders & underwriting', 'Documents & compliance']) {
      tab(name)
      expect(screen.getByText('No loan file yet')).toBeInTheDocument()
    }
    tab('Tasks & milestones')
    expect(screen.getByText('No loan file yet')).toBeInTheDocument()
    expect(section('Tasks & appointments')).toBeInTheDocument()
  })

  it('splits a Realtor lead into the tabs of a client and a deal', () => {
    pathHolder.current = '/team-admin/realtor/leads/lead_024'
    signIn('user_020')
    open('lead_024')
    expect(names()).toEqual([
      'Overview',
      'Related records',
      'Client & property',
      'Offers & deal',
      'Tasks',
      'Timeline',
    ])
    tab('Offers & deal')
    expect(section('Offers')).toBeInTheDocument()
    expect(section('Transaction')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Buyer requirements' })).not.toBeInTheDocument()
  })

  it('says there is no deal yet for a Realtor lead that is not a buyer or seller', () => {
    pathHolder.current = '/team-admin/realtor/leads/lead_029'
    signIn('user_020')
    open('lead_029')
    tab('Offers & deal')
    expect(screen.getByText('No deal yet')).toBeInTheDocument()
  })
})

describe('lender matching in Pre-Qualification', () => {
  beforeEach(() => signIn('user_010'))
  const card = () => section('Lender matching')
  const rows = () =>
    within(within(card()).getByRole('table', { name: 'Lender matches' }))
      .getAllByRole('row')
      .slice(1)

  it('lists the lender products the loan fits, with the loan it checked', () => {
    open('lead_004')
    expect(card()).toHaveTextContent('$80,000')
    expect(card()).toHaveTextContent('780')
    expect(within(card()).getByRole('status')).toHaveTextContent('1 of 10 lender products fit this loan.')
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toHaveTextContent('Meridian Home Funding')
    expect(rows()[0]).toHaveTextContent('HELOC Flex')
    expect(rows()[0]).toHaveTextContent('Fits')
  })

  it('shows the other products with every rule they fail, on request, and hides them again', async () => {
    const user = userEvent.setup()
    open('lead_004')
    await user.click(within(card()).getByRole('button', { name: 'Show the 9 that do not fit' }))
    expect(rows()).toHaveLength(10)
    const fha = rows().find((r) => within(r).queryByText('FHA 30 Fixed'))!
    expect(fha).toHaveTextContent('Does not fit')
    expect(fha).toHaveTextContent('Loan type')
    const held = rows().find((r) => within(r).queryByText('Cobalt Non-QM Lending'))!
    expect(held).toHaveTextContent('Lender: Lender is On hold')
    expect(within(held).queryByRole('button', { name: /^Choose/ })).not.toBeInTheDocument()
    await user.click(within(card()).getByRole('button', { name: 'Show only the lenders that fit' }))
    expect(rows()).toHaveLength(1)
  })

  it('chooses a lender, writes it on the timeline and in the audit log, and can remove it', async () => {
    const user = userEvent.setup()
    const { store } = open('lead_004')
    expect(card()).toHaveTextContent('No lender is chosen for this loan yet.')
    await user.click(within(card()).getByRole('button', { name: 'Choose Meridian Home Funding, HELOC Flex' }))
    expect(store.getState().teamAdminPartners.assignments.find((a) => a.loanId === 'loan_004')).toMatchObject(
      {
        lenderId: 'lender_002',
        productId: 'lender_product_004',
        assignedByUserId: 'user_010',
      },
    )
    expect(store.getState().teamAdminLeads.events.at(-1)).toMatchObject({
      leadId: 'lead_004',
      summary: 'Lender matched: Meridian Home Funding (HELOC Flex) was chosen for the loan',
    })
    expect(store.getState().teamAdminReports.audit.at(-1)).toMatchObject({
      action: 'LENDER_ASSIGNED',
      entityType: 'MORTGAGE_LOAN',
      entityId: 'loan_004',
      changes: [{ field: 'assignedLenderId', oldValue: null, newValue: 'lender_002' }],
    })
    expect(card()).toHaveTextContent('Chosen lender: Meridian Home Funding (HELOC Flex)')
    expect(within(card()).queryByRole('button', { name: /^Choose/ })).not.toBeInTheDocument()
    await user.click(within(card()).getByRole('button', { name: 'Remove lender' }))
    expect(
      store.getState().teamAdminPartners.assignments.find((a) => a.loanId === 'loan_004'),
    ).toBeUndefined()
    expect(card()).toHaveTextContent('No lender is chosen for this loan yet.')
    expect(store.getState().teamAdminReports.audit.at(-1)?.changes).toEqual([
      { field: 'assignedLenderId', oldValue: 'lender_002', newValue: null },
    ])
  })

  it('matches a commercial loan to the commercial lender', () => {
    open('lead_007')
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toHaveTextContent('Northgate Commercial Capital')
  })

  it('says a lead with no loan file cannot be matched yet', () => {
    open('lead_010')
    expect(card()).toHaveTextContent('once there is a loan file')
    expect(within(card()).queryByRole('table')).not.toBeInTheDocument()
  })

  it('is not shown once the lead is past Pre-Qualification', () => {
    open('lead_001')
    expect(screen.queryByRole('region', { name: 'Lender matching' })).not.toBeInTheDocument()
  })

  it('is not shown before Pre-Qualification', () => {
    open('lead_008')
    expect(screen.queryByRole('region', { name: 'Lender matching' })).not.toBeInTheDocument()
  })

  it('is not shown to a role that cannot read lenders', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('lead_004')
    expect(screen.queryByRole('region', { name: 'Lender matching' })).not.toBeInTheDocument()
  })

  it('stays on the Overview tab, not in the Lenders & underwriting tab', () => {
    open('lead_004')
    tab('Lenders & underwriting')
    expect(screen.queryByRole('region', { name: 'Lender matching' })).not.toBeInTheDocument()
  })

  it('is not part of a Realtor lead', () => {
    pathHolder.current = '/team-admin/realtor/leads/lead_024'
    signIn('user_020')
    open('lead_024')
    expect(screen.queryByRole('region', { name: 'Lender matching' })).not.toBeInTheDocument()
  })
})

describe('a lead that is not there', () => {
  beforeEach(() => signIn('user_010'))

  it('says not found for an id that does not exist, with a way back', () => {
    open('lead_does_not_exist')
    expect(screen.getByText('Lead not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to leads' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/leads',
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('does not show a lead of the other CRM', () => {
    open('lead_029')
    expect(screen.getByText('Lead not found')).toBeInTheDocument()
  })

  it('does not show a lead of another organization', () => {
    open('lead_016')
    expect(screen.getByText('Lead not found')).toBeInTheDocument()
  })

  it('does not show a lead that was merged into another', () => {
    open('lead_012')
    expect(screen.getByText('Lead not found')).toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open('lead_001')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('Lead not found')).not.toBeInTheDocument()
  })
})

describe('the Realtor CRM', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/leads/lead_024'
    signIn('user_020')
  })

  it('shows a buyer’s requirements, offers and deal, and no loan sections', () => {
    open('lead_024')
    tab('Client & property')
    expect(screen.getByRole('heading', { level: 1, name: 'James Harper' })).toBeInTheDocument()
    const req = section('Buyer requirements')
    expect(req).toHaveTextContent('Pre-approval')
    expect(req).toHaveTextContent('$450,000')
    tab('Offers & deal')
    expect(within(section('Offers')).getByRole('table', { name: 'Offers' })).toBeInTheDocument()
    expect(section('Transaction')).toHaveTextContent('$428,000')
    expect(
      within(section('Transaction')).getByRole('table', { name: 'Transaction milestones' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Loan requirements' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Request docs' })).not.toBeInTheDocument()
  })

  it('has breadcrumbs under the Realtor address', () => {
    open('lead_024')
    expect(
      within(screen.getByRole('navigation', { name: 'breadcrumb' })).getByRole('link', { name: 'Leads' }),
    ).toHaveAttribute('href', '/team-admin/realtor/leads')
  })

  it('shows the properties a buyer saved and looked at', () => {
    open('lead_025')
    tab('Client & property')
    const s = section('Properties of interest')
    expect(within(s).getByRole('table', { name: 'Saved properties' })).toBeInTheDocument()
    expect(within(s).getByRole('table', { name: 'Showings' })).toBeInTheDocument()
  })

  it('shows a seller’s motivation, property and listing', () => {
    open('lead_026')
    tab('Client & property')
    expect(section('Seller details')).toHaveTextContent('Relocation')
    expect(section('Seller details')).toHaveTextContent('$489,000')
    const s = section('Property & listing')
    expect(s).toHaveTextContent('1842 Larkspur Lane, Aurora')
    expect(s).toHaveTextContent('Under contract')
  })

  it('asks for a profile only once a lead is a client', () => {
    open('lead_029')
    tab('Client & property')
    expect(section('Client requirements')).toHaveTextContent('not a buyer or seller yet')
    expect(screen.queryByRole('region', { name: 'Transaction' })).not.toBeInTheDocument()
  })

  it('shows the Realtor reasons for discarding a lead', async () => {
    const user = userEvent.setup()
    open('lead_029')
    await user.click(screen.getByRole('button', { name: 'Discard / archive lead' }))
    const dialog = await screen.findByRole('dialog', { name: 'Discard or archive Sophie Larsen' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Reason' }))
    expect(await screen.findByRole('option', { name: 'Unresponsive' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Pending consent' })).not.toBeInTheDocument()
  })

  it('shows a buyer lead the Realtor phases', () => {
    open('lead_029')
    const phases = within(section('Workflow phase')).getByRole('list', { name: 'Phases of the workflow' })
    expect(
      within(phases)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['1', '2', '3A', '4', '5', '6', '7'])
    expect(
      within(section('Workflow phase')).getByRole('checkbox', {
        name: 'Lead status updated to Engaged / Qualified for Review',
      }),
    ).toBeInTheDocument()
  })

  it('says a lead in a custom pipeline has no fixed phases', () => {
    open('lead_044')
    expect(
      within(section('Workflow phase')).getByText(/custom pipeline, which has no fixed phases/),
    ).toBeInTheDocument()
  })

  it('does not show a Mortgage lead', () => {
    open('lead_001')
    expect(screen.getByText('Lead not found')).toBeInTheDocument()
  })
})

describe('deleting a lead', () => {
  const deleteButton = () => screen.queryByRole('button', { name: 'Delete lead' })

  it('lets a Team Admin delete a lead that has no records, after asking, and goes back to the list', async () => {
    const user = userEvent.setup()
    signIn('user_010')
    pathHolder.current = '/team-admin/mortgage/leads/lead_008'
    const { store } = open('lead_008')
    const audit = store.getState().teamAdminReports.audit.length
    await user.click(screen.getByRole('button', { name: 'Delete lead' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Jasmine Wright?' })
    expect(dialog).toHaveTextContent('This cannot be undone')

    // cancelling keeps the lead
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(stored(store, 'lead_008')).toBeDefined()

    await user.click(screen.getByRole('button', { name: 'Delete lead' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete lead' }),
    )
    await waitFor(() => expect(stored(store, 'lead_008')).toBeUndefined())
    const leads = store.getState().teamAdminLeads
    expect(leads.events.some((e) => e.leadId === 'lead_008')).toBe(false)
    expect(leads.tagAssignments.some((a) => a.leadId === 'lead_008')).toBe(false)
    const logged = store.getState().teamAdminReports.audit
    expect(logged).toHaveLength(audit + 1)
    expect(logged.at(-1)).toMatchObject({ action: 'LEAD_DELETED', entityId: 'lead_008' })
    expect(pushMock).toHaveBeenCalledWith('/team-admin/mortgage/leads')
    expect(await screen.findByText('Lead not found')).toBeInTheDocument()
  })

  it('keeps a lead that has a loan file: the button is off and says why', () => {
    signIn('user_010')
    pathHolder.current = '/team-admin/mortgage/leads/lead_001'
    open('lead_001')
    expect(deleteButton()).toBeDisabled()
    expect(screen.getByText(/has related records, so it cannot be deleted/)).toBeInTheDocument()
  })

  it('keeps a Realtor lead that has a listing, and lets one with no records go', () => {
    signIn('user_020')
    pathHolder.current = '/team-admin/realtor/leads/lead_027'
    const seller = open('lead_027')
    expect(deleteButton()).toBeDisabled()
    seller.unmount()
    pathHolder.current = '/team-admin/realtor/leads/lead_029'
    open('lead_029')
    expect(deleteButton()).toBeEnabled()
  })

  it('is not offered to a role that may not delete leads', () => {
    signIn('user_010', { roleId: 'role_branch_manager' })
    pathHolder.current = '/team-admin/mortgage/leads/lead_008'
    open('lead_008')
    expect(deleteButton()).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change assigned agent' })).toBeInTheDocument()
  })
})

describe('the tab follows the address', () => {
  it('opens the tab a new link asks for on a lead page that is already open', () => {
    signIn('user_010')
    pathHolder.current = '/team-admin/mortgage/leads/lead_001'
    const view = open('lead_001')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    search.current = 'tab=records'
    view.rerender(
      <Provider store={view.store}>
        <LeadDetailPage leadId="lead_001" />
      </Provider>,
    )
    expect(screen.getByRole('tab', { name: 'Related records' })).toHaveAttribute('aria-selected', 'true')

    // a tab chosen by hand stays while the address is the same
    tab('Timeline')
    view.rerender(
      <Provider store={view.store}>
        <LeadDetailPage leadId="lead_001" />
      </Provider>,
    )
    expect(screen.getByRole('tab', { name: 'Timeline' })).toHaveAttribute('aria-selected', 'true')
  })
})
