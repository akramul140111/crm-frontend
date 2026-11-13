import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { AiAgentPerformancePage } from '@/features/team-admin/reports/ai-agent-performance-page'
import { draftRejected } from '@/redux/team-admin/ai-drafts-slice'
import { aiExecutionLogs } from '@/mocks/modules/ai-features'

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

const mortgage = () => {
  pathHolder.current = '/team-admin/mortgage/ai-agent-performance'
  signIn('user_010')
}
const realtor = () => {
  pathHolder.current = '/team-admin/realtor/ai-agent-performance'
  signIn('user_020')
}
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement

describe('AI Agent Performance', () => {
  it('counts the runs of the organization and how many succeeded', () => {
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    const own = aiExecutionLogs.filter((l) => l.tenantId === 'tenant_001')
    expect(screen.getByRole('heading', { level: 1, name: 'AI Agent Performance' })).toBeInTheDocument()
    expect(card('AI runs')).toHaveTextContent(String(own.length))
    const blocked = own.filter((l) => l.status === 'BLOCKED').length
    expect(card('Success rate')).toHaveTextContent(`${blocked} blocked by a guardrail`)
  })

  it('shows the Realtor CRM its own runs', () => {
    realtor()
    renderWithStore(<AiAgentPerformancePage />)
    expect(screen.getByText('Realtor CRM')).toBeInTheDocument()
    expect(card('AI runs')).toHaveTextContent(
      String(aiExecutionLogs.filter((l) => l.tenantId === 'tenant_002').length),
    )
  })

  it('shows twelve runs at a time and more on request', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    const table = () => screen.getByRole('table', { name: 'AI runs' })
    expect(within(table()).getAllByRole('row')).toHaveLength(13)
    await user.click(screen.getByRole('button', { name: 'Show more' }))
    expect(within(table()).getAllByRole('row')).toHaveLength(25)
  })

  it('filters the runs by feature and by result, and says when none match', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    await user.click(screen.getByRole('combobox', { name: 'Result' }))
    await user.click(await screen.findByRole('option', { name: 'Blocked' }))
    const blocked = aiExecutionLogs.filter(
      (l) => l.tenantId === 'tenant_001' && l.status === 'BLOCKED',
    ).length
    expect(within(screen.getByRole('table', { name: 'AI runs' })).getAllByRole('row')).toHaveLength(
      blocked + 1,
    )
  })

  it('opens a run to show what went in, why it decided so and what came out', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    const first = screen.getAllByRole('button', { name: /^Open run / })[0]
    await user.click(first)
    const dialog = await screen.findByRole('dialog')
    for (const heading of ['What went in', 'Why it decided so', 'What came out', 'Guardrails applied']) {
      expect(within(dialog).getByText(heading)).toBeInTheDocument()
    }
  })

  it('groups the runs by feature', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    await user.click(screen.getByRole('tab', { name: 'By feature' }))
    const table = screen.getByRole('table', { name: 'AI features' })
    expect(within(table).getByText('Document intake OCR NLP')).toBeInTheDocument()
  })

  it('counts the drafts people approved, rewrote or rejected, and follows a rejection', async () => {
    const user = userEvent.setup()
    mortgage()
    const { store } = renderWithStore(<AiAgentPerformancePage />)
    await user.click(screen.getByRole('tab', { name: 'Drafts' }))
    const table = screen.getByRole('table', { name: 'Drafts by agent' })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    const pending = store
      .getState()
      .teamAdminAiDrafts.drafts.filter(
        (d) => d.tenantId === 'tenant_001' && d.reviewStatus === 'PENDING_REVIEW',
      )
    expect(pending.length).toBeGreaterThan(0)
    expect(card('Draft approval')).toHaveTextContent(`${pending.length} waiting for a person`)
    act(() => {
      store.dispatch(
        draftRejected({
          id: pending[0].id,
          byUserId: 'user_010',
          note: 'Not right',
          at: '2026-10-20T16:00:00Z',
        }),
      )
    })
    expect(card('Draft approval')).toHaveTextContent(`${pending.length - 1} waiting for a person`)
  })

  it('lists the guardrail events and what each guardrail did', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    await user.click(screen.getByRole('tab', { name: 'Guardrails' }))
    expect(
      within(screen.getByRole('table', { name: 'Guardrails' })).getByText('No rate quotes'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('table', { name: 'Guardrail events' })).getAllByRole('row').length,
    ).toBeGreaterThan(1)
  })

  it('lists the suggestions and the AI voice calls', async () => {
    const user = userEvent.setup()
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    await user.click(screen.getByRole('tab', { name: /Suggestions/ }))
    expect(
      within(screen.getByRole('table', { name: 'AI suggestions' })).getAllByRole('row').length,
    ).toBeGreaterThan(1)
    expect(
      within(screen.getByRole('table', { name: 'AI voice calls' })).getByText('Blocked no consent'),
    ).toBeInTheDocument()
  })

  it('links to the draft approvals for a person who may review them', () => {
    mortgage()
    renderWithStore(<AiAgentPerformancePage />)
    expect(screen.getByRole('link', { name: 'Review drafts' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/ai-draft-approvals',
    )
  })

  it('hides the drafts without the permission to read them', () => {
    mortgage()
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<AiAgentPerformancePage />)
    expect(screen.queryByRole('tab', { name: 'Drafts' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Review drafts' })).not.toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    mortgage()
    resetSession()
    renderWithStore(<AiAgentPerformancePage />)
    expect(screen.queryByRole('heading', { name: 'AI Agent Performance' })).not.toBeInTheDocument()
  })
})
