import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OrganizationProfilePage } from '@/features/team-admin/organization/organization-profile-page'
import { pathHolder, renderWithStore, resetSession, signIn } from '@/features/team-admin/people/test-utils'
import { useTeamAdminSession } from '@/features/team-admin/session/use-team-admin-session'
import { selectOrganization } from '@/redux/team-admin/organization-slice'
import { selectReportsState } from '@/redux/team-admin/reports-slice'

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
  pathHolder.current = `/team-admin/${crm}/organization-profile`
  signIn(userId)
}
const form = () => screen.getByRole('form', { name: 'Organization profile' })
const save = (store: ReturnType<typeof renderWithStore>['store'], tenantId = 'tenant_001') =>
  selectOrganization(store.getState()).profiles[tenantId]

describe('Organization Profile', () => {
  it('shows the profile of the organization, and what the platform set', () => {
    as('user_010')
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Organization Profile' })).toBeInTheDocument()
    expect(within(form()).getByLabelText('Organization name')).toHaveValue('BluePeak Mortgage Group')
    expect(within(form()).getByLabelText('Web domain')).toHaveValue('bluepeak.example.com')
    expect(within(form()).getByLabelText('Time zone')).toHaveValue('America/Denver')
    expect(within(form()).getByLabelText('Headquarters city')).toHaveValue('Denver')
    expect(within(form()).getByLabelText('State or region')).toHaveValue('CO')
    expect(within(form()).getByLabelText('Country')).toHaveValue('US')
    expect(screen.getByText('Mortgage broker')).toBeInTheDocument()
    expect(screen.getByText('Active', { selector: '[data-slot="badge"]' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Platinum/ })).toHaveAttribute(
      'href',
      '/team-admin/mortgage/plan-seats-modules',
    )
    expect(screen.getByText('7 in use, limit 30')).toBeInTheDocument()
    expect(screen.getByText('Not changed since the account was set up.')).toBeInTheDocument()
  })

  it('shows the Realtor CRM its own organization', () => {
    as('user_020', 'realtor')
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.getAllByText('Realtor CRM').length).toBe(2)
    expect(within(form()).getByLabelText('Organization name')).toHaveValue('Keystone Realty Partners')
    expect(screen.getByText('Realtor brokerage')).toBeInTheDocument()
    expect(screen.getByText('Summit Gold Plus', { exact: false })).toBeInTheDocument()
  })

  it('lists both CRMs of an organization that has both', () => {
    as('user_040')
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.getByText('Mortgage and realty')).toBeInTheDocument()
    const badges = screen.getAllByText(/ CRM$/, { selector: '[data-slot="badge"]' }).map((b) => b.textContent)
    expect(badges).toEqual(expect.arrayContaining(['Mortgage CRM', 'Realtor CRM']))
  })

  it('shows how far the set-up has got, and what is left', () => {
    as('user_010')
    const { unmount } = renderWithStore(<OrganizationProfilePage />)
    expect(screen.getByText('8 of 8 steps done.')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Set-up steps' })).getAllByRole('listitem')).toHaveLength(
      8,
    )
    unmount()
    as('user_050', 'realtor')
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.getByText('3 of 8 steps done.')).toBeInTheDocument()
    expect(screen.getByText('Pipelines configured')).toBeInTheDocument()
  })

  it('tells an organization on trial when it ends', () => {
    as('user_050', 'realtor')
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.getByText('The organization is on trial')).toBeInTheDocument()
  })

  it('saves nothing to start with, and says everything is saved', () => {
    as('user_010')
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.getByText('Everything is saved.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled()
  })

  it('saves a change, writes the old and new value in the audit log, and says who changed it', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationProfilePage />)
    const name = within(form()).getByLabelText('Organization name')
    await user.clear(name)
    await user.type(name, 'BluePeak Lending Group')
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument()
    await user.selectOptions(within(form()).getByLabelText('Time zone'), 'America/Chicago')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(save(store)).toMatchObject({
      name: 'BluePeak Lending Group',
      timezone: 'America/Chicago',
      updatedByUserId: 'user_010',
    })
    expect(selectReportsState(store.getState()).audit[0]).toMatchObject({
      action: 'TENANT_PROFILE_UPDATED',
      category: 'CONFIGURATION',
      entityType: 'TENANT',
      changes: [
        { field: 'name', oldValue: 'BluePeak Mortgage Group', newValue: 'BluePeak Lending Group' },
        { field: 'timezone', oldValue: 'America/Denver', newValue: 'America/Chicago' },
      ],
    })
    expect(screen.getByText('Everything is saved.')).toBeInTheDocument()
    expect(screen.getByText(/Last changed .* by Emily Carter/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled()
  })

  it('cleans a web address typed with a protocol and capitals', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationProfilePage />)
    const domain = within(form()).getByLabelText('Web domain')
    await user.clear(domain)
    await user.type(domain, 'https://WWW.BluePeakLending.example.com/home')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(save(store).primaryDomain).toBe('bluepeaklending.example.com')
    expect(within(form()).getByLabelText('Web domain')).toHaveValue('bluepeaklending.example.com')
  })

  it('explains what is wrong and saves nothing', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationProfilePage />)
    await user.clear(within(form()).getByLabelText('Organization name'))
    await user.clear(within(form()).getByLabelText('Web domain'))
    await user.type(within(form()).getByLabelText('Web domain'), 'not a domain')
    await user.clear(within(form()).getByLabelText('Headquarters city'))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(within(form()).getByText('Enter the organization’s name.')).toBeInTheDocument()
    expect(within(form()).getByText('Enter a web address such as example.com.')).toBeInTheDocument()
    expect(within(form()).getByText('Enter the city.')).toBeInTheDocument()
    expect(save(store).name).toBe('BluePeak Mortgage Group')
    expect(selectReportsState(store.getState()).audit).toEqual([])
  })

  it('refuses a domain that another organization uses', async () => {
    const user = userEvent.setup()
    as('user_010')
    const { store } = renderWithStore(<OrganizationProfilePage />)
    const domain = within(form()).getByLabelText('Web domain')
    await user.clear(domain)
    await user.type(domain, 'keystonerealty.example.com')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(within(form()).getByText('Another organization already uses this domain.')).toBeInTheDocument()
    expect(save(store).primaryDomain).toBe('bluepeak.example.com')
  })

  it('discards what was typed', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<OrganizationProfilePage />)
    const name = within(form()).getByLabelText('Organization name')
    await user.clear(name)
    await user.type(name, 'Something else')
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(name).toHaveValue('BluePeak Mortgage Group')
    expect(screen.getByText('Everything is saved.')).toBeInTheDocument()
  })

  it('does not call a name that only differs by spaces a change', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<OrganizationProfilePage />)
    await user.type(within(form()).getByLabelText('Organization name'), '   ')
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled()
  })

  it('lets the same domain stay when only the case differs', async () => {
    const user = userEvent.setup()
    as('user_010')
    renderWithStore(<OrganizationProfilePage />)
    const domain = within(form()).getByLabelText('Web domain')
    await user.clear(domain)
    await user.type(domain, 'BLUEPEAK.example.com')
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled()
  })

  it('shows the profile read only to a person who may not change it', () => {
    as('user_010')
    signIn('user_010', { roleId: 'role_without_any_permission' })
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.getByText('You can read the profile but not change it')).toBeInTheDocument()
    expect(within(form()).getByLabelText('Organization name')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save profile' })).not.toBeInTheDocument()
  })

  it('shows the skeleton while the session loads', () => {
    as('user_010')
    resetSession()
    renderWithStore(<OrganizationProfilePage />)
    expect(screen.queryByRole('heading', { name: 'Organization Profile' })).not.toBeInTheDocument()
  })
})

describe('the name in the rest of the app', () => {
  it('follows a change of the organization’s name at once', async () => {
    const user = userEvent.setup()
    as('user_010')
    function Probe() {
      const session = useTeamAdminSession()
      return <p data-testid="header-name">{session.status === 'ready' ? session.tenantName : '-'}</p>
    }
    renderWithStore(
      <>
        <Probe />
        <OrganizationProfilePage />
      </>,
    )
    expect(screen.getByTestId('header-name')).toHaveTextContent('BluePeak Mortgage Group')
    const name = within(form()).getByLabelText('Organization name')
    await user.clear(name)
    await user.type(name, 'BluePeak Lending Group')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByTestId('header-name')).toHaveTextContent('BluePeak Lending Group')
  })
})
