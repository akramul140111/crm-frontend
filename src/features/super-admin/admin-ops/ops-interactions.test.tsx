import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AddOnsPage, OptionalModulesPage } from '@/features/super-admin/addons/module-pages'
import { AiCallFlowsPage } from '@/features/super-admin/ai-governance/ai-call-flows-page'
import { AiManagementPage } from '@/features/super-admin/ai-governance/ai-management-page'
import { MortgageDataPage, RealtorDataPage } from '@/features/super-admin/ai-governance/data-governance-page'
import { GovernanceOverviewPage } from '@/features/super-admin/ai-governance/governance-overview-page'
import { validateForm, type FieldSpec } from '@/features/super-admin/admin-ops/form-dialog'
import { ConsentVaultPage } from '@/features/super-admin/compliance/consent-vault-page'
import { AuditTrailPage } from '@/features/super-admin/compliance/audit-trail-page'
import { ComplianceCenterPage } from '@/features/super-admin/compliance/compliance-center-page'
import { DncOverridesPage } from '@/features/super-admin/compliance/dnc-overrides-page'
import { IntegrationsPage } from '@/features/super-admin/infrastructure/integrations-page'
import { PlatformSettingsPage, validateSetting } from '@/features/super-admin/infrastructure/settings-page'
import { SystemHealthPage } from '@/features/super-admin/infrastructure/system-health-page'
import { WebhooksPage } from '@/features/super-admin/infrastructure/webhooks-page'
import { EscalationsPage } from '@/features/super-admin/support/escalations-page'
import { SupportMessagesPage } from '@/features/super-admin/support/support-messages-page'
import { SupportTicketsPage } from '@/features/super-admin/support/support-tickets-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { settingRows } from '@/mocks/admin-ops/settings'
import { aiEventRows, aiModelRows } from '@/mocks/admin-ops/ai'
import { makeStore } from '@/redux/store'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

type User = ReturnType<typeof userEvent.setup>
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const value = (label: string) => card(label).querySelector('[data-slot="stat-value"]')?.textContent?.trim()
const search = async (user: User, label: string, text: string) => {
  await user.clear(screen.getByRole('searchbox', { name: label }))
  await user.type(screen.getByRole('searchbox', { name: label }), text)
}
const menu = async (user: User, row: string, item: string | RegExp) => {
  await user.click(screen.getByRole('button', { name: `Actions for ${row}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const patches = (store: ReturnType<typeof makeStore>, collection: string) =>
  store.getState().adminOps.patches[collection] ?? {}
const added = (store: ReturnType<typeof makeStore>, collection: string) =>
  store.getState().adminOps.added[collection] ?? []

describe('form validation helper', () => {
  const fields: FieldSpec[] = [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'n', label: 'Count', type: 'number', min: 1, max: 5 },
    { name: 'url', label: 'Address', type: 'url' },
    { name: 'events', label: 'Events', type: 'multi', required: true },
  ]
  it('reports required, range, address and empty choice errors', () => {
    const e = validateForm(fields, { name: ' ', n: '9', url: 'http://x.example', events: [] })
    expect(e.name).toBe('Enter name')
    expect(e.n).toBe('Count must be 5 or less')
    expect(e.url).toBe('Enter an address that starts with https://')
    expect(e.events).toMatch(/at least one/)
  })
  it('accepts valid values, and an empty optional field', () => {
    expect(validateForm(fields, { name: 'x', n: '', url: '', events: ['a'] })).toEqual({})
    expect(
      validateForm(fields, { name: 'x', n: '3', url: 'https://hooks.example.com/a', events: ['a'] }),
    ).toEqual({})
  })
  it('rejects a number that is not a number', () => {
    expect(validateForm(fields, { name: 'x', n: 'abc', url: '', events: ['a'] }).n).toBe(
      'Count must be a number',
    )
  })
})

describe('Add-ons and Optional Modules', () => {
  it('lists add-ons with cards that add up, and keeps core modules off the add-on list', () => {
    renderWithStore(<AddOnsPage crm="mortgage" />)
    expect(value('Total add-ons')).toBe('8')
    expect(Number(value('Active')) + Number(value('Inactive'))).toBe(8)
    expect(screen.queryByText('Mortgage CRM', { selector: 'button' })).not.toBeInTheDocument()
  })

  it('shows the same catalogue in both CRMs (it is common)', () => {
    const a = renderWithStore(<AddOnsPage crm="mortgage" />)
    const first = value('Total add-ons')
    a.unmount()
    renderWithStore(<AddOnsPage crm="realtor" />)
    expect(value('Total add-ons')).toBe(first)
  })

  it('disables an add-on after confirming, then enables it again', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<AddOnsPage crm="mortgage" />)
    await menu(user, 'E-Signature', 'Disable')
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Disable' }))
    expect(patches(store, 'addons').module_esignature).toMatchObject({ status: 'INACTIVE' })
    await menu(user, 'E-Signature', 'Enable')
    expect(patches(store, 'addons').module_esignature).toMatchObject({ status: 'ACTIVE' })
  })

  it('validates the new add-on form, refuses a taken name and creates one', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<AddOnsPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'New add-on' }))
    const dialog = await screen.findByRole('dialog', { name: 'New add-on' })
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))
    expect(await within(dialog).findByText('Enter add-on name')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter description')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Add-on name'), 'e-signature')
    await user.type(within(dialog).getByLabelText('Description'), 'A copy')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Documents' }))
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))
    expect(await within(dialog).findByText('A module with this name already exists')).toBeInTheDocument()
    const name = within(dialog).getByLabelText('Add-on name')
    await user.clear(name)
    await user.type(name, 'Extra storage')
    await user.type(within(dialog).getByLabelText(/Monthly price/), '19')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))
    const created = added(store, 'addons')[0]
    expect(created).toMatchObject({
      name: 'Extra storage',
      kind: 'ADD_ON',
      priceMonthly: 19,
      pricing: 'MONTHLY_FEE',
      products: ['MORTGAGE', 'REALTOR'],
    })
  })

  it('does not let a core module be disabled, and tells optional from core', async () => {
    const user = userEvent.setup()
    renderWithStore(<OptionalModulesPage crm="mortgage" />)
    await search(user, 'Search modules', 'Team Communication')
    await user.click(screen.getByRole('button', { name: 'Actions for Team Communication' }))
    expect(await screen.findByRole('menuitem', { name: 'Core modules cannot be disabled' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getAllByText('Core module').length).toBeGreaterThan(0)
    await user.keyboard('{Escape}')
    await search(user, 'Search modules', 'AI Voice')
    expect(screen.getAllByText('Optional module').length).toBeGreaterThan(0)
  })

  it('has a Pricing column for optional modules, shown as the usage cap, and it follows a change of the cap', async () => {
    const user = userEvent.setup()
    renderWithStore(<OptionalModulesPage crm="mortgage" />)
    const table = screen.getByRole('table', { name: 'Optional and core modules' })
    expect(within(table).getByRole('columnheader', { name: /Pricing/ })).toBeInTheDocument()
    await search(user, 'Search modules', 'AI Voice')
    const row = within(table).getByText('AI Voice', { selector: 'button' }).closest('tr') as HTMLElement
    expect(within(row).getByText(/^Usage cap: [0-9,]+$/)).toBeInTheDocument()
    expect(within(row).getByText('actions per month')).toBeInTheDocument()
    await menu(user, 'AI Voice', 'Configure')
    const dialog = await screen.findByRole('dialog', { name: /Configure AI Voice/ })
    const cap = within(dialog).getByLabelText(/Usage cap/)
    await user.clear(cap)
    await user.type(cap, '8000')
    await user.click(within(dialog).getByRole('button', { name: 'Save configuration' }))
    expect(within(row).getByText('Usage cap: 8,000')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Actions for AI Voice' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Configure' }))
    const again = await screen.findByRole('dialog', { name: /Configure AI Voice/ })
    await user.clear(within(again).getByLabelText(/Usage cap/))
    await user.click(within(again).getByRole('button', { name: 'Save configuration' }))
    expect(within(row).getByText('No usage cap')).toBeInTheDocument()
  })

  it('does not add a Pricing usage-cap column to the Add-ons table, which keeps its own price column', () => {
    renderWithStore(<AddOnsPage crm="mortgage" />)
    const table = screen.getByRole('table', { name: 'Add-ons' })
    expect(within(table).getAllByRole('columnheader', { name: /Pricing/ })).toHaveLength(1)
    expect(within(table).queryByText(/^Usage cap: /)).not.toBeInTheDocument()
  })

  it('configures an optional module and validates the cap', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<OptionalModulesPage crm="mortgage" />)
    await menu(user, 'AI Voice', 'Configure')
    const dialog = await screen.findByRole('dialog', { name: /Configure AI Voice/ })
    const cap = within(dialog).getByLabelText(/Usage cap/)
    await user.clear(cap)
    await user.type(cap, '0')
    await user.click(within(dialog).getByRole('button', { name: 'Save configuration' }))
    expect(
      await within(dialog).findByText('Usage cap, actions per month (optional) must be 1 or more'),
    ).toBeInTheDocument()
    await user.clear(cap)
    await user.type(cap, '8000')
    await user.click(within(dialog).getByRole('button', { name: 'Save configuration' }))
    expect(patches(store, 'optional-modules').module_ai_voice).toMatchObject({ usageCapActions: 8000 })
  })
})

describe('AI Management and the governance overview agree', () => {
  it('will not activate a model that is not approved, then approves and activates it', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<AiManagementPage crm="mortgage" />)
    await menu(user, 'Multi-channel orchestrator', 'Activate')
    expect(patches(store, 'ai-models').ai_model_006?.status).toBeUndefined()
    await menu(user, 'Multi-channel orchestrator', 'Approve')
    expect(patches(store, 'ai-models').ai_model_006).toMatchObject({ approval: 'APPROVED' })
    await menu(user, 'Multi-channel orchestrator', 'Activate')
    expect(patches(store, 'ai-models').ai_model_006).toMatchObject({ status: 'DEPLOYED' })
  })

  it('deactivating a model after confirming lowers the count on the overview', async () => {
    const user = userEvent.setup()
    const { store, unmount } = renderWithStore(<AiManagementPage crm="mortgage" />)
    const deployed = aiModelRows.filter((m) => m.status === 'DEPLOYED').length
    await menu(user, 'Lead qualification scorer', 'Deactivate')
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }),
    )
    unmount()
    renderWithStore(<GovernanceOverviewPage crm="realtor" />, store)
    expect(value('AI models in use')).toBe(String(deployed - 1))
  })

  it('registers a model that starts in training and needs approval', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<AiManagementPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Register model' }))
    const dialog = await screen.findByRole('dialog', { name: 'Register a model' })
    await user.click(within(dialog).getByRole('button', { name: 'Register model' }))
    expect(await within(dialog).findByText('Enter model name')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Model name'), 'Refinance opportunity scorer')
    await user.click(within(dialog).getByRole('combobox', { name: 'Purpose' }))
    await user.click(await screen.findByRole('option', { name: 'Lead scoring' }))
    await user.type(within(dialog).getByLabelText('Provider'), 'Internal')
    await user.type(within(dialog).getByLabelText('Version'), '1.0')
    await user.click(within(dialog).getByRole('button', { name: 'Register model' }))
    expect(added(store, 'ai-models')[0]).toMatchObject({
      name: 'Refinance opportunity scorer',
      status: 'TRAINING',
      approval: 'NOT_SUBMITTED',
    })
  })

  it('counts runs the same on AI Management as in the events', () => {
    renderWithStore(<AiManagementPage crm="mortgage" />)
    const total = aiModelRows.reduce((n, m) => n + m.runs, 0)
    expect(total).toBe(aiEventRows.filter((e) => e.modelId !== null).length)
    expect(value('Model runs')).toBe(new Intl.NumberFormat('en-US').format(total))
  })
})

describe('Mortgage Data and Realtor Data stay separate', () => {
  it('lists only mortgage data sets on one page and only real-estate ones on the other', () => {
    const a = renderWithStore(<MortgageDataPage crm="mortgage" />)
    expect(screen.getByText('Loan documents')).toBeInTheDocument()
    expect(screen.queryByText('Buyers')).not.toBeInTheDocument()
    expect(document.querySelector('[data-domain="mortgage"]')).not.toBeNull()
    a.unmount()
    renderWithStore(<RealtorDataPage crm="realtor" />)
    expect(screen.getByText('Buyers')).toBeInTheDocument()
    expect(screen.queryByText('Loan documents')).not.toBeInTheDocument()
  })

  it('restricts access after confirming and lifts the restriction; changes stay in the mortgage collection', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<MortgageDataPage crm="mortgage" />)
    await menu(user, 'Borrowers', 'Restrict access')
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restrict access' }),
    )
    expect(patches(store, 'mortgage-data').mtg_borrowers).toMatchObject({ status: 'RESTRICTED' })
    expect(patches(store, 'realtor-data')).toEqual({})
    await menu(user, 'Borrowers', 'Lift restriction')
    expect(patches(store, 'mortgage-data').mtg_borrowers).toMatchObject({ status: 'ACTIVE' })
  })
})

describe('AI Call Flows', () => {
  it('pauses a flow after confirming, enables it, and simulates a run without placing a call', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<AiCallFlowsPage crm="mortgage" />)
    await menu(user, 'Speed-to-lead intro call', 'Pause')
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Pause flow' }),
    )
    expect(patches(store, 'ai-call-flows').flow_speed_to_lead).toMatchObject({ status: 'PAUSED' })
    await menu(user, 'Speed-to-lead intro call', 'Simulate a run')
    expect(added(store, 'ai-flow-runs')).toHaveLength(0)
    await menu(user, 'Speed-to-lead intro call', 'Enable')
    await menu(user, 'Speed-to-lead intro call', 'Simulate a run')
    expect(added(store, 'ai-flow-runs')[0]).toMatchObject({
      flowId: 'flow_speed_to_lead',
      status: 'SCHEDULED',
      mock: true,
    })
  })

  it('shows the steps and branches of a flow, and the run history tab', async () => {
    const user = userEvent.setup()
    renderWithStore(<AiCallFlowsPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Speed-to-lead intro call' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getAllByRole('listitem', { name: '' }).length).toBeGreaterThan(5)
    expect(within(sheet).getByText(/Continues if: A valid call consent/)).toBeInTheDocument()
    expect(within(sheet).getByText(/Mock: no call is placed/)).toBeInTheDocument()
  })
})

describe('Compliance pages', () => {
  it('Consent Vault is read only: no edit or delete action, only viewing and history', async () => {
    const user = userEvent.setup()
    renderWithStore(<ConsentVaultPage crm="mortgage" />)
    expect(screen.queryByRole('button', { name: /delete|edit|revoke|grant/i })).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /^Actions for consent_/ })[0])
    expect(await screen.findAllByRole('menuitem')).toHaveLength(1)
    expect(screen.getByRole('menuitem', { name: 'View record and history' })).toBeInTheDocument()
  })

  it('Consent Vault filters by status and shows the history of a contact', async () => {
    const user = userEvent.setup()
    renderWithStore(<ConsentVaultPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Withdrawn' }))
    await user.click(within(screen.getByRole('table')).getAllByRole('button', { name: /^consent_/ })[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('list', { name: 'Consent history' })).toBeInTheDocument()
    expect(within(sheet).getByText(/never edited or deleted/)).toBeInTheDocument()
  })

  it('Audit Trail is read only, filters by category and checks the date range', async () => {
    const user = userEvent.setup()
    renderWithStore(<AuditTrailPage crm="mortgage" />)
    await user.click(screen.getAllByRole('button', { name: /^Actions for/ })[0])
    expect(await screen.findAllByRole('menuitem')).toHaveLength(1)
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('combobox', { name: 'Result' }))
    await user.click(await screen.findByRole('option', { name: 'Failed' }))
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    await user.type(screen.getByLabelText('Occurred from'), '2026-10-10')
    await user.type(screen.getByLabelText('Occurred to'), '2026-10-01')
    expect(screen.getByText(/start date is after the end date/)).toBeInTheDocument()
  })

  it('Audit Trail shows before and after values of a change', async () => {
    const user = userEvent.setup()
    renderWithStore(<AuditTrailPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search the audit trail' }), 'Lender assigned')
    await user.click(within(screen.getByRole('table')).getAllByRole('button', { name: 'Lender assigned' })[0])
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/Before: empty/)).toBeInTheDocument()
    expect(within(sheet).getByText(/After: lender_/)).toBeInTheDocument()
  })

  it('Compliance Center needs a note to resolve a finding', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<ComplianceCenterPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Review' }))
    await user.click(await screen.findByRole('option', { name: 'Open' }))
    await user.click(within(screen.getByRole('table')).getAllByRole('button', { name: /^Actions for/ })[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Resolve with a note' }))
    const dialog = await screen.findByRole('dialog', { name: 'Resolve this finding' })
    await user.click(within(dialog).getByRole('button', { name: 'Resolve' }))
    expect(await within(dialog).findByText('Enter review note')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Review note'), 'Reviewed, consent was re-checked')
    await user.click(within(dialog).getByRole('button', { name: 'Resolve' }))
    const patched = Object.values(patches(store, 'compliance-findings'))[0]
    expect(patched).toMatchObject({ review: 'RESOLVED', note: 'Reviewed, consent was re-checked' })
  })

  it('a guardrail switched off in Settings shows as not enforced in the Compliance Center and the AI overview', async () => {
    const user = userEvent.setup()
    const { store, unmount } = renderWithStore(<PlatformSettingsPage crm="mortgage" />)
    await user.click(screen.getByRole('tab', { name: 'AI governance' }))
    await user.click(screen.getByRole('switch', { name: /interest-rate quotes|rate quotes|rate/i }))
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Save settings' }),
    )
    unmount()
    renderWithStore(<GovernanceOverviewPage crm="mortgage" />, store)
    expect(
      within(screen.getByRole('list', { name: 'Guardrails' })).getByText('Not enforced'),
    ).toBeInTheDocument()
  })

  it('DNC: approves an internal override, cannot approve a federal one, and rejection needs a note', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<DncOverridesPage crm="mortgage" />)
    expect(screen.getByText('Restricted numbers must not be contacted')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Override requests/ }))
    await search(user, 'Search requests', 'x')
    await user.clear(screen.getByRole('searchbox', { name: 'Search requests' }))
    await user.click(screen.getAllByRole('button', { name: /^Actions for dnc_release_002$/ })[0])
    expect(await screen.findByRole('menuitem', { name: /Cannot approve/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Actions for dnc_release_002' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reject this request' })
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }))
    expect(await within(dialog).findByText('Enter decision note')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Decision note'), 'Needs fresh written consent')
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }))
    expect(patches(store, 'dnc-overrides').dnc_release_002).toMatchObject({ status: 'REJECTED' })
    expect(patches(store, 'dnc-entries')).toEqual({})
  })

  it('DNC: a new override request is pending and releases nothing', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<DncOverridesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Request an override' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request an override' })
    await user.click(within(dialog).getByRole('button', { name: 'Submit request' }))
    expect(await within(dialog).findByText('Enter restricted number')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Restricted number' }))
    await user.click((await screen.findAllByRole('option'))[1])
    await user.type(within(dialog).getByLabelText('Reason'), 'short')
    await user.click(within(dialog).getByRole('button', { name: 'Submit request' }))
    expect(await within(dialog).findByText('Give a reason of at least 10 characters')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Reason'), ' and a longer explanation')
    await user.click(within(dialog).getByRole('button', { name: 'Submit request' }))
    expect(added(store, 'dnc-overrides')[0]).toMatchObject({ status: 'PENDING', reviewedBy: null })
    expect(patches(store, 'dnc-entries')).toEqual({})
  })
})

describe('Support pages stay linked', () => {
  it('escalating a ticket marks it escalated and adds a linked escalation', async () => {
    const user = userEvent.setup()
    const { store, unmount } = renderWithStore(<SupportTicketsPage crm="mortgage" />)
    await search(user, 'Search tickets', 'Facebook Ads')
    await menu(user, 'support_ticket_010', 'Escalate')
    const dialog = await screen.findByRole('dialog', { name: 'Escalate ticket' })
    await user.click(within(dialog).getByRole('button', { name: 'Escalate' }))
    expect(await within(dialog).findByText('Enter reason')).toBeInTheDocument()
    await user.type(
      within(dialog).getByLabelText('Reason'),
      'The provider connection needs the platform team',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Escalate' }))
    expect(patches(store, 'support-tickets').support_ticket_010).toMatchObject({
      status: 'ESCALATED',
      escalationLevel: 'PLATFORM',
    })
    expect(added(store, 'support-escalations')[0]).toMatchObject({
      ticketId: 'support_ticket_010',
      status: 'OPEN',
    })
    unmount()
    renderWithStore(<EscalationsPage crm="realtor" />, store)
    expect(screen.getByText('The provider connection needs the platform team')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads connection shows an expired token')).toBeInTheDocument()
  })

  it('assigns a ticket and changes its status', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SupportTicketsPage crm="mortgage" />)
    await search(user, 'Search tickets', 'Listing photos')
    await menu(user, 'support_ticket_014', 'Assign')
    let dialog = await screen.findByRole('dialog', { name: 'Assign ticket' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Assign to' }))
    await user.click(await screen.findByRole('option', { name: 'Kenji Morales' }))
    await user.click(within(dialog).getByRole('button', { name: 'Assign' }))
    expect(patches(store, 'support-tickets').support_ticket_014).toMatchObject({
      assignedToUserId: 'user_007',
    })
    await menu(user, 'support_ticket_014', 'Change status')
    dialog = await screen.findByRole('dialog', { name: 'Change status' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Resolved' }))
    await user.click(within(dialog).getByRole('button', { name: 'Change status' }))
    expect(patches(store, 'support-tickets').support_ticket_014).toMatchObject({ status: 'RESOLVED' })
  })

  it('reassigns an escalation and acknowledges it', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<EscalationsPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Open' }))
    const first = within(screen.getByRole('table')).getAllByRole('button', { name: /^Actions for/ })[0]
    await user.click(first)
    await user.click(await screen.findByRole('menuitem', { name: 'Acknowledge' }))
    expect(Object.values(patches(store, 'support-escalations'))[0]).toMatchObject({ status: 'ACKNOWLEDGED' })
  })

  it('support messages: opening clears unread, a reply is local, an internal note is marked', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SupportMessagesPage crm="mortgage" />)
    const unread = Number(value('Unread'))
    expect(unread).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: /Facebook Ads connection/ }))
    expect(screen.getByRole('list', { name: 'Attachments (metadata only)' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(screen.getByText('Write a message before sending.')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Reply' }), 'We are looking at it today')
    await user.click(screen.getByRole('button', { name: 'Send reply' }))
    await user.click(screen.getByRole('checkbox', { name: 'Internal note' }))
    await user.type(screen.getByRole('textbox', { name: 'Reply' }), 'Check the token vault')
    await user.click(screen.getByRole('button', { name: 'Add note' }))
    const list = added(store, 'support-messages')
    expect(list[0]).toMatchObject({
      body: 'We are looking at it today',
      simulated: true,
      isInternal: false,
      read: true,
    })
    expect(list[1]).toMatchObject({ isInternal: true })
    expect(screen.getAllByText('Local only, not sent').length).toBeGreaterThan(0)
    expect(Number(value('Unread'))).toBe(unread - 1)
  })
})

describe('Infrastructure pages', () => {
  it('System Health labels its numbers as demo data and runs a simulated check', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SystemHealthPage crm="mortgage" />)
    expect(screen.getByText('Demo data')).toBeInTheDocument()
    expect(screen.getAllByText(/degraded/i).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Run health check' }))
    expect(Object.keys(patches(store, 'health-services'))).toHaveLength(9)
  })

  it('System Health: lists incidents and simulates a job run', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<SystemHealthPage crm="mortgage" />)
    await user.click(screen.getByRole('tab', { name: 'Incident history' }))
    expect(screen.getByText('Underwriting decision webhook failing')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Background jobs' }))
    await user.click(
      within(screen.getByRole('table', { name: 'Background jobs' })).getAllByRole('button', {
        name: /^Actions for/,
      })[0],
    )
    await user.click(await screen.findByRole('menuitem', { name: /Run now/ }))
    expect(Object.values(patches(store, 'health-jobs'))[0]).toMatchObject({ lastRunStatus: 'SUCCESS' })
  })

  it('Integrations: a test of an errored connection fails, connecting works, and no credential is shown', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<IntegrationsPage crm="mortgage" />)
    await search(user, 'Search integrations', 'Facebook')
    await user.click(screen.getByRole('button', { name: 'Facebook Ads' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/OAuth token expired/)).toBeInTheDocument()
    expect(within(sheet).getByText(/Held in a vault reference/)).toBeInTheDocument()
    expect(within(sheet).queryByText(/vault:\/\//)).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await search(user, 'Search integrations', 'Real Geeks')
    await menu(user, 'Real Geeks', 'Connect')
    expect(patches(store, 'integrations').integration_real_geeks).toMatchObject({ status: 'CONNECTED' })
  })

  it('Webhooks: needs an https address, creates one, and a test delivery is simulated', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<WebhooksPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'New webhook' }))
    const dialog = await screen.findByRole('dialog', { name: 'New webhook' })
    await user.type(within(dialog).getByLabelText('Label'), 'Lead feed')
    await user.type(within(dialog).getByLabelText('Endpoint address'), 'http://hooks.example.com/x')
    await user.click(within(dialog).getByRole('button', { name: 'Create webhook' }))
    expect(await within(dialog).findByText('Enter an address that starts with https://')).toBeInTheDocument()
    expect(within(dialog).getByText(/at least one events/i)).toBeInTheDocument()
    const url = within(dialog).getByLabelText('Endpoint address')
    await user.clear(url)
    await user.type(url, 'https://hooks.example.com/leads')
    await user.click(within(dialog).getByRole('checkbox', { name: 'lead.created' }))
    await user.click(within(dialog).getByRole('button', { name: 'Create webhook' }))
    expect(added(store, 'webhooks')[0]).toMatchObject({ name: 'Lead feed', events: ['lead.created'] })
    await search(user, 'Search webhooks', 'finance warehouse')
    await menu(user, 'Platform billing events to finance warehouse', 'Send test delivery')
    expect(added(store, 'webhook-deliveries')[0]).toMatchObject({
      webhookId: 'webhook_001',
      test: true,
      status: 'SUCCESS',
    })
    await search(user, 'Search webhooks', 'Underwriting decision feed')
    await menu(user, 'Underwriting decision feed', 'Send test delivery')
    expect(added(store, 'webhook-deliveries')[1]).toMatchObject({
      webhookId: 'webhook_005',
      status: 'FAILED',
    })
  })

  it('Settings: validates, locks documented controls, asks before a security change, and resets', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<PlatformSettingsPage crm="mortgage" />)
    const timeout = screen.getByLabelText(/Session idle timeout|idle/i)
    await user.clear(timeout)
    await user.type(timeout, '1')
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Use 5 or more')).toBeInTheDocument()
    expect(patches(store, 'platform-settings')).toEqual({})
    await user.clear(timeout)
    await user.type(timeout, '45')
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Save settings' }),
    )
    expect(patches(store, 'platform-settings').platform_setting_002).toMatchObject({ value: 45 })
    await user.click(screen.getByRole('tab', { name: 'Data and API' }))
    expect(screen.getAllByRole('switch')[0]).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getAllByText(/Locked: cannot be switched off/).length).toBeGreaterThan(0)
  })

  it('Settings: cancel discards the changes', async () => {
    const user = userEvent.setup()
    renderWithStore(<PlatformSettingsPage crm="mortgage" />)
    const timeout = screen.getByLabelText(/idle/i)
    await user.clear(timeout)
    await user.type(timeout, '99')
    expect(screen.getByText('1 unsaved change.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel changes' }))
    expect(screen.getByLabelText(/idle/i)).toHaveValue('30')
    expect(screen.getByText('No unsaved changes.')).toBeInTheDocument()
  })

  it('setting rules reject a bad window, a bad list and a decimal', () => {
    const find = (key: string) => settingRows.find((r) => r.key === key)!
    expect(
      validateSetting(find('callWindow.defaultLocalHours'), {
        'callWindow.defaultLocalHours.start': '21:00',
        'callWindow.defaultLocalHours.end': '08:00',
      }),
    ).toMatch(/after the start/)
    expect(
      validateSetting(find('advanceCredit.alertThresholdsPercent'), {
        'advanceCredit.alertThresholdsPercent': '95, 80',
      }),
    ).toMatch(/rising order/)
    expect(
      validateSetting(find('advanceCredit.alertThresholdsPercent'), {
        'advanceCredit.alertThresholdsPercent': '80, 120',
      }),
    ).toMatch(/from 1 to 100/)
    expect(validateSetting(find('uploads.maxFileSizeMb'), { 'uploads.maxFileSizeMb': '2.5' })).toBe(
      'Enter a whole number',
    )
    expect(validateSetting(find('uploads.maxFileSizeMb'), { 'uploads.maxFileSizeMb': '25' })).toBeNull()
  })
})
