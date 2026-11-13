import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { draftPolicy } from '@/features/team-admin/communications/ai-drafts/draft-data'
import { OrganizationPreferencesPage } from '@/features/team-admin/organization/organization-preferences-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { selectOrganization } from '@/redux/team-admin/organization-slice'
import { selectReportsState } from '@/redux/team-admin/reports-slice'
import { selectTasksState } from '@/redux/team-admin/tasks-slice'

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
  pathHolder.current = `/team-admin/${crm}/organization-preferences`
  signIn(userId)
}
const prefs = (store: ReturnType<typeof renderWithStore>['store'], tenantId = 'tenant_001') =>
  selectOrganization(store.getState()).preferences[tenantId]
const aiSwitch = (name: string) =>
  within(screen.getByRole('list', { name: 'AI features' })).getByRole('switch', { name })
const reviewSwitch = (name: string) =>
  within(screen.getByRole('list', { name: 'Human review' })).getByRole('switch', { name })

describe('Organization Preferences', () => {
  it('shows the AI switches and the review rules of the organization, as the sample has them', () => {
    as('user_010')
    renderWithStore(<OrganizationPreferencesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Organization Preferences' })).toBeInTheDocument()
    for (const name of [
      'AI drafting',
      'Recommendations',
      'Nurture bot',
      'Call and message summaries',
      'AI voice calls',
    ]) {
      expect(aiSwitch(name)).toBeChecked()
    }
    for (const name of ['Review text message drafts', 'Review email drafts', 'Review voicemail scripts']) {
      expect(reviewSwitch(name)).toBeChecked()
    }
    expect(screen.getByText('The AI preferences are saved.', { exact: false })).toBeInTheDocument()
  })

  it('shows what each AI feature needs, and a feature on trial', () => {
    as('user_010')
    renderWithStore(<OrganizationPreferencesPage />)
    const list = screen.getByRole('list', { name: 'AI features' })
    expect(within(list).getByText('Trial')).toBeInTheDocument()
    expect(within(list).getAllByText('Active').length).toBeGreaterThan(0)
    expect(within(list).queryByText('Ask for it')).not.toBeInTheDocument()
  })

  it('keeps a feature off when the plan does not have its module, and says where to ask for it', () => {
    as('user_020', 'realtor')
    renderWithStore(<OrganizationPreferencesPage />)
    expect(aiSwitch('Nurture bot')).not.toBeChecked()
    expect(aiSwitch('Nurture bot')).toHaveAttribute('aria-disabled', 'true')
    expect(aiSwitch('AI voice calls')).toHaveAttribute('aria-disabled', 'true')
    expect(aiSwitch('AI drafting')).not.toHaveAttribute('aria-disabled', 'true')
    const links = within(screen.getByRole('list', { name: 'AI features' })).getAllByRole('link', {
      name: 'Ask for it',
    })
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveAttribute('href', '/team-admin/realtor/plan-seats-modules')
    expect(
      within(screen.getByRole('list', { name: 'AI features' })).getAllByText('Not on the plan'),
    ).toHaveLength(2)
  })

  it('switches a feature off, saves, and the AI draft pages follow', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationPreferencesPage />)
    await user.click(aiSwitch('AI drafting'))
    expect(screen.getByText('You have unsaved changes to the AI preferences.')).toBeInTheDocument()
    expect(prefs(store).aiToggles.drafting).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Save preferences' }))
    expect(prefs(store)).toMatchObject({
      aiToggles: { drafting: false, nurtureBot: true },
      updatedByUserId: 'user_010',
    })
    expect(draftPolicy('tenant_001', prefs(store)).drafting).toBe(false)
    expect(draftPolicy('tenant_001').drafting).toBe(true)
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'TENANT_SETTING_UPDATED',
      category: 'CONFIGURATION',
      entityType: 'TENANT_SETTING',
      changes: [{ field: 'aiToggles.drafting', oldValue: true, newValue: false }],
    })
    expect(screen.getByText(/Last changed .* by Emily Carter/)).toBeInTheDocument()
  })

  it('says AI drafting is off in the review card, and discards unsaved switches', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationPreferencesPage />)
    await user.click(aiSwitch('AI drafting'))
    expect(screen.getByText(/AI drafting is off, so there is nothing to review/)).toBeInTheDocument()
    await user.click(
      within(screen.getByRole('region', { name: 'Save preferences' })).getByRole('button', {
        name: 'Discard',
      }),
    )
    expect(aiSwitch('AI drafting')).toBeChecked()
    expect(prefs(store).aiToggles.drafting).toBe(true)
    expect(screen.getByRole('button', { name: 'Save preferences' })).toBeDisabled()
  })

  it('does not save a switch that was flipped back', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<OrganizationPreferencesPage />)
    await user.click(aiSwitch('Nurture bot'))
    await user.click(aiSwitch('Nurture bot'))
    expect(screen.getByRole('button', { name: 'Save preferences' })).toBeDisabled()
  })

  it('asks before review is turned off, and keeps it when the person cancels', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<OrganizationPreferencesPage />)
    await user.click(reviewSwitch('Review email drafts'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Stop reviewing these drafts?' })
    expect(
      within(dialog).getByText(/Email drafts will go out without a person’s approval/),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(reviewSwitch('Review email drafts')).toBeChecked()
  })

  it('turns review off after the question, warns, saves, and turns it back on without asking', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationPreferencesPage />)
    await user.click(reviewSwitch('Review voicemail scripts'))
    await user.click(await screen.findByRole('button', { name: 'Stop reviewing' }))
    expect(reviewSwitch('Review voicemail scripts')).not.toBeChecked()
    expect(screen.getByText(/No review: these go out without a person’s approval/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save preferences' }))
    expect(prefs(store).hitlRequired).toEqual({ smsDrafts: true, emailDrafts: true, voicemailScripts: false })
    expect(draftPolicy('tenant_001', prefs(store)).review.VOICEMAIL_SCRIPT).toBe(false)
    expect(selectReportsState(store.getState()).audit[0].changes).toEqual([
      { field: 'hitlRequired.voicemailScripts', oldValue: true, newValue: false },
    ])
    await user.click(reviewSwitch('Review voicemail scripts'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(reviewSwitch('Review voicemail scripts')).toBeChecked()
  })

  it('writes every changed switch of one save in a single audit entry', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationPreferencesPage />)
    await user.click(aiSwitch('Recommendations'))
    await user.click(aiSwitch('Call and message summaries'))
    await user.click(screen.getByRole('button', { name: 'Save preferences' }))
    const audit = selectReportsState(store.getState()).audit
    expect(audit).toHaveLength(1)
    expect(audit[0].changes.map((c) => c.field)).toEqual([
      'aiToggles.recommendations',
      'aiToggles.communicationSummarization',
    ])
  })

  it('lists the rules the platform always applies', () => {
    as('user_010')
    renderWithStore(<OrganizationPreferencesPage />)
    expect(
      within(screen.getByRole('list', { name: 'Platform guardrails' })).getAllByRole('listitem'),
    ).toHaveLength(3)
    expect(screen.getByText('The AI never quotes an interest rate.')).toBeInTheDocument()
  })

  it('shows the names an organization gave the task statuses', () => {
    as('user_020', 'realtor')
    renderWithStore(<OrganizationPreferencesPage />)
    const form = screen.getByRole('form', { name: 'Task status names' })
    expect(within(form).getByLabelText('Waiting')).toHaveValue('Waiting on Client')
    expect(within(form).getByLabelText('New')).toHaveValue('')
  })

  it('renames a status, which every task page then shows, and writes it in the audit log', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationPreferencesPage />)
    const form = screen.getByRole('form', { name: 'Task status names' })
    await user.type(within(form).getByLabelText('Waiting'), '  Waiting on Borrower ')
    await user.click(within(form).getByRole('button', { name: 'Save names' }))
    expect(selectTasksState(store.getState()).statusLabels.tenant_001).toEqual({
      WAITING: 'Waiting on Borrower',
    })
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'TENANT_SETTING_UPDATED',
      changes: [{ field: 'taskStatusLabels.WAITING', oldValue: null, newValue: 'Waiting on Borrower' }],
    })
    expect(within(form).getByRole('button', { name: 'Save names' })).toBeDisabled()
  })

  it('goes back to the standard name when a name is cleared', async () => {
    const user = userEvent.setup()
    as('user_020', 'realtor')
    const { store } = renderWithStore(<OrganizationPreferencesPage />)
    const form = screen.getByRole('form', { name: 'Task status names' })
    await user.clear(within(form).getByLabelText('Waiting'))
    await user.click(within(form).getByRole('button', { name: 'Save names' }))
    expect(selectTasksState(store.getState()).statusLabels.tenant_002).toEqual({})
    expect(selectReportsState(store.getState()).audit[0].changes).toEqual([
      { field: 'taskStatusLabels.WAITING', oldValue: 'Waiting on Client', newValue: null },
    ])
  })

  it('discards a name that was typed', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<OrganizationPreferencesPage />)
    const form = screen.getByRole('form', { name: 'Task status names' })
    await user.type(within(form).getByLabelText('New'), 'Fresh')
    await user.click(within(form).getByRole('button', { name: 'Discard' }))
    expect(within(form).getByLabelText('New')).toHaveValue('')
  })

  it('shows everything read only to a person who may not change it', () => {
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<OrganizationPreferencesPage />)
    expect(screen.getByText('You can read the preferences but not change them')).toBeInTheDocument()
    for (const s of screen.getAllByRole('switch')) expect(s).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('button', { name: 'Save preferences' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save names' })).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('form', { name: 'Task status names' })).getByLabelText('Waiting'),
    ).toBeDisabled()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<OrganizationPreferencesPage />)
    expect(screen.queryByRole('heading', { name: 'Organization Preferences' })).not.toBeInTheDocument()
  })
})
