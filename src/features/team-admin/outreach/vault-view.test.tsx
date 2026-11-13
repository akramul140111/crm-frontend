import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { VaultView } from '@/features/team-admin/outreach/vault-view'
import { mergeDisclosures } from '@/features/team-admin/outreach/disclosure-model'
import { disclosureAdded } from '@/redux/team-admin/compliance-slice'

vi.mock('next/navigation', async () => {
  const { pathHolder: holder, pushMock } = await import('@/features/team-admin/people/test-utils')
  return {
    usePathname: () => holder.current,
    useSearchParams: () => new URLSearchParams('view=vault'),
    useRouter: () => ({ push: pushMock }),
  }
})
vi.mock('@/redux/auth/auth-api', async () => {
  const { sessionHolder: holder } = await import('@/features/team-admin/people/test-utils')
  return { useGetSessionQuery: () => holder.current }
})

beforeEach(() => resetSession())

type As = { user: string; crm: 'mortgage' | 'realtor'; role?: string }
const MORTGAGE: As = { user: 'user_010', crm: 'mortgage' }
const REALTOR: As = { user: 'user_020', crm: 'realtor' }
/** Another organization that has a disclosure version of its own (used by 25 consent records). */
const OWN_VERSION: As = { user: 'user_030', crm: 'mortgage' }
/** An organization whose bulk scrub failed. */
const FAILED_SCRUB: As = { user: 'user_050', crm: 'realtor' }

function open(as: As) {
  pathHolder.current = `/team-admin/${as.crm}/consent-dnc`
  signIn(as.user, as.role ? { roleId: as.role } : {})
  return renderWithStore(<VaultView />)
}
const tab = (name: string) => screen.getByRole('tab', { name })
const rowsOf = (table: string) =>
  within(screen.getByRole('table', { name: table }))
    .getAllByRole('row')
    .slice(1)
const rowWith = (table: string, ...parts: RegExp[]) => {
  const row = rowsOf(table).find((r) => parts.every((p) => p.test(r.textContent ?? '')))
  if (!row) throw new Error(`no row with ${parts.join(' and ')} in ${table}`)
  return row
}
async function viewDetails(user: ReturnType<typeof userEvent.setup>, row: HTMLElement) {
  await user.click(within(row).getByRole('button', { name: /^Actions for/ }))
  await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
}
async function searchVault(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(screen.getByRole('searchbox', { name: 'Search the consent vault' }), text)
}

describe('the consent vault: View details with proof', () => {
  it('has an Action column with View details on every row', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    const table = screen.getByRole('table', { name: 'Consent vault' })
    expect(within(table).getByRole('columnheader', { name: 'Action' })).toBeInTheDocument()
    const rows = rowsOf('Consent vault')
    expect(rows.length).toBeGreaterThan(1)
    for (const row of rows)
      expect(within(row).getByRole('button', { name: /^Actions for/ })).toBeInTheDocument()
    await user.click(within(rows[0]).getByRole('button', { name: /^Actions for/ }))
    expect(await screen.findByRole('menuitem', { name: 'View details' })).toBeInTheDocument()
  })

  it('shows the proof of an email consent collected by a web form', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await searchVault(user, 'Kevin Alvarez')
    await viewDetails(user, rowWith('Consent vault', /Kevin Alvarez/, /Email/, /web form/i))
    const dialog = await screen.findByRole('dialog', { name: /^Email consent/ })
    expect(dialog).toHaveTextContent('Kevin Alvarez')
    expect(dialog).toHaveTextContent('lead_002')
    expect(dialog).toHaveTextContent('Proof of consent')
    expect(dialog).toHaveTextContent('Collected throughWeb form')
    expect(dialog).toHaveTextContent('https://forms.example.com/mock/lead-capture')
    expect(dialog).toHaveTextContent('203.0.113.17')
    expect(dialog).toHaveTextContent('Mozilla/5.0 (mock)')
    expect(dialog).toHaveTextContent('This consent was not given through a permission request.')
    expect(dialog.querySelector('[data-slot="record-hash"]')?.textContent).toMatch(
      /^106353adc81c[0-9a-f]{52}$/,
    )
    expect(dialog).toHaveTextContent('v2026.1')
    expect(dialog).toHaveTextContent('Does not replace an earlier record.')
    expect(dialog).toHaveTextContent('The vault is never edited')
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: /^Email consent/ })).not.toBeInTheDocument()
  })

  it('shows the request that asked for a phone call consent', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await searchVault(user, 'Michael Turner')
    await viewDetails(user, rowWith('Consent vault', /Michael Turner/, /Phone call/, /consent page/i))
    const dialog = await screen.findByRole('dialog', { name: /^Phone call consent/ })
    const request = within(dialog).getByLabelText('The request that asked for this consent')
    expect(request).toHaveTextContent('Asked by a permission request')
    expect(request).toHaveTextContent('Sent by email')
    expect(request).toHaveTextContent('consent_request_001')
    expect(request).toHaveTextContent('phone call')
    expect(dialog).toHaveTextContent('Collected throughConsent page')
  })

  it('tells an AI call from a phone call', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await searchVault(user, 'Carlos Mendez')
    await viewDetails(user, rowWith('Consent vault', /Carlos Mendez/, /AI call/))
    expect(await screen.findByRole('dialog', { name: /^AI call consent/ })).toBeInTheDocument()
  })

  it('says what was not recorded, instead of inventing it', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await searchVault(user, 'Diane Holloway')
    await viewDetails(user, rowWith('Consent vault', /Diane Holloway/, /Text message/, /sms keyword/i))
    const dialog = await screen.findByRole('dialog', { name: /^Text message consent/ })
    expect(dialog).toHaveTextContent('Network address (IP)Not recorded')
    expect(dialog).toHaveTextContent('Browser or deviceNot recorded')
    expect(dialog).toHaveTextContent('Keyword RATES')
    expect(dialog).not.toHaveTextContent(/undefined|null|NaN/)
  })

  it('links a withdrawal to the consent it replaces, and that consent to the withdrawal', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await searchVault(user, 'Greg Sanders')
    await viewDetails(user, rowWith('Consent vault', /Greg Sanders/, /Text message/, /Revoked/))
    const withdrawal = await screen.findByRole('dialog', { name: /^Text message consent/ })
    expect(withdrawal).toHaveTextContent('Replaces an earlier record:')
    await user.click(within(withdrawal).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await viewDetails(user, rowWith('Consent vault', /Greg Sanders/, /Text message/, /Granted/))
    const original = await screen.findByRole('dialog', { name: /^Text message consent/ })
    expect(original).toHaveTextContent('Replaced by a later record:')
  })

  it('names the partner a document-sharing consent was shared with', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await searchVault(user, 'Tasha Reed')
    await viewDetails(user, rowWith('Consent vault', /Tasha Reed/, /Document sharing/))
    const dialog = await screen.findByRole('dialog', { name: /^Document sharing consent/ })
    expect(dialog).not.toHaveTextContent('Shared with partnerNo')
    expect(dialog).not.toHaveTextContent('partner_001')
  })

  it('names the channels in words, in the table and in its filter', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(screen.getByRole('combobox', { name: 'Channel' }))
    for (const label of ['Email', 'Phone call', 'AI call', 'Text message'])
      expect(await screen.findByRole('option', { name: label })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Ai Voice' })).not.toBeInTheDocument()
  })

  it('shows the Realtor organization its own consent', async () => {
    const user = userEvent.setup()
    open(REALTOR)
    await viewDetails(user, rowsOf('Consent vault')[0])
    const dialog = await screen.findByRole('dialog', { name: /consent/ })
    expect(dialog).toHaveTextContent('Proof of consent')
  })
})

describe('the disclosure versions', () => {
  it('lists every version with View details, and Add version for a Team Admin', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(tab('Disclosure versions'))
    const list = await screen.findByRole('list', { name: 'Disclosure versions' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByRole('button', { name: 'View details of v2026.1' })).toBeInTheDocument()
    expect(within(list).getByRole('button', { name: 'View details of v2025.2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add version' })).toBeInTheDocument()
  })

  it('shows the platform’s versions with Edit switched off, and says why', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(tab('Disclosure versions'))
    expect(await screen.findByRole('button', { name: 'Edit v2026.1' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Edit v2025.2' })).toBeDisabled()
    expect(screen.getAllByText('Owned by the platform')).toHaveLength(2)
  })

  it('opens a version in full, with where it is used, and no way to edit a platform one', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'View details of v2026.1' }))
    const dialog = await screen.findByRole('dialog', { name: /^Disclosure v2026.1/ })
    expect(dialog).toHaveTextContent('A platform version, shared by every organization')
    expect(dialog).toHaveTextContent('consent_version_002')
    expect(dialog).toHaveTextContent('What the contact agrees to')
    expect(dialog).toHaveTextContent(/\d+ consent records of your organization agreed to this version/)
    expect(dialog).toHaveTextContent('cannot be changed here')
    expect(within(dialog).queryByRole('button', { name: 'Edit version' })).not.toBeInTheDocument()
  })

  it('checks the form before adding a version', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'Add version' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add disclosure version' })
    await user.click(within(dialog).getByRole('button', { name: 'Add version' }))
    expect(await within(dialog).findByText('Enter a version name, such as v2026.2')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose at least one channel')).toBeInTheDocument()
    expect(within(dialog).getByText(/Write at least 20 characters/)).toBeInTheDocument()
  })

  it('adds a version of the organization, lists it, and writes it to the audit log', async () => {
    const user = userEvent.setup()
    const { store } = open(MORTGAGE)
    const audit = store.getState().teamAdminReports.audit.length
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'Add version' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add disclosure version' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Version name' }), 'v2026.2')
    await user.type(
      within(dialog).getByRole('textbox', { name: 'What the contact agrees to' }),
      'I agree to receive texts and emails about my loan from this lender.',
    )
    await user.click(within(dialog).getByRole('checkbox', { name: 'Text message' }))
    await user.click(within(dialog).getByRole('checkbox', { name: 'Email' }))
    fireEvent.change(within(dialog).getByLabelText('Effective from'), { target: { value: '2027-01-15' } })
    await user.click(within(dialog).getByRole('button', { name: 'Add version' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Add disclosure version' })).not.toBeInTheDocument(),
    )

    const added = store.getState().teamAdminCompliance.added
    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({
      id: 'consent_version_004',
      tenantId: 'tenant_001',
      version: 'v2026.2',
      channels: ['SMS', 'EMAIL'],
      validityMonths: 12,
      effectiveFrom: '2027-01-15',
      effectiveTo: null,
      status: 'ACTIVE',
      publishedByUserId: 'user_010',
    })
    const list = screen.getByRole('list', { name: 'Disclosure versions' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    // the newest comes first, and an organization's own can be edited
    expect(within(list).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('v2026.2')
    expect(within(list).getByRole('button', { name: 'Edit v2026.2' })).toBeEnabled()
    const logged = store.getState().teamAdminReports.audit
    expect(logged).toHaveLength(audit + 1)
    expect(logged.at(-1)).toMatchObject({
      action: 'DISCLOSURE_VERSION_CREATED',
      entityId: 'consent_version_004',
    })
  })

  it('refuses a name that is already used, whatever its case, and keeps the form open', async () => {
    const user = userEvent.setup()
    const { store } = open(MORTGAGE)
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'Add version' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add disclosure version' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Version name' }), 'V2026.1')
    await user.type(
      within(dialog).getByRole('textbox', { name: 'What the contact agrees to' }),
      'I agree to receive texts about my loan from this lender.',
    )
    await user.click(within(dialog).getByRole('checkbox', { name: 'Text message' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add version' }))
    expect(
      await within(dialog).findByText('A version with this name already exists. Use another name.'),
    ).toBeInTheDocument()
    expect(store.getState().teamAdminCompliance.added).toEqual([])
    expect(screen.getByRole('dialog', { name: 'Add disclosure version' })).toBeInTheDocument()
  })

  it('edits a version of the organization that no consent has used, and writes each change to the audit log', async () => {
    const user = userEvent.setup()
    const { store } = open(MORTGAGE)
    await waitFor(() => expect(store.getState().teamAdminActor?.userId).toBe('user_010'))
    store.dispatch(
      disclosureAdded({
        id: 'consent_version_004',
        tenantId: 'tenant_001',
        version: 'v2026.2',
        channels: ['SMS'],
        summary: 'I agree to receive texts about my loan from this lender.',
        effectiveFrom: '2027-01-15',
        effectiveTo: null,
        status: 'ACTIVE',
        validityMonths: 12,
        publishedByUserId: 'user_010',
      }),
    )
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'Edit v2026.2' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit disclosure version' })
    expect(within(dialog).queryByText(/consent records? agreed to this version/)).not.toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Version name' })).toBeEnabled()
    expect(within(dialog).getByRole('textbox', { name: 'Version name' })).toHaveValue('v2026.2')
    const text = within(dialog).getByRole('textbox', { name: 'What the contact agrees to' })
    await user.clear(text)
    await user.type(text, 'I agree to receive texts and calls about my loan from this lender.')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Phone call' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit disclosure version' })).not.toBeInTheDocument(),
    )
    const v = mergeDisclosures(store.getState().teamAdminCompliance).find(
      (x) => x.id === 'consent_version_004',
    )!
    expect(v.summary).toBe('I agree to receive texts and calls about my loan from this lender.')
    expect(v.channels).toEqual(['SMS', 'CALL'])
    const last = store.getState().teamAdminReports.audit.at(-1)!
    expect(last).toMatchObject({ action: 'DISCLOSURE_VERSION_UPDATED', entityId: 'consent_version_004' })
    expect(JSON.stringify(last.changes)).toContain('"field":"summary"')
  })

  it('keeps the name, text, channels and validity of a version that consent records agreed to, and lets it be retired', async () => {
    const user = userEvent.setup()
    const { store } = open(OWN_VERSION)
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'Edit RB-2026.1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit disclosure version' })
    expect(within(dialog).getByText(/25 consent records agreed to this version/)).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Version name' })).toBeDisabled()
    expect(within(dialog).getByRole('textbox', { name: 'What the contact agrees to' })).toBeDisabled()
    expect(within(dialog).getByRole('textbox', { name: 'Consent holds for (months)' })).toBeDisabled()
    for (const box of within(dialog).getAllByRole('checkbox'))
      expect(box).toHaveAttribute('aria-disabled', 'true')
    await user.click(within(dialog).getByRole('combobox', { name: 'Status' }))
    await user.click(await screen.findByRole('option', { name: 'Retired' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit disclosure version' })).not.toBeInTheDocument(),
    )
    expect(store.getState().teamAdminCompliance.edits.consent_version_003).toEqual({ status: 'RETIRED' })
    const card = within(screen.getByRole('list', { name: 'Disclosure versions' }))
      .getAllByRole('listitem')
      .find((li) => li.textContent?.includes('RB-2026.1'))!
    expect(card).toHaveTextContent('Retired')
    expect(card).not.toHaveTextContent('Active')
  })

  it('saving the form untouched changes nothing and writes nothing', async () => {
    const user = userEvent.setup()
    const { store } = open(OWN_VERSION)
    const audit = store.getState().teamAdminReports.audit.length
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'Edit RB-2026.1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit disclosure version' })
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit disclosure version' })).not.toBeInTheDocument(),
    )
    expect(store.getState().teamAdminCompliance.edits).toEqual({})
    expect(store.getState().teamAdminReports.audit).toHaveLength(audit)
  })

  it('opens Edit from the details of the organization’s own version', async () => {
    const user = userEvent.setup()
    open(OWN_VERSION)
    await user.click(tab('Disclosure versions'))
    await user.click(await screen.findByRole('button', { name: 'View details of RB-2026.1' }))
    const details = await screen.findByRole('dialog', { name: /^Disclosure RB-2026.1/ })
    expect(details).toHaveTextContent('A version of your organization')
    expect(details).toHaveTextContent('25 consent records of your organization agreed to this version')
    await user.click(within(details).getByRole('button', { name: 'Edit version' }))
    expect(await screen.findByRole('dialog', { name: 'Edit disclosure version' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /^Disclosure RB-2026.1/ })).not.toBeInTheDocument()
  })

  it('shows a role without the permission the versions and their details, and no way to add or edit', async () => {
    const user = userEvent.setup()
    open({ ...OWN_VERSION, role: 'role_branch_manager' })
    await user.click(tab('Disclosure versions'))
    await screen.findByRole('list', { name: 'Disclosure versions' })
    expect(screen.queryByRole('button', { name: 'Add version' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'View details of RB-2026.1' }))
    const dialog = await screen.findByRole('dialog', { name: /^Disclosure RB-2026.1/ })
    expect(within(dialog).queryByRole('button', { name: 'Edit version' })).not.toBeInTheDocument()
  })
})

describe('the release requests', () => {
  it('has an Action column, and opens a decided request in full', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(tab('Release requests'))
    const table = await screen.findByRole('table', { name: 'Do-not-call release requests' })
    expect(within(table).getByRole('columnheader', { name: 'Action' })).toBeInTheDocument()
    expect(rowsOf('Do-not-call release requests')).toHaveLength(2)
    await viewDetails(user, rowWith('Do-not-call release requests', /Client emailed asking for calls again/))
    const dialog = await screen.findByRole('dialog', { name: /^Release request for/ })
    expect(dialog).toHaveTextContent('dnc_release_001')
    expect(dialog).toHaveTextContent('Client emailed asking for calls again')
    expect(dialog).toHaveTextContent('Requires fresh written consent via consent page')
    expect(dialog).toHaveTextContent('Rejected')
    expect(dialog).toHaveTextContent('dnc_entry_002')
    expect(dialog).toHaveTextContent('Internal')
    expect(within(dialog).queryByText(/kept by its owner/)).not.toBeInTheDocument()
  })

  it('opens an approved request, with who decided it and when', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(tab('Release requests'))
    await screen.findByRole('table', { name: 'Do-not-call release requests' })
    await viewDetails(user, rowWith('Do-not-call release requests', /Approved/))
    const dialog = await screen.findByRole('dialog', { name: /^Release request for/ })
    expect(dialog).toHaveTextContent('Approved')
    expect(dialog).toHaveTextContent('Decided by')
    expect(dialog).not.toHaveTextContent('Not decided yet')
    expect(dialog).toHaveTextContent('Released')
  })

  it('opens a request that is still waiting, says a federal listing is decided by the platform, and names the scrub that found it', async () => {
    const user = userEvent.setup()
    open(REALTOR)
    await user.click(tab('Release requests'))
    await screen.findByRole('table', { name: 'Do-not-call release requests' })
    await viewDetails(user, rowWith('Do-not-call release requests', /Pending/))
    const dialog = await screen.findByRole('dialog', { name: /^Release request for/ })
    expect(dialog).toHaveTextContent('Not decided yet')
    expect(dialog).toHaveTextContent('Waiting for a decision')
    expect(dialog).toHaveTextContent('Federal')
    expect(dialog).toHaveTextContent('dnc_scrub_002')
    expect(dialog).toHaveTextContent(/kept by its owner/)
    expect(dialog).not.toHaveTextContent(/undefined|null|NaN/)
  })
})

describe('the bulk scrubs', () => {
  it('has an Action column, and opens a scrub with how much it checked and how long it took', async () => {
    const user = userEvent.setup()
    open(MORTGAGE)
    await user.click(tab('Bulk scrubs'))
    const table = await screen.findByRole('table', { name: 'Bulk scrub jobs' })
    expect(within(table).getByRole('columnheader', { name: 'Action' })).toBeInTheDocument()
    await viewDetails(user, rowsOf('Bulk scrub jobs')[0])
    const dialog = await screen.findByRole('dialog', { name: /^Bulk scrub/ })
    expect(dialog).toHaveTextContent('dnc_scrub_001')
    expect(dialog).toHaveTextContent('Federal, State, Internal')
    expect(dialog).toHaveTextContent('Records checked120')
    expect(dialog).toHaveTextContent('1 (1% of the records)')
    expect(dialog).toHaveTextContent('12 minutes')
    expect(dialog).toHaveTextContent('Completed')
    expect(dialog).toHaveTextContent('No entry on your do-not-call lists came from this scrub')
  })

  it('lists the do-not-call entries a scrub added', async () => {
    const user = userEvent.setup()
    open(REALTOR)
    await user.click(tab('Bulk scrubs'))
    await screen.findByRole('table', { name: 'Bulk scrub jobs' })
    await viewDetails(user, rowsOf('Bulk scrub jobs')[0])
    const dialog = await screen.findByRole('dialog', { name: /^Bulk scrub/ })
    const added = within(dialog).getByRole('list', { name: 'Entries added by this scrub' })
    expect(within(added).getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(added).toHaveTextContent('Federal list')
  })

  it('shows why a scrub failed, and that it did not finish', async () => {
    const user = userEvent.setup()
    open(FAILED_SCRUB)
    await user.click(tab('Bulk scrubs'))
    await screen.findByRole('table', { name: 'Bulk scrub jobs' })
    await viewDetails(user, rowWith('Bulk scrub jobs', /Failed/))
    const dialog = await screen.findByRole('dialog', { name: /^Bulk scrub/ })
    expect(dialog).toHaveTextContent('Federal registry download timed out (mock)')
    expect(dialog).toHaveTextContent('FinishedNot finished')
    expect(dialog).toHaveTextContent('TookNot finished')
  })
})
