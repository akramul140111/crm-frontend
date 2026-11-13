import { expect, test, type Page } from '@playwright/test'

type Crm = 'mortgage' | 'realtor'

const PAGES = [
  { slug: 'dashboard', link: 'Overview', heading: 'Overview' },
  { slug: 'users', link: 'Users and Team Management', heading: 'Users and Team Management' },
  { slug: 'roles', link: 'Global Role and Permissions', heading: 'Global Role and Permissions' },
  { slug: 'rate-limits', link: 'Rate Limits', heading: 'Rate Limits' },
  { slug: 'impersonation', link: 'Login As Sessions', heading: 'Login As Sessions' },
  { slug: 'call-routing', link: 'Call Routing', heading: 'Call Routing' },
] as const

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Super Admin' }).click()
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL('**/super-admin/mortgage/dashboard')
}

/** Collects script errors on a page, so a test can say none happened. */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource/.test(message.text()))
      errors.push(message.text())
  })
  return errors
}

/** The desktop sidebar, so a link of the same name elsewhere on the page is not mistaken for it. */
const sidebar = (page: Page) => page.locator('[data-slot="sidebar-container"]')

const statNumber = async (page: Page, label: string) => {
  const card = page.locator('[data-slot="stat-card"]', { hasText: label }).first()
  return (await card.locator('[data-slot="stat-value"]').innerText()).trim()
}

test.describe('Platform & Ecosystem Control pages', () => {
  test('every page opens in both CRMs, with its title and the CRM it is in, and no script errors', async ({
    page,
  }) => {
    const errors = watchErrors(page)
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      for (const { slug, heading } of PAGES) {
        await page.goto(`/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
        await expect(page.getByText('This page could not be found.')).toHaveCount(0)
        await expect(
          page.getByRole('button', {
            name: new RegExp(`Current CRM: ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`),
          }),
        ).toBeVisible()
      }
    }
    expect(errors).toEqual([])
  })

  test('the sidebar links go to the right pages and keep the CRM', async ({ page }) => {
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/dashboard`)
      for (const { slug, link, heading } of PAGES) {
        await sidebar(page).getByRole('link', { name: link, exact: true }).click()
        await page.waitForURL(`**/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
        await expect(sidebar(page).getByRole('link', { name: link, exact: true })).toHaveAttribute(
          'aria-current',
          'page',
        )
      }
    }
  })

  test('shows different numbers for the two CRMs on the overview, from the same page', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/dashboard')
    const mortgage = { users: await statNumber(page, 'Users'), teams: await statNumber(page, 'Teams') }
    await page.goto('/super-admin/realtor/dashboard')
    const realtor = { users: await statNumber(page, 'Users'), teams: await statNumber(page, 'Teams') }
    expect(mortgage).not.toEqual(realtor)
    expect(Number(mortgage.users)).toBeGreaterThan(Number(realtor.users))
  })

  test('keeps Mortgage and Realtor rate limits apart while switching CRM in the app', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/rate-limits')
    await page.getByRole('button', { name: 'New policy' }).click()
    await page.getByLabel('Policy name').fill('Zzz mortgage only policy')
    await page.getByLabel('Resource').fill('GET /api/v1/zzz')
    await page.getByRole('button', { name: 'Create policy' }).click()
    await expect(page.getByText(/Showing 1 to 6 of 11 policies/)).toBeVisible()

    // Switch CRM inside the app, so the store (and the new policy) stays in memory.
    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Realtor CRM/ }).click()
    await page.waitForURL('**/super-admin/realtor/dashboard')
    await sidebar(page).getByRole('link', { name: 'Rate Limits', exact: true }).click()
    await page.waitForURL('**/super-admin/realtor/rate-limits')
    await expect(page.getByText(/Showing 1 to 6 of 10 policies/)).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search policies' }).fill('zzz')
    await expect(page.getByText('No policies match')).toBeVisible()

    // And back: the Mortgage policy is still there.
    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Mortgage CRM/ }).click()
    await page.waitForURL('**/super-admin/mortgage/dashboard')
    await sidebar(page).getByRole('link', { name: 'Rate Limits', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Search policies' }).fill('zzz')
    await expect(
      page.getByRole('table', { name: /rate-limit policies/ }).getByText('Zzz mortgage only policy'),
    ).toBeVisible()
  })

  test('keeps Login As sessions and call routing rules apart by CRM', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/impersonation')
    await expect(page.getByText(/of 8 sessions/)).toBeVisible()
    await page.goto('/super-admin/realtor/impersonation')
    await expect(page.getByText(/of 7 sessions/)).toBeVisible()
    await page.goto('/super-admin/mortgage/call-routing')
    await expect(page.getByText('BluePeak lending line', { exact: true }).first()).toBeVisible()
    await page.goto('/super-admin/realtor/call-routing')
    await expect(page.getByText('Keystone buyer inquiries', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('BluePeak lending line', { exact: true })).toHaveCount(0)
  })

  test('opens a routing rule on its own page, and the route ID decides which rule it shows', async ({
    page,
  }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/call-routing')
    await page.getByRole('searchbox', { name: 'Search rules' }).fill('BluePeak lending')
    await page.getByRole('button', { name: 'Actions for BluePeak lending line' }).click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    await page.waitForURL('**/super-admin/mortgage/call-routing/rt_mtg_001')
    await expect(page.getByRole('heading', { level: 1, name: 'BluePeak lending line' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Routing flow' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Days the rule applies' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Calls routed by BluePeak lending line' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'BluePeak lending line' })).toBeVisible()
    await page.goto('/super-admin/mortgage/call-routing/rt_mtg_002')
    await expect(page.getByRole('heading', { level: 1, name: 'BluePeak processing desk' })).toBeVisible()
    await page.goto('/super-admin/mortgage/call-routing/rt_nope')
    await expect(page.getByRole('heading', { level: 1, name: 'Routing rule not found' })).toBeVisible()
    await page.goto('/super-admin/realtor/call-routing/rt_mtg_001')
    await expect(page.getByRole('heading', { level: 1, name: 'Routing rule not found' })).toBeVisible()
  })

  test('ends an active Login As session after a confirmation, as a record only', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/realtor/impersonation')
    await page.getByRole('button', { name: 'Actions for impersonation_005' }).click()
    await page.getByRole('menuitem', { name: 'End session' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('no real session exists')
    await page.getByRole('alertdialog').getByRole('button', { name: 'End session' }).click()
    await expect(page.getByText('Session ended').first()).toBeVisible()
    await expect(page.locator('[data-slot="stat-card"]', { hasText: 'Active sessions' })).toContainText('0')
  })

  test('stages permission changes and applies them only after a confirmation', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/roles')
    await page.getByRole('tab', { name: 'Permission Matrix' }).click()
    const cell = page.getByRole('button', { name: /^Create\/suspend tenant accounts for Team Admin:/ })
    await expect(cell).toHaveAccessibleName(/no access/)
    await cell.click()
    await page.getByRole('menuitemradio', { name: 'T · Tenant' }).click()
    await expect(cell).toHaveAccessibleName(/Tenant scope/)
    await expect(page.getByText(/waiting for/)).toContainText('1 change')
    await page.getByRole('button', { name: 'Apply changes' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('Real permissions are not changed')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apply changes' }).click()
    await expect(page.getByText(/No changes waiting/)).toBeVisible()
    await expect(cell).toHaveAccessibleName(/Tenant scope/)
  })

  test('adds a role that then appears in the permission matrix, and deletes it', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/roles')
    await page.getByRole('button', { name: 'Add role' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Role name').fill('Senior Underwriter')
    await expect(dialog.getByLabel('Code')).toHaveValue('SU')
    await dialog.getByRole('combobox', { name: 'Start with the permissions of' }).click()
    await page.getByRole('option', { name: 'Underwriter (UW)' }).click()
    await dialog.getByRole('button', { name: 'Add role' }).click()
    await expect(page.locator('[data-slot="stat-card"]', { hasText: 'Roles' }).first()).toContainText('20')

    await page.getByRole('tab', { name: 'Permission Matrix' }).click()
    await page.getByRole('combobox', { name: 'Permission group' }).click()
    await page.getByRole('option', { name: 'Loans' }).click()
    await expect(
      page.getByRole('button', {
        name: /^Issue conditional approval \/ suspend \/ deny for Senior Underwriter: Tenant scope/,
      }),
    ).toBeVisible()

    await page.getByRole('tab', { name: 'Roles' }).click()
    await page.getByRole('searchbox', { name: 'Search roles' }).fill('senior')
    await page.getByRole('button', { name: 'Actions for Senior Underwriter' }).click()
    await page.getByRole('menuitem', { name: 'Delete role' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete role' }).click()
    await expect(page.locator('[data-slot="stat-card"]', { hasText: 'Roles' }).first()).toContainText('19')
  })

  test('lists the same internal staff in both CRMs, and edits a user from the users page', async ({
    page,
  }) => {
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as Crm[]) {
      await page.goto(`/super-admin/${crm}/users`)
      await expect(page.getByText(/Showing 1 to 8 of 17 users/)).toBeVisible()
      await expect(page.getByText(/not managed here/)).toBeVisible()
    }
    await page.getByRole('searchbox', { name: 'Search users' }).fill('noah patel')
    await page.getByRole('button', { name: 'Actions for Noah Patel' }).click()
    await page.getByRole('menuitem', { name: /Edit, change team or role/ }).click()
    await page.getByLabel('Job title').fill('Senior Content Marketer')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('User updated')).toBeVisible()
    await page.getByRole('button', { name: 'Noah Patel', exact: true }).click()
    await expect(page.getByRole('dialog').getByText('Senior Content Marketer')).toBeVisible()
  })

  test('has internal teams and job roles only, never the CRM roles', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/users')
    await page.getByRole('tab', { name: 'Teams' }).click()
    for (const team of ['Sales Team', 'Marketing Team', 'Accounting Team', 'Development Team'])
      await expect(page.getByRole('button', { name: team, exact: true })).toBeVisible()
    await page.getByRole('tab', { name: 'Roles' }).click()
    const table = page.getByRole('table', { name: 'Internal job roles' })
    await expect(table.getByText('Sales Team Lead')).toBeVisible()
    await expect(table.getByText('Software Developer')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create role' })).toBeVisible()
    for (const crmRole of ['Loan Officer', 'Realtor', 'Team Admin', 'White Label'])
      await expect(table.getByText(crmRole)).toHaveCount(0)
  })

  test('edits permissions from the matrix and from the role filter, and sets up a new role', async ({
    page,
  }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/users')
    await page.getByRole('tab', { name: 'Permissions' }).click()
    const matrix = page.getByRole('table', { name: 'Permission matrix' })
    await expect(matrix.getByRole('button', { name: 'Open permissions of Super Admin' })).toBeVisible()
    const row = matrix.getByRole('row', { name: /Users and Team Management/ })
    await expect(row.getByText('1 of 11 roles')).toBeVisible()

    // Click a cell: none, then read only.
    await matrix
      .getByRole('button', { name: 'Sales Manager, Users and Team Management: No access. Change' })
      .click()
    await expect(row.getByText('2 of 11 roles')).toBeVisible()

    // The role filter shows one role, and a page is changed with its own Read, Write and Edit switches.
    await page.getByLabel('Role', { exact: true }).selectOption('staff_role_sales_manager')
    await expect(page.getByRole('heading', { name: 'Sales Manager' })).toBeVisible()
    await page
      .locator('[data-section="platform"]')
      .getByRole('button', { name: /Show [0-9]+ sub-categories/ })
      .click()
    await page.getByRole('switch', { name: 'Write Users and Team Management' }).click()
    await page.getByRole('switch', { name: 'Edit Users and Team Management' }).click()
    await expect(page.getByRole('switch', { name: 'Edit Users and Team Management' })).toBeChecked()
    await page.getByLabel('Role', { exact: true }).selectOption('ALL')
    await expect(row.getByText('Full', { exact: true })).toHaveCount(2)

    await page.getByRole('tab', { name: 'Roles' }).click()
    await page.getByRole('button', { name: 'Create role' }).click()
    const form = page.getByRole('dialog', { name: 'Create role' })
    await form.getByLabel('Role name').fill('Sales Operations Analyst')
    await form.getByLabel('Job responsibilities').fill('Keeps the sales reports.')
    await form.getByRole('combobox', { name: 'Department' }).click()
    await page.getByRole('option', { name: 'Sales', exact: true }).click()
    await form.getByRole('combobox', { name: 'Level' }).click()
    await page.getByRole('option', { name: 'Team member' }).click()
    await form.getByRole('button', { name: 'Next: set permissions' }).click()
    const setup = page.getByRole('dialog', { name: 'Set up permissions for Sales Operations Analyst' })
    await setup.getByRole('switch', { name: 'Write all of Support' }).click()
    await setup.getByRole('button', { name: 'Create role' }).click()
    await page.getByRole('tab', { name: 'Permissions' }).click()
    await expect(
      matrix.getByRole('button', { name: 'Open permissions of Sales Operations Analyst' }),
    ).toBeVisible()
  })

  test('is still protected: a signed-out visitor is sent to log in', async ({ page }) => {
    for (const { slug } of PAGES) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      await page.waitForURL('**/login**')
      expect(new URL(page.url()).searchParams.get('next')).toBe(`/super-admin/mortgage/${slug}`)
    }
  })
})

test.describe('responsive layout', () => {
  for (const [name, size] of [
    ['phone', { width: 390, height: 844 }],
    ['tablet', { width: 820, height: 1180 }],
    ['laptop', { width: 1280, height: 800 }],
  ] as const) {
    test(`no page scrolls sideways on a ${name}`, async ({ page }) => {
      await page.setViewportSize(size)
      await signIn(page)
      for (const crm of ['mortgage', 'realtor'] as Crm[]) {
        for (const { slug } of PAGES) {
          await page.goto(`/super-admin/${crm}/${slug}`)
          await page.waitForLoadState('networkidle')
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
          expect(overflow, `${crm}/${slug} at ${size.width}px`).toBeLessThanOrEqual(0)
        }
      }
    })
  }
})
