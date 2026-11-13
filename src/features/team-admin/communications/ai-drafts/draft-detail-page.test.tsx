import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANNEL_LABEL } from '@/features/team-admin/communications/ai-drafts/draft-data'
import { AiDraftDetailPage } from '@/features/team-admin/communications/ai-drafts/draft-detail-page'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'
import { aiDrafts } from '@/mocks/modules/ai-features'
import { contacts } from '@/mocks/modules/lead-management'
import { draftRejected, type DraftChannel } from '@/redux/team-admin/ai-drafts-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

const open = (id: string) => renderWithStore(<AiDraftDetailPage draftId={id} />)
const draftOf = (id: string) => aiDrafts.find((d) => d.id === id)!
const contactOf = (id: string) => contacts.find((c) => c.id === draftOf(id).contactId)?.fullName as string
const hero = () => document.querySelector('[data-slot="draft-hero"]') as HTMLElement
const section = (name: string) => screen.getByRole('region', { name })
const stored = (store: ReturnType<typeof open>['store'], id: string) =>
  store.getState().teamAdminAiDrafts.drafts.find((d) => d.id === id)

describe('the top of a draft', () => {
  beforeEach(() => signIn('user_010'))

  it('says what the draft is, for whom, and where it stands', () => {
    open('ai_draft_010')
    const channel = draftOf('ai_draft_010').channel as DraftChannel
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: CHANNEL_LABEL[channel] + ' for ' + contactOf('ai_draft_010'),
      }),
    ).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Waiting for review')
    expect(hero()).toHaveTextContent('Written by AI')
    expect(hero()).toHaveTextContent('Written for')
  })

  it('shows the figures: when it was written, the checks, the contact’s permission and the decision', () => {
    open('ai_draft_010')
    const figures = within(hero()).getByLabelText('About the draft')
    expect(figures).toHaveTextContent('Written')
    expect(figures).toHaveTextContent('Safety checks')
    expect(figures).toHaveTextContent('All clear')
    expect(figures).toHaveTextContent('Contact permission')
    expect(figures).toHaveTextContent('Decision')
    expect(figures).toHaveTextContent('Nobody yet')
  })

  it('says a blocked draft failed its checks, naming them', () => {
    open('ai_draft_002')
    const figures = within(hero()).getByLabelText('About the draft')
    expect(figures).toHaveTextContent('2 failed')
    expect(figures).toHaveTextContent('Quotes an interest rate')
  })

  it('has breadcrumbs, a way back, and a link to the lead', () => {
    open('ai_draft_010')
    expect(
      within(screen.getByRole('navigation', { name: 'breadcrumb' })).getByRole('link', {
        name: 'AI Draft Approvals',
      }),
    ).toHaveAttribute('href', '/team-admin/mortgage/ai-draft-approvals')
    expect(within(hero()).getByRole('link', { name: 'Back to AI Draft Approvals' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/ai-draft-approvals',
    )
    expect(within(hero()).getByRole('link', { name: 'Open the lead' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/team-admin\/mortgage\/leads\/lead_\d+$/),
    )
  })

  it('links to the next draft waiting for a person, and to none when this is the last', () => {
    const { store } = open('ai_draft_010')
    const next = within(hero()).getByRole('link', { name: /Next draft waiting/ })
    expect(next.getAttribute('href')).toMatch(/^\/team-admin\/mortgage\/ai-draft-approvals\/ai_draft_\d+$/)
    expect(next.getAttribute('href')).not.toContain('ai_draft_010')
    // decide on every waiting draft: nothing is left to go to
    for (const d of store.getState().teamAdminAiDrafts.drafts.filter((x) => x.tenantId === 'tenant_001')) {
      if (d.reviewStatus === 'PENDING_REVIEW' || d.reviewStatus === 'BLOCKED_GUARDRAIL') {
        act(() => {
          store.dispatch(
            draftRejected({ id: d.id, byUserId: 'user_010', at: '2026-10-20T10:00:00Z', note: '' }),
          )
        })
      }
    }
    expect(within(hero()).queryByRole('link', { name: /Next draft waiting/ })).not.toBeInTheDocument()
  })
})

describe('how the draft reads', () => {
  beforeEach(() => signIn('user_010'))

  it('shows the text as the channel it is for', () => {
    open('ai_draft_010')
    const preview = document.querySelector('[data-slot="draft-preview"]') as HTMLElement
    expect(preview.getAttribute('data-channel')).toBe(draftOf('ai_draft_010').channel)
    expect(preview).toHaveTextContent(draftOf('ai_draft_010').body.slice(0, 20))
  })

  it('shows the rewrite in the preview as it is typed', () => {
    open('ai_draft_010')
    fireEvent.change(screen.getByRole('textbox', { name: 'Draft text' }), {
      target: { value: 'A new wording for the draft' },
    })
    expect(document.querySelector('[data-slot="draft-preview"]') as HTMLElement).toHaveTextContent(
      'A new wording for the draft',
    )
  })

  it('says nothing is written when the box is emptied', () => {
    open('ai_draft_010')
    fireEvent.change(screen.getByRole('textbox', { name: 'Draft text' }), { target: { value: '   ' } })
    expect(screen.getByText('Nothing written yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve with my changes' })).not.toBeInTheDocument()
  })
})

describe('deciding on a draft', () => {
  beforeEach(() => signIn('user_010'))

  it('shows a waiting draft with its text, checks, the AI run and a way to decide', () => {
    open('ai_draft_010')
    expect(screen.getByRole('textbox', { name: 'Draft text' })).toHaveValue(draftOf('ai_draft_010').body)
    expect(screen.getByText('This text passes every check.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How the AI wrote it' })).toBeInTheDocument()
    expect(screen.getByText('Conversation memory + template library')).toBeInTheDocument()
    expect(screen.getByText('Guardrails applied')).toBeInTheDocument()
    expect(screen.getByText('Tokens used')).toBeInTheDocument()
  })

  it('approves a waiting draft, records who decided, and says nothing was sent', async () => {
    const user = userEvent.setup()
    const { store } = open('ai_draft_010')
    expect(screen.getByText(/Approving does not send anything/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    expect(stored(store, 'ai_draft_010')).toMatchObject({
      reviewStatus: 'APPROVED',
      reviewedByUserId: 'user_010',
    })
    expect(hero()).toHaveTextContent('Approved')
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Draft text' })).not.toBeInTheDocument()
    expect(within(section('Decision')).getByText('Reviewed by')).toBeInTheDocument()
  })

  it('blocks a draft that breaks a guardrail: it names the rules and offers no plain approval', () => {
    open('ai_draft_002')
    expect(screen.getByRole('list', { name: 'Checks this text fails' })).toBeInTheDocument()
    expect(screen.getByText('Quotes an interest rate')).toBeInTheDocument()
    expect(screen.getByText('Guardrail: No rate quotes')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.getByText(/cannot be approved as written/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Guardrail events' })).toHaveTextContent(
      'Output contained an interest-rate quote',
    )
    expect(screen.getByRole('list', { name: 'Compliance checks' })).toHaveTextContent('RATE_QUOTE_DETECTED')
  })

  it('checks a rewrite as it is typed, and approves it only once it passes', async () => {
    const user = userEvent.setup()
    const { store } = open('ai_draft_002')
    const box = screen.getByRole('textbox', { name: 'Draft text' })
    fireEvent.change(box, { target: { value: 'I can lock you at 5.5% today.' } })
    expect(screen.getByRole('button', { name: 'Approve with my changes' })).toBeDisabled()
    expect(screen.getAllByText('Quotes an interest rate').length).toBeGreaterThan(0)
    fireEvent.change(box, { target: { value: 'Hi, do you have 15 minutes to talk this week?' } })
    expect(screen.getByText('Your wording passes every check.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve with my changes' }))
    expect(stored(store, 'ai_draft_002')).toMatchObject({
      reviewStatus: 'EDITED_AND_APPROVED',
      body: 'Hi, do you have 15 minutes to talk this week?',
      originalFlags: ['RATE_QUOTE_DETECTED', 'URGENCY_PRESSURE'],
    })
    // the page now shows the person's wording and what the AI first wrote
    expect(screen.getByText('What the AI wrote')).toBeInTheDocument()
    expect(screen.getByText(/I can lock you at 5.99%/)).toBeInTheDocument()
    expect(
      screen.getByText(/It tripped: Quotes an interest rate, Pressures with urgency/),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Approved text (rewritten by a person)' })).toBeInTheDocument()
  })

  it('rejects a draft, with a reason, and keeps the reason', async () => {
    const user = userEvent.setup()
    const { store } = open('ai_draft_002')
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    await user.type(screen.getByRole('textbox', { name: /Why is it rejected/ }), 'Quotes a rate')
    await user.click(screen.getByRole('button', { name: 'Reject draft' }))
    expect(stored(store, 'ai_draft_002')).toMatchObject({
      reviewStatus: 'REJECTED',
      rejectionNote: 'Quotes a rate',
    })
    expect(screen.getByText('Quotes a rate')).toBeInTheDocument()
    expect(hero()).toHaveTextContent('Rejected')
  })

  it('lets a person back out of a rejection', async () => {
    const user = userEvent.setup()
    const { store } = open('ai_draft_010')
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(stored(store, 'ai_draft_010')?.reviewStatus).toBe('PENDING_REVIEW')
  })

  it('shows a decided draft read only, with who decided and what was sent', () => {
    open('ai_draft_003')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.getByText('Sent as communication')).toBeInTheDocument()
    expect(screen.getByText('communication_047')).toBeInTheDocument()
  })

  it('shows a rejected draft’s sample flags and its decision', () => {
    open('ai_draft_006')
    expect(screen.getByText(/Tripped: Guarantees an outcome/)).toBeInTheDocument()
    expect(screen.getByText('Reviewed by')).toBeInTheDocument()
  })

  it('lets a role without approval rights read a draft but not decide on it', () => {
    signIn('user_010', { roleId: 'role_without_any_permission' })
    open('ai_draft_010')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.getByText('Your role can read this draft but not decide on it.')).toBeInTheDocument()
  })
})

describe('a draft that is not there', () => {
  beforeEach(() => signIn('user_010'))

  it('says not found for an id that does not exist, with a way back', () => {
    open('ai_draft_does_not_exist')
    expect(screen.getByText('AI draft not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to AI Draft Approvals' })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/ai-draft-approvals',
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('does not show a draft of the other CRM or another organization', () => {
    open('ai_draft_001')
    expect(screen.getByText('AI draft not found')).toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open('ai_draft_010')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('AI draft not found')).not.toBeInTheDocument()
  })
})

describe('the Realtor CRM', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/ai-draft-approvals/ai_draft_001'
    signIn('user_020')
  })

  it('shows a Realtor draft, with the links under the Realtor address', () => {
    open('ai_draft_001')
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(within(hero()).getByRole('link', { name: 'Back to AI Draft Approvals' })).toHaveAttribute(
      'href',
      '/team-admin/realtor/ai-draft-approvals',
    )
  })

  it('approves a text for a Realtor lead, and keeps the two organizations’ decisions apart', async () => {
    const user = userEvent.setup()
    const { store } = open('ai_draft_001')
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    expect(stored(store, 'ai_draft_001')?.reviewStatus).toBe('APPROVED')
    expect(stored(store, 'ai_draft_010')?.reviewStatus).toBe('PENDING_REVIEW')
  })

  it('does not show a Mortgage draft', () => {
    open('ai_draft_010')
    expect(screen.getByText('AI draft not found')).toBeInTheDocument()
  })
})
