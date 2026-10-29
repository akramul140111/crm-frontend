import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  buildConsentRows,
  summarizeConsent,
} from '@/features/super-admin/communication/consent/consent-model'
import { ConsentPage } from '@/features/super-admin/communication/consent/consent-page'
import { CommunicationSettingsPage } from '@/features/super-admin/communication/settings/settings-page'
import {
  parseKeywords,
  settingsSchema,
  settingsToForm,
} from '@/features/super-admin/communication/settings/settings-form'
import { renderWithStore } from '@/features/super-admin/platform-control/shared/test-utils'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { communicationNow } from '@/redux/communication/clock'
import { selectCommunication } from '@/redux/communication/communication-slice'
import { consentState } from '@/redux/communication/rules'

vi.mock('@/redux/auth/auth-api', () => ({
  useGetSessionQuery: () => ({ data: { user: { id: 'user_001' } } }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

const card = (label: string) =>
  screen.getByText(label, { selector: '[data-slot="stat-card"] p' }).parentElement as HTMLElement
const contactsTable = () => screen.getByRole('table', { name: /Consent by contact/ })

describe('consent model', () => {
  const rows = buildConsentRows(mortgageCommunication, communicationNow())
  it('gives every contact a state for each of the four channels', () => {
    expect(rows).toHaveLength(mortgageCommunication.contacts.length)
    for (const r of rows) expect(Object.keys(r.states).sort()).toEqual(['CALL', 'EMAIL', 'RECORDING', 'SMS'])
  })

  it('shows a channel with no row as no record, and an unknown channel is never granted', () => {
    const michael = rows.find((r) => r.contact.fullName === 'Michael Turner')!
    const priya = rows.find((r) => r.contact.fullName === 'Priya Nair')!
    expect(michael.states.RECORDING).toBe('GRANTED')
    expect(priya.states.RECORDING).toBe('UNKNOWN')
  })

  it('keeps each channel separate: email granted does not grant SMS', () => {
    const tom = rows.find((r) => r.contact.fullName === 'Tom Whitfield')!
    expect(tom.states.EMAIL).toBe('GRANTED')
    expect(tom.states.SMS).not.toBe('GRANTED')
  })

  it('shows opt-outs, expiry and requests as their own states', () => {
    expect(rows.find((r) => r.contact.fullName === 'Daniel Brooks')!.states.SMS).toBe('REVOKED')
    expect(rows.find((r) => r.contact.fullName === 'Elena Vasquez')!.states.EMAIL).toBe('EXPIRED')
    expect(rows.find((r) => r.contact.fullName === 'Hannah Cole')!.states.SMS).toBe('PENDING')
  })

  it('counts contacts and channels without a record', () => {
    const s = summarizeConsent(rows)
    expect(s.contacts).toBe(rows.length)
    expect(s.noRecord).toBeGreaterThan(0)
    expect(s.pending).toBeGreaterThan(0)
  })
})

describe('Consent Management page', () => {
  it('says that no record is not consent, and does not claim legal compliance', () => {
    renderWithStore(<ConsentPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Consent Management' })).toBeInTheDocument()
    expect(screen.getByText('No record is not consent')).toBeInTheDocument()
    expect(screen.getByText(/does not decide whether consent is legally valid/)).toBeInTheDocument()
    expect(screen.queryByText(/compliant/i)).not.toBeInTheDocument()
  })

  it('lists the contacts of its own CRM with a state for each channel', () => {
    renderWithStore(<ConsentPage crm="mortgage" />)
    const row = within(contactsTable()).getByText('Daniel Brooks').closest('tr') as HTMLElement
    expect(within(row).getByText('Withdrawn')).toBeInTheDocument()
    expect(within(row).getAllByText('No record').length).toBeGreaterThan(0)
    expect(screen.queryByText('Chloe Martin')).not.toBeInTheDocument()
  })

  it('shows do-not-call and suppression flags', async () => {
    const user = userEvent.setup()
    renderWithStore(<ConsentPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Hannah')
    const row = within(contactsTable()).getByText('Hannah Cole').closest('tr') as HTMLElement
    expect(within(row).getByText('Do-not-call')).toBeInTheDocument()
  })

  it('filters by channel and state', async () => {
    const user = userEvent.setup()
    renderWithStore(<ConsentPage crm="mortgage" />)
    await user.click(screen.getByRole('combobox', { name: 'Channel' }))
    await user.click(await screen.findByRole('option', { name: 'SMS' }))
    await user.click(screen.getByRole('combobox', { name: 'Consent state' }))
    await user.click(await screen.findByRole('option', { name: 'Withdrawn' }))
    const body = within(contactsTable()).getAllByRole('row').slice(1)
    expect(body).toHaveLength(1)
    expect(within(body[0]).getByText('Daniel Brooks')).toBeInTheDocument()
  })

  it('records consent in the history without editing earlier rows, and the state follows', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<ConsentPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Tom Whitfield')
    const before = selectCommunication(store.getState(), 'mortgage').consentEvents
    await user.click(screen.getByRole('button', { name: 'Actions for Tom Whitfield' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Record consent' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record consent' })
    await user.click(within(dialog).getByRole('button', { name: 'Record consent' }))
    expect(await within(dialog).findByText(/Say where this consent came from/)).toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Note' }),
      'Verbal consent on the call of Oct 12',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Record consent' }))
    const after = selectCommunication(store.getState(), 'mortgage')
    expect(after.consentEvents).toHaveLength(before.length + 1)
    expect(after.consentEvents.slice(0, before.length)).toEqual(before)
    expect(consentState(after, 'mtg_ct_05', 'SMS', communicationNow())).toBe('GRANTED')
    expect(consentState(after, 'mtg_ct_05', 'CALL', communicationNow())).toBe('GRANTED')
  })

  it('withdraws consent, which blocks sending again', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<ConsentPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Sophie Lang')
    await user.click(screen.getByRole('button', { name: 'Actions for Sophie Lang' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Withdraw consent' }))
    const dialog = await screen.findByRole('dialog', { name: 'Withdraw consent' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), 'Asked by phone to stop texts')
    await user.click(within(dialog).getByRole('button', { name: 'Withdraw consent' }))
    expect(
      consentState(selectCommunication(store.getState(), 'mortgage'), 'mtg_ct_08', 'SMS', communicationNow()),
    ).toBe('REVOKED')
    expect(within(contactsTable()).getAllByText('Withdrawn').length).toBeGreaterThan(0)
  })

  it('prepares a permission request and lets it be answered to simulate the reply', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<ConsentPage crm="mortgage" />)
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'Marcus Hill')
    await user.click(screen.getByRole('button', { name: 'Actions for Marcus Hill' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Ask permission' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ask permission' })
    await user.click(within(dialog).getByRole('checkbox', { name: 'SMS' }))
    await user.click(within(dialog).getByRole('button', { name: 'Prepare request' }))
    expect(await within(dialog).findByText('Choose at least one channel')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('checkbox', { name: 'Calls' }))
    await user.click(within(dialog).getByRole('button', { name: 'Prepare request' }))
    expect(
      consentState(
        selectCommunication(store.getState(), 'mortgage'),
        'mtg_ct_07',
        'CALL',
        communicationNow(),
      ),
    ).toBe('PENDING')
    await user.click(screen.getByRole('tab', { name: 'Requests' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search requests' }), 'Marcus')
    await user.click(screen.getByRole('button', { name: /Actions for Marcus Hill request/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Mark as answered (simulate)' }))
    expect(
      consentState(
        selectCommunication(store.getState(), 'mortgage'),
        'mtg_ct_07',
        'CALL',
        communicationNow(),
      ),
    ).toBe('GRANTED')
  })

  it('releases an internal do-not-call entry after confirming, but not a federal one', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<ConsentPage crm="mortgage" />)
    await user.click(screen.getByRole('tab', { name: 'Do-not-contact lists' }))
    await user.click(screen.getByRole('button', { name: 'Actions for Grace Liu do-not-call entry' }))
    expect(await screen.findByRole('menuitem', { name: /Cannot release/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Actions for Hannah Cole do-not-call entry' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Release from internal list' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Release' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').dncEntries.find((d) => d.contactId === 'mtg_ct_11')
        ?.status,
    ).toBe('RELEASED')
  })

  it('adds a contact to the internal list, and a hard bounce cannot be removed', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<ConsentPage crm="mortgage" />)
    await user.click(screen.getByRole('tab', { name: 'Do-not-contact lists' }))
    await user.click(screen.getByRole('button', { name: 'Add to internal list' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Add to list' }))
    expect(within(dialog).getByText('Choose a contact.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Contact' }))
    await user.click(await screen.findByRole('option', { name: /Sophie Lang/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Add to list' }))
    expect(
      selectCommunication(store.getState(), 'mortgage').dncEntries.some(
        (d) => d.contactId === 'mtg_ct_08' && d.status === 'ACTIVE',
      ),
    ).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Actions for Grace Liu suppression' }))
    expect(await screen.findByRole('menuitem', { name: /Cannot remove/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('shows the audit history, filterable by change', async () => {
    const user = userEvent.setup()
    renderWithStore(<ConsentPage crm="realtor" />)
    await user.click(screen.getByRole('tab', { name: 'Audit history' }))
    const table = screen.getByRole('table', { name: 'Consent audit history' })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(2)
    await user.click(screen.getByRole('combobox', { name: 'History change' }))
    await user.click(await screen.findByRole('option', { name: 'Withdrawn' }))
    expect(within(table).getAllByText('Withdrawn').length).toBeGreaterThan(0)
    expect(within(table).queryByText('Granted')).not.toBeInTheDocument()
  })

  it('keeps the two CRMs apart', () => {
    renderWithStore(<ConsentPage crm="realtor" />)
    expect(within(contactsTable()).getByText('Chloe Martin')).toBeInTheDocument()
    expect(screen.queryByText('Michael Turner')).not.toBeInTheDocument()
    expect(card('Contacts')).toHaveTextContent('12')
  })
})

describe('settings form', () => {
  const valid = settingsToForm(mortgageCommunication.settings)
  it('accepts the saved settings', () => {
    expect(settingsSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects a bad email, an end time before the start, no open days and bad numbers', () => {
    expect(settingsSchema.safeParse({ ...valid, fromEmail: 'not-an-email' }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...valid, start: '18:00', end: '08:00' }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...valid, days: [] }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...valid, smsCap: '0' }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...valid, messagesMonths: 'x' }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...valid, start: '8am' }).success).toBe(false)
  })

  it('needs an automatic reply when it is on, and opt-out words when they are honoured', () => {
    expect(
      settingsSchema.safeParse({ ...valid, outsideHoursAutoReply: true, outsideHoursMessage: ' ' }).success,
    ).toBe(false)
    expect(settingsSchema.safeParse({ ...valid, honorKeywords: true, keywords: ' , ' }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...valid, keywords: 'STOP, not a word' }).success).toBe(false)
  })

  it('reads opt-out words in upper case without repeats', () => {
    expect(parseKeywords(' stop, Unsubscribe ,STOP,, end')).toEqual(['STOP', 'UNSUBSCRIBE', 'END'])
  })

  it('holds no credentials', () => {
    expect(Object.keys(valid).join(' ')).not.toMatch(/password|secret|token|apikey/i)
  })
})

describe('Communication Settings page', () => {
  it('shows the saved values and links to Call Routing instead of repeating its hours', () => {
    renderWithStore(<CommunicationSettingsPage crm="mortgage" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Communication Settings' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Sender name' })).toHaveValue('Leadgenerator Mortgage CRM')
    expect(screen.getAllByRole('link', { name: 'Call Routing' })[0]).toHaveAttribute(
      'href',
      '/super-admin/mortgage/call-routing',
    )
    expect(screen.getByRole('list', { name: 'Connected services' })).toBeInTheDocument()
    expect(screen.getAllByText('Not connected').length).toBeGreaterThan(0)
  })

  it('has different settings in the Realtor CRM', () => {
    renderWithStore(<CommunicationSettingsPage crm="realtor" />)
    expect(screen.getByRole('textbox', { name: 'Sender name' })).toHaveValue('Leadgenerator Realtor CRM')
  })

  it('shows errors, keeps the store unchanged, and offers to discard', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CommunicationSettingsPage crm="mortgage" />)
    const email = screen.getByRole('textbox', { name: 'From email' })
    await user.clear(email)
    await user.type(email, 'nope')
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(selectCommunication(store.getState(), 'mortgage').settings.fromEmail).toBe(
      'hello@mortgage.leadgenerator.example',
    )
    await user.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(screen.getByRole('textbox', { name: 'From email' })).toHaveValue(
      'hello@mortgage.leadgenerator.example',
    )
  })

  it('saves valid changes for this CRM only', async () => {
    const user = userEvent.setup()
    const { store } = renderWithStore(<CommunicationSettingsPage crm="mortgage" />)
    const name = screen.getByRole('textbox', { name: 'Sender name' })
    await user.clear(name)
    await user.type(name, 'BluePeak Lending')
    const keywords = screen.getByRole('textbox', { name: 'Opt-out words' })
    await user.clear(keywords)
    await user.type(keywords, 'stop, quit')
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    const saved = selectCommunication(store.getState(), 'mortgage').settings
    expect(saved.senderName).toBe('BluePeak Lending')
    expect(saved.unsubscribe.optOutKeywords).toEqual(['STOP', 'QUIT'])
    expect(selectCommunication(store.getState(), 'realtor').settings.senderName).toBe(
      'Leadgenerator Realtor CRM',
    )
    expect(saved.integrations).toEqual(mortgageCommunication.settings.integrations)
  })
})
