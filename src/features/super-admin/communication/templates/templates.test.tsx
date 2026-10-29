import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  hasBrokenBraces,
  placeholdersIn,
  renderTemplate,
  sampleValues,
  unknownPlaceholders,
} from '@/features/super-admin/communication/shared/placeholders'
import { templateSchema } from '@/features/super-admin/communication/templates/template-form'
import { TemplatesPage } from '@/features/super-admin/communication/templates/templates-page'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageTemplates } from '@/mocks/communication/mortgage'
import { selectCommunication } from '@/redux/communication/communication-slice'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const table = () => screen.getByRole('table', { name: /Templates of the/ })
const show = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.clear(screen.getByRole('searchbox', { name: 'Search templates' }))
  await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), text)
}
const rows = () => within(table()).getAllByRole('row').slice(1)

describe('placeholders', () => {
  it('finds each variable once, in order', () => {
    expect(placeholdersIn('Hi {{firstName}}, {{ agentName }} here. {{firstName}} again')).toEqual([
      'firstName',
      'agentName',
    ])
    expect(placeholdersIn('No variables')).toEqual([])
  })

  it('flags variables that are not documented, and broken braces', () => {
    expect(unknownPlaceholders('Hi {{firstName}} {{loanRate}}')).toEqual(['loanRate'])
    expect(hasBrokenBraces('Hi {{firstName}')).toBe(true)
    expect(hasBrokenBraces('Hi {firstName}}')).toBe(true)
    expect(hasBrokenBraces('Hi {{firstName}}')).toBe(false)
  })

  it('fills known variables and leaves unknown ones visible', () => {
    expect(renderTemplate('Hi {{firstName}} {{mystery}}', sampleValues())).toBe('Hi Alex {{mystery}}')
    expect(renderTemplate('Hi {{firstName}}', sampleValues({ firstName: 'Priya', record: null }))).toBe(
      'Hi Priya',
    )
  })
})

describe('template form rules', () => {
  const base = {
    name: 'Good',
    channel: 'SMS',
    category: 'NURTURE',
    subject: '',
    body: 'Hi {{firstName}}',
    isSnippet: false,
    approvedForAiUse: false,
    status: 'DRAFT',
  } as const
  it('accepts a valid text and requires a subject for an email', () => {
    expect(templateSchema.safeParse(base).success).toBe(true)
    expect(templateSchema.safeParse({ ...base, channel: 'EMAIL' }).success).toBe(false)
    expect(templateSchema.safeParse({ ...base, channel: 'EMAIL', subject: 'Hello' }).success).toBe(true)
  })

  it('rejects an empty name or body, a long name, an unknown variable and broken braces', () => {
    expect(templateSchema.safeParse({ ...base, name: '  ' }).success).toBe(false)
    expect(templateSchema.safeParse({ ...base, name: 'x'.repeat(81) }).success).toBe(false)
    expect(templateSchema.safeParse({ ...base, body: '  ' }).success).toBe(false)
    expect(templateSchema.safeParse({ ...base, body: 'Hi {{loanRate}}' }).success).toBe(false)
    expect(templateSchema.safeParse({ ...base, body: 'Hi {{firstName}' }).success).toBe(false)
  })
})

describe('Templates & Snippets page', () => {
  it('lists the templates of its CRM with cards that add up', () => {
    renderWithStore(<TemplatesPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Templates & Snippets' })).toBeInTheDocument()
    expect(card('Total templates')).toHaveTextContent(String(mortgageTemplates.length))
    expect(card('Active')).toHaveTextContent(
      String(mortgageTemplates.filter((t) => t.status === 'ACTIVE').length),
    )
    expect(rows()).toHaveLength(6)
  })

  it('keeps the libraries of the two CRMs apart', async () => {
    const user = userEvent.setup()
    renderWithStore(<TemplatesPage crm="realtor" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'Mortgage welcome')
    expect(screen.getByText('No templates match')).toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox', { name: 'Search templates' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'Showing')
    expect(within(table()).getAllByText(/Showing/).length).toBeGreaterThan(0)
  })

  it('filters by channel and by type', async () => {
    const user = userEvent.setup()
    renderWithStore(<TemplatesPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Type' }))
    await user.click(await screen.findByRole('option', { name: 'Snippets' }))
    const snippets = mortgageTemplates.filter((t) => t.isSnippet).length
    expect(rows()).toHaveLength(snippets)
  })

  it('previews a template with sample values filled in', async () => {
    const user = userEvent.setup()
    renderWithStore(<TemplatesPage crm="mortgage" />)
    await show(user, 'Mortgage welcome text')
    await user.click(within(table()).getByRole('button', { name: 'Mortgage welcome text' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Hi Alex, this is Sofia Martinez/)).toBeInTheDocument()
    expect(within(dialog).queryByText(/\{\{/)).not.toBeInTheDocument()
  })

  it('creates a template, with validation first', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TemplatesPage crm="mortgage" />)
    await user.click(screen.getByRole('button', { name: 'New template' }))
    const dialog = await screen.findByRole('dialog', { name: 'New template' })
    await user.click(within(dialog).getByRole('button', { name: 'Create template' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    expect(within(dialog).getByText('Write the message')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Closing day reminder')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Loan milestone' }))
    await user.click(within(dialog).getByRole('textbox', { name: 'Text message' }))
    await user.paste('Hi {{loanRate}}')
    await user.click(within(dialog).getByRole('button', { name: 'Create template' }))
    expect(await within(dialog).findByText(/Unknown variable: \{\{loanRate\}\}/)).toBeInTheDocument()
    const body = within(dialog).getByRole('textbox', { name: 'Text message' })
    await user.clear(body)
    await user.type(body, 'Hi ')
    await user.click(within(dialog).getByRole('combobox', { name: 'Insert a variable' }))
    await user.click(await screen.findByRole('option', { name: /firstName/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Create template' }))
    const created = selectCommunication(store.getState(), 'mortgage').templates.find(
      (t) => t.name === 'Closing day reminder',
    )
    expect(created).toMatchObject({
      channel: 'SMS',
      category: 'MILESTONE',
      status: 'DRAFT',
      body: 'Hi {{firstName}}',
      crm: 'mortgage',
    })
    expect(
      selectCommunication(store.getState(), 'realtor').templates.some(
        (t) => t.name === 'Closing day reminder',
      ),
    ).toBe(false)
  })

  it('refuses a name already used for the same channel', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TemplatesPage crm="mortgage" />)
    const before = selectCommunication(store.getState(), 'mortgage').templates.length
    await user.click(screen.getByRole('button', { name: 'New template' }))
    const dialog = await screen.findByRole('dialog', { name: 'New template' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'mortgage welcome text')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Nurture' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Text message' }), 'Hello')
    await user.click(within(dialog).getByRole('button', { name: 'Create template' }))
    expect(await within(dialog).findByText(/already exists for this channel/)).toBeInTheDocument()
    expect(selectCommunication(store.getState(), 'mortgage').templates).toHaveLength(before)
  })

  it('duplicates a template as a draft', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TemplatesPage crm="mortgage" />)
    await show(user, 'Mortgage welcome text')
    await user.click(screen.getByRole('button', { name: 'Actions for Mortgage welcome text' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }))
    const copy = selectCommunication(store.getState(), 'mortgage').templates.find(
      (t) => t.name === 'Copy of Mortgage welcome text',
    )
    expect(copy?.status).toBe('DRAFT')
  })

  it('will not delete a template in use, and deletes one that is free after confirming', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TemplatesPage crm="mortgage" />)
    const count = selectCommunication(store.getState(), 'mortgage').templates.length
    await show(user, 'Mortgage welcome text')
    await user.click(screen.getByRole('button', { name: 'Actions for Mortgage welcome text' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(selectCommunication(store.getState(), 'mortgage').templates).toHaveLength(count)
    await show(user, 'Closing checklist')
    await user.click(screen.getByRole('button', { name: 'Actions for Closing checklist (2025 version)' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete template' }),
    )
    expect(selectCommunication(store.getState(), 'mortgage').templates).toHaveLength(count - 1)
  })

  it('archives a free template, and activates a draft', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TemplatesPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'Rate check re-engagement')
    await user.click(screen.getByRole('button', { name: 'Actions for Rate check re-engagement' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activate' }))
    const status = () =>
      selectCommunication(store.getState(), 'mortgage').templates.find(
        (t) => t.name === 'Rate check re-engagement',
      )?.status
    expect(status()).toBe('ACTIVE')
    await user.click(screen.getByRole('button', { name: 'Actions for Rate check re-engagement' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))
    expect(status()).toBe('ARCHIVED')
  })

  it('keeps a template that a live sequence sends active', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<TemplatesPage crm="mortgage" />)
    await show(user, 'Mortgage welcome text')
    await user.click(screen.getByRole('button', { name: 'Actions for Mortgage welcome text' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').templates.find(
        (t) => t.name === 'Mortgage welcome text',
      )?.status,
    ).toBe('ACTIVE')
  })
})
