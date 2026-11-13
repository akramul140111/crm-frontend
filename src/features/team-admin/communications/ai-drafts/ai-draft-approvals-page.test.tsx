import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AiDraftApprovalsPage } from '@/features/team-admin/communications/ai-drafts/ai-draft-approvals-page'
import { buildDraftRows, draftPolicy } from '@/features/team-admin/communications/ai-drafts/draft-data'
import { buildLeads } from '@/features/team-admin/leads-crm/leads-data'
import {
  pathHolder,
  renderWithStore,
  resetSession,
  sessionHolder,
  signIn,
} from '@/features/team-admin/people/test-utils'
import { aiDrafts } from '@/mocks/modules/ai-features'
import { contacts } from '@/mocks/modules/lead-management'
import { makeInitialDraftsState } from '@/redux/team-admin/ai-drafts-slice'

const push = vi.hoisted(() => vi.fn())

vi.mock('next/navigation', async () => {
  const { pathHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { usePathname: () => holder.current, useRouter: () => ({ push }) }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => {
  resetSession()
  push.mockReset()
})

const open = () => renderWithStore(<AiDraftApprovalsPage />)
const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: 'AI drafts' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const contactOf = (draftId: string) =>
  contacts.find((c) => c.id === aiDrafts.find((d) => d.id === draftId)?.contactId)?.fullName as string
const bodyStart = (id: string) => (aiDrafts.find((d) => d.id === id)?.body as string).slice(0, 25)
const rowOfDraft = (id: string) =>
  bodyRows().find((r) => r.textContent?.includes(bodyStart(id))) as HTMLElement
const startsWith = (text: string) => new RegExp(`^${text}`)

async function pick(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('the draft data', () => {
  const leads = buildLeads()
  const users = [] as never[]

  it('keeps the drafts of one organization and CRM, each with its contact, lead and AI run', () => {
    const mine = leads.filter((l) => l.tenantId === 'tenant_001' && l.vertical === 'MORTGAGE')
    const rows = buildDraftRows(makeInitialDraftsState().drafts, 'tenant_001', mine, users)
    expect(rows.map((r) => r.draft.id).sort()).toEqual(
      ['ai_draft_002', 'ai_draft_003', 'ai_draft_004', 'ai_draft_005', 'ai_draft_006', 'ai_draft_010'].sort(),
    )
    const blocked = rows.find((r) => r.draft.id === 'ai_draft_002')
    expect(blocked?.execution?.id).toBe('ai_exec_197')
    expect(blocked?.modelName).toMatch(/\w/)
    expect(blocked?.guardrailEvents.map((e) => e.guardrail)).toEqual(['NO_RATE_QUOTES'])
    expect(blocked?.complianceChecks).toHaveLength(1)
    expect(blocked?.flags).toEqual(['RATE_QUOTE_DETECTED', 'URGENCY_PRESSURE'])
    expect(blocked?.contactName).toBe(contactOf('ai_draft_002'))
  })

  it('never mixes in another CRM or another organization', () => {
    const realtor = leads.filter((l) => l.tenantId === 'tenant_002' && l.vertical === 'REALTOR')
    const ids = buildDraftRows(makeInitialDraftsState().drafts, 'tenant_002', realtor, users).map(
      (r) => r.draft.id,
    )
    expect(ids.sort()).toEqual(['ai_draft_001', 'ai_draft_007', 'ai_draft_008'])
    expect(buildDraftRows(makeInitialDraftsState().drafts, 'tenant_002', [], users)).toEqual([])
    expect(buildDraftRows(makeInitialDraftsState().drafts, 'tenant_does_not_exist', leads, users)).toEqual([])
  })

  it('reads an organization’s review rules, and fails safe for an unknown one', () => {
    expect(draftPolicy('tenant_001')).toMatchObject({
      drafting: true,
      review: { SMS: true, EMAIL: true, VOICEMAIL_SCRIPT: true },
    })
    expect(draftPolicy('tenant_does_not_exist')).toMatchObject({
      drafting: false,
      review: { SMS: true, EMAIL: true, VOICEMAIL_SCRIPT: true },
    })
  })
})

describe('AI Draft Approvals for a Mortgage Team Admin', () => {
  beforeEach(() => signIn('user_010'))

  it('shows the headline numbers and the review rules', () => {
    open()
    expect(screen.getByRole('heading', { level: 1, name: 'AI Draft Approvals' })).toBeInTheDocument()
    expect(card('Waiting for review')).toHaveTextContent('1')
    expect(card('Blocked by a guardrail')).toHaveTextContent('1')
    expect(card('Approved')).toHaveTextContent('3')
    expect(card('Approved')).toHaveTextContent('1 rewritten by a person')
    expect(card('Rejected')).toHaveTextContent('1')
    const rules = screen.getByRole('list', { name: 'Review rules' })
    expect(within(rules).getByText('Text message: a person must approve')).toBeInTheDocument()
    expect(within(rules).getByText('Voicemail script: a person must approve')).toBeInTheDocument()
    expect(within(rules).getByText('Nurture bot: on')).toBeInTheDocument()
  })

  it('has breadcrumbs under Communications', () => {
    open()
    const header = document.querySelector('[data-slot="page-header"]') as HTMLElement
    expect(within(header).getByText('Communications')).toBeInTheDocument()
    expect(within(header).getByText('Team Admin')).toBeInTheDocument()
  })

  it('lists only this organization’s Mortgage drafts, the ones waiting first', () => {
    open()
    const rows = bodyRows()
    expect(rows).toHaveLength(6)
    expect(rows[0]).toHaveTextContent(/Waiting for review|Blocked by a guardrail/)
    expect(rows[1]).toHaveTextContent(/Waiting for review|Blocked by a guardrail/)
    expect(rows.at(-1)).not.toHaveTextContent(/Waiting for review|Blocked by a guardrail/)
    expect(screen.queryByText(contactOf('ai_draft_001'))).not.toBeInTheDocument()
  })

  it('shows what each draft says, who it is for and what the checks found', () => {
    open()
    const blocked = rowOfDraft('ai_draft_002')
    expect(blocked).toHaveTextContent('I can lock you at 5.99%')
    expect(blocked).toHaveTextContent('Sofia Martinez')
    expect(blocked).toHaveTextContent('Quotes an interest rate')
    expect(blocked).toHaveTextContent('Pressures with urgency')
    expect(blocked).toHaveTextContent('Blocked by a guardrail')
    const approved = rowOfDraft('ai_draft_004')
    expect(approved).toHaveTextContent('Clear')
    expect(approved).toHaveTextContent('Sofia Martinez')
  })

  it('searches, and filters by status and type', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByRole('searchbox', { name: 'Search drafts' }), 'guaranteed')
    expect(bodyRows()).toHaveLength(1)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Status' }), 'Approved')
    expect(bodyRows()).toHaveLength(2)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await pick(user, screen.getByRole('combobox', { name: 'Type' }), 'Voicemail script')
    expect(bodyRows()).toHaveLength(2)
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    await user.type(screen.getByRole('searchbox', { name: 'Search drafts' }), 'zzzz')
    expect(screen.getByText('No drafts match')).toBeInTheDocument()
  })

  it('links each draft to its own page, from the contact and from the row menu', async () => {
    const user = userEvent.setup()
    open()
    const link = within(rowOfDraft('ai_draft_010')).getByRole('link', {
      name: startsWith(contactOf('ai_draft_010')),
    })
    expect(link).toHaveAttribute('href', '/team-admin/mortgage/ai-draft-approvals/ai_draft_010')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `Actions for ${contactOf('ai_draft_010')} draft` }))
    await user.click(await screen.findByRole('menuitem', { name: 'Review draft' }))
    expect(push).toHaveBeenCalledWith('/team-admin/mortgage/ai-draft-approvals/ai_draft_010')
  })

  it('offers a decided draft as View draft', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: `Actions for ${contactOf('ai_draft_004')} draft` }))
    expect(await screen.findByRole('menuitem', { name: 'View draft' })).toBeInTheDocument()
  })

  it('shows a skeleton, not a page, while the session loads', () => {
    sessionHolder.current = {}
    open()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})

describe('AI Draft Approvals for a Realtor Team Admin', () => {
  beforeEach(() => {
    pathHolder.current = '/team-admin/realtor/ai-draft-approvals'
    signIn('user_020')
  })

  it('shows only the Realtor drafts of the organization', () => {
    open()
    expect(bodyRows()).toHaveLength(3)
    expect(card('Waiting for review')).toHaveTextContent('2')
    expect(card('Approved')).toHaveTextContent('1')
    expect(screen.queryByText(contactOf('ai_draft_002'))).not.toBeInTheDocument()
  })
})
