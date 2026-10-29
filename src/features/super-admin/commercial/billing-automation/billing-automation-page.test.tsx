import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { summarizeAutomation } from '@/features/super-admin/commercial/billing-automation/automation'
import { BillingAutomationPage } from '@/features/super-admin/commercial/billing-automation/billing-automation-page'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'
import { selectBillingExecutions, selectBillingRules } from '@/redux/commercial/commercial-slice'

const data = (crm: 'mortgage' | 'realtor') => initialCrmCommercialData(crm)
const RULES = (label: string) => `Billing rules of the ${label}`
const RUNS = (label: string) => `Billing executions of the ${label}`

async function actions(user: ReturnType<typeof userEvent.setup>, rule: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${rule}` }))
}

describe('BillingAutomationPage', () => {
  it('names the page and the CRM', () => {
    renderWithStore(<BillingAutomationPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Billing Automation' })).toBeInTheDocument()
    expect(screen.getByText('Commercial Management')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it('shows cards that match the rules and the history', () => {
    renderWithStore(<BillingAutomationPage crm="mortgage" />)
    const d = data('mortgage')
    const s = summarizeAutomation(d.rules, d.executions)
    expect(cardValue('Billing rules')).toBe(String(s.totalRules))
    expect(cardValue('Active rules')).toBe(String(s.activeRules))
    expect(cardValue('Scheduled jobs')).toBe(String(s.scheduledJobs))
    expect(cardValue('Successful runs')).toBe(String(s.succeededRuns))
    expect(cardValue('Failed runs')).toBe(String(s.failedRuns))
    expect(cardValue('Upcoming billing events')).toBe(String(s.upcoming))
  })

  it('keeps each CRM’s rules and history apart', () => {
    const { unmount } = renderWithStore(<BillingAutomationPage crm="mortgage" />)
    expect(screen.getByText('Annual Enterprise renewals')).toBeInTheDocument()
    unmount()
    renderWithStore(<BillingAutomationPage crm="realtor" />)
    expect(screen.getByText('Trial ending: convert to paid')).toBeInTheDocument()
    expect(screen.queryByText('Annual Enterprise renewals')).not.toBeInTheDocument()
    expect(cardValue('Billing rules')).toBe(String(data('realtor').rules.length))
  })

  it('lists the rules with their type, trigger and status', () => {
    renderWithStore(<BillingAutomationPage crm="mortgage" />)
    expect(rows(RULES('Mortgage CRM'))).toHaveLength(8)
    expect(screen.getByText('Showing 1 to 8 of 9 rules')).toBeInTheDocument()
    expect(screen.getByText('Billing anomaly detection').closest('tr')).toHaveTextContent('Paused')
  })

  it('filters by status and type, searches, and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderWithStore(<BillingAutomationPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Rule status' }))
    await user.click(await screen.findByRole('option', { name: 'Paused' }))
    expect(rows(RULES('Mortgage CRM'))).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.click(screen.getByRole('combobox', { name: 'Rule type' }))
    await user.click(await screen.findByRole('option', { name: 'Payment retry' }))
    expect(rows(RULES('Mortgage CRM'))).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Reset filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search rules' }), 'zzz-nothing')
    expect(screen.getByText('No rules match')).toBeInTheDocument()
  })

  it('opens a rule with its schedule and its recent runs', async () => {
    const user = userEvent.setup()
    renderWithStore(<BillingAutomationPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'Monthly subscription billing' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Monthly on the 1st at 06:00 UTC')).toBeInTheDocument()
    expect(within(sheet).getByRole('heading', { name: 'Recent runs' })).toBeInTheDocument()
    expect(within(sheet).getAllByText(/done, \d+ failed/).length).toBeGreaterThan(0)
  })

  describe('the execution history', () => {
    it('lists every run and filters by result', async () => {
      const user = userEvent.setup()
      renderWithStore(<BillingAutomationPage crm="mortgage" />)
      await user.click(screen.getByRole('tab', { name: 'Execution history' }))
      const total = data('mortgage').executions.length
      expect(screen.getByText(new RegExp(`of ${total} runs`))).toBeInTheDocument()
      await user.click(screen.getByRole('combobox', { name: 'Result' }))
      await user.click(await screen.findByRole('option', { name: 'Failed' }))
      const failed = data('mortgage').executions.filter((e) => e.status === 'FAILED').length
      expect(screen.getByText(new RegExp(`of ${failed} runs?`))).toBeInTheDocument()
    })

    it('filters by rule and by date', async () => {
      const user = userEvent.setup()
      renderWithStore(<BillingAutomationPage crm="mortgage" />)
      await user.click(screen.getByRole('tab', { name: 'Execution history' }))
      await user.click(screen.getByRole('combobox', { name: 'Rule' }))
      await user.click(await screen.findByRole('option', { name: 'Monthly subscription billing' }))
      const mine = data('mortgage').executions.filter((e) => e.ruleId === data('mortgage').rules[0].id).length
      expect(screen.getByText(new RegExp(`of ${mine} runs?`))).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))
      await user.click(screen.getByRole('combobox', { name: 'Run date' }))
      await user.click(await screen.findByRole('option', { name: 'Last 30 days' }))
      expect(rows(RUNS('Mortgage CRM')).length).toBeGreaterThan(0)
    })
  })

  describe('creating and editing a rule', () => {
    it('shows what is missing and creates nothing', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<BillingAutomationPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New rule' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
      expect(await within(dialog).findByText('Enter a rule name')).toBeInTheDocument()
      expect(within(dialog).getByText('Say what starts the rule')).toBeInTheDocument()
      expect(selectBillingRules(store.getState(), 'mortgage')).toHaveLength(9)
    })

    it('rejects an hour that is not from 0 to 23', async () => {
      const user = userEvent.setup()
      renderWithStore(<BillingAutomationPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New rule' }))
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Rule name'), 'Late rule')
      await user.type(within(dialog).getByLabelText('Trigger or condition'), 'Always')
      await user.clear(within(dialog).getByLabelText('Run hour (UTC)'))
      await user.type(within(dialog).getByLabelText('Run hour (UTC)'), '24')
      await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
      expect(await within(dialog).findByText('Use an hour from 0 to 23')).toBeInTheDocument()
    })

    it('refuses a name another rule has', async () => {
      const user = userEvent.setup()
      renderWithStore(<BillingAutomationPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New rule' }))
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Rule name'), 'monthly subscription billing')
      await user.type(within(dialog).getByLabelText('Trigger or condition'), 'Always')
      await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
      expect(await within(dialog).findByText('Another rule already has this name')).toBeInTheDocument()
    })

    it('adds a rule to this CRM only, with its next run worked out', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<BillingAutomationPage crm="mortgage" />)
      await user.click(screen.getByRole('button', { name: 'New rule' }))
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Rule name'), 'Weekly digest')
      await user.type(within(dialog).getByLabelText('Trigger or condition'), 'Every Monday')
      await user.click(within(dialog).getByRole('combobox', { name: 'Billing frequency' }))
      await user.click(await screen.findByRole('option', { name: 'Weekly' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add rule' }))
      await waitFor(() => expect(selectBillingRules(store.getState(), 'mortgage')).toHaveLength(10))
      const added = selectBillingRules(store.getState(), 'mortgage').at(-1)!
      expect(added).toMatchObject({
        name: 'Weekly digest',
        crm: 'mortgage',
        frequency: 'WEEKLY',
        status: 'ACTIVE',
        nextRunAt: '2026-10-26T06:00:00Z',
      })
      expect(selectBillingRules(store.getState(), 'realtor')).toHaveLength(7)
    })

    it('edits a rule', async () => {
      const user = userEvent.setup()
      const { store } = renderWithStore(<BillingAutomationPage crm="mortgage" />)
      await actions(user, 'Monthly subscription billing')
      await user.click(await screen.findByRole('menuitem', { name: 'Edit rule' }))
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Run hour (UTC)'))
      await user.type(within(dialog).getByLabelText('Run hour (UTC)'), '9')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(selectBillingRules(store.getState(), 'mortgage')[0].runHourUtc).toBe(9))
      expect(selectBillingRules(store.getState(), 'mortgage')[0].nextRunAt).toBe('2026-11-01T09:00:00Z')
    })
  })

  it('asks before pausing, pauses with no next run, and enables again straight away', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<BillingAutomationPage crm="mortgage" />)
    await actions(user, 'Renewal reminder seven days before')
    await user.click(await screen.findByRole('menuitem', { name: 'Pause rule' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(
      selectBillingRules(store.getState(), 'mortgage').find((r) => r.name.startsWith('Renewal reminder'))
        ?.status,
    ).toBe('ACTIVE')

    await actions(user, 'Renewal reminder seven days before')
    await user.click(await screen.findByRole('menuitem', { name: 'Pause rule' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Pause rule' }),
    )
    await waitFor(() => expect(cardValue('Active rules')).toBe('7'))
    expect(
      selectBillingRules(store.getState(), 'mortgage').find((r) => r.name.startsWith('Renewal reminder'))
        ?.nextRunAt,
    ).toBeNull()

    await actions(user, 'Renewal reminder seven days before')
    await user.click(await screen.findByRole('menuitem', { name: 'Enable rule' }))
    await waitFor(() => expect(cardValue('Active rules')).toBe('8'))
  })

  it('simulates "Run now" after a confirmation: a manual entry, and no invoice or payment', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<BillingAutomationPage crm="mortgage" />)
    const before = selectBillingExecutions(store.getState(), 'mortgage').length
    await actions(user, 'Monthly subscription billing')
    await user.click(await screen.findByRole('menuitem', { name: 'Run now' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(within(confirm).getByText(/only simulates a run/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Run now' }))
    await waitFor(() =>
      expect(selectBillingExecutions(store.getState(), 'mortgage')).toHaveLength(before + 1),
    )
    expect(selectBillingExecutions(store.getState(), 'mortgage').at(-1)).toMatchObject({
      trigger: 'MANUAL',
      itemsProcessed: 0,
    })
    expect(store.getState().commercial.byCrm.mortgage.invoices).toHaveLength(data('mortgage').invoices.length)
    expect(selectBillingExecutions(store.getState(), 'realtor')).toHaveLength(
      data('realtor').executions.length,
    )
    await user.click(screen.getByRole('tab', { name: 'Execution history' }))
    expect(screen.getByText(new RegExp(`of ${before + 1} runs`))).toBeInTheDocument()
  })
})
