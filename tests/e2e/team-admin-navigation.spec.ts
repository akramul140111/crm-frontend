import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'Demo@CRM2026!'

/** Signs in with an account's email. The demo buttons fill the form; typing the email reaches the other tenants' admins. */
async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
}

const MORTGAGE_ADMIN = 'emily.carter@bluepeak.example.com' // BluePeak Mortgage Group: Mortgage CRM only
const REALTOR_ADMIN = 'rachel.donovan@keystonerealty.example.com' // Keystone Realty Partners: Realtor CRM only
const BOTH_ADMIN = 'benjamin.shaw@lakeshorehomes.example.com' // Lakeshore Homes & Loans: both CRMs

const sections = (page: Page) =>
  page.locator('[data-slot="sidebar-content"] [data-slot="sidebar-menu-item"] > div > button')

async function pagesIn(page: Page, section: string) {
  const row = page.getByRole('button', { name: section, exact: true })
  if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click()
  const links = page.locator('[data-slot="sidebar-menu-sub-button"]')
  await expect(links.first()).toBeVisible()
  return links.allInnerTexts()
}

test.describe('Team Admin sidebar', () => {
  test('Team Admin Mortgage logs in straight to the Mortgage CRM with its sections', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await expect(
      page.locator('[data-slot="sidebar"]').getByRole('link', { name: 'Dashboard', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('[data-slot="sidebar"]')).toBeVisible()
    await expect(sections(page)).toHaveText([
      'Users & Teams',
      'Leads & CRM',
      'Communications',
      'Outreach & Compliance',
      'Tasks & Collaboration',
      'Pipelines & Automation',
      'HR & Attendance',
      'Partners & Lenders',
      'Reports & Audit',
      'Wallet & Billing',
      'Organization Settings',
      'Help & Support',
    ])
  })

  test('shows Mortgage-only pages and not Realtor-only ones', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    const leads = await pagesIn(page, 'Leads & CRM')
    expect(leads).toContain('Loan Files')
    expect(leads).not.toContain('Listings & Transactions')
    expect(await pagesIn(page, 'Partners & Lenders')).toContain('Lenders')
  })

  test('Team Admin Realtor logs in straight to the Realtor CRM with Realtor-only pages', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    const leads = await pagesIn(page, 'Leads & CRM')
    expect(leads).toContain('Listings & Transactions')
    expect(leads).not.toContain('Loan Files')
    expect(await pagesIn(page, 'Partners & Lenders')).not.toContain('Lenders')
  })

  test('has no organization box and no CRM selector in the sidebar', async ({ page }) => {
    await signIn(page, BOTH_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await expect(page.getByRole('button', { name: 'Leads & CRM' })).toBeVisible()
    await expect(page.getByText('Current CRM')).toHaveCount(0)
    await expect(page.locator('[data-slot="team-admin-workspace"]')).toHaveCount(0)
  })

  test('a page link opens its page, marks it active and keeps the sidebar', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await pagesIn(page, 'Help & Support')
    await page.getByRole('link', { name: 'Support Tickets', exact: true }).click()
    await page.waitForURL('**/team-admin/mortgage/support-tickets')
    await expect(page.getByRole('heading', { name: 'Support Tickets', exact: true })).toBeVisible()
    await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    await expect(
      page.locator('[data-slot="sidebar-menu-sub-button"]', { hasText: 'Support Tickets' }),
    ).toHaveAttribute('aria-current', 'page')
  })

  test('collapses to an icon bar and expands again', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
    await page.getByRole('button', { name: 'Expand sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible()
  })

  test('does not open the CRM the organization has not switched on', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/realtor/leads')
    await expect(page.locator('[data-slot="card"][role="alert"]')).toContainText(
      'Realtor CRM is not available',
    )
  })

  test('a Mortgage-only page is not found under the Realtor CRM', async ({ page }) => {
    await signIn(page, BOTH_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/realtor/loan-files')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
  })

  test('keeps a Team Admin out of the Super Admin area', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/super-admin/mortgage/dashboard')
    await page.waitForURL('**/team-admin/**')
    await expect(page.getByText('Platform & Ecosystem Control')).toHaveCount(0)
  })

  test('works on a phone: the menu opens as a drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.getByRole('button', { name: 'Toggle Sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Leads & CRM' })).toBeVisible()
  })
})

test.describe('Team Admin dashboard', () => {
  test('the Mortgage dashboard shows loan files, charts and what needs attention', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await expect(page.getByRole('heading', { name: /Welcome back, Emily/ })).toBeVisible()
    const numbers = page.getByRole('region', { name: 'Key numbers' })
    await expect(numbers.getByText('Active loan files')).toBeVisible()
    await expect(numbers.getByText('Active listings')).toHaveCount(0)
    await expect(page.getByText('Loan files by status')).toBeVisible()
    await expect(page.getByText('Needs your attention')).toBeVisible()
    for (const label of ['Total users', 'Total teams', 'Total revenue']) {
      await expect(numbers.getByText(label)).toBeVisible()
    }
    const credits = page.getByRole('region', { name: 'Credits' })
    for (const label of ['AI credits', 'SMS credits', 'Voice call credits']) {
      await expect(credits.getByText(label, { exact: true })).toBeVisible()
    }
    // BluePeak has add-ons and optional modules, so both panels show.
    await expect(page.locator('[data-slot="modules-panel"]')).toHaveCount(2)
    await expect(page.locator('[data-slot="chart"]').first()).toBeVisible()
  })

  test('the Realtor dashboard shows listings and deals', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await expect(page.getByRole('heading', { name: /Welcome back, Rachel/ })).toBeVisible()
    const numbers = page.getByRole('region', { name: 'Key numbers' })
    await expect(numbers.getByText('Active listings')).toBeVisible()
    await expect(numbers.getByText('Active loan files')).toHaveCount(0)
    await expect(page.getByText('Listings by status')).toBeVisible()
    await expect(
      page.getByRole('region', { name: 'Credits' }).getByText('AI credits', { exact: true }),
    ).toBeVisible()
    // Keystone has add-ons but no optional modules, so only the add-ons panel shows.
    await expect(page.locator('[data-slot="modules-panel"]')).toHaveCount(1)
    await expect(page.locator('[data-slot="modules-panel"][data-kind="add-on"]')).toBeVisible()
  })

  test('a headline card opens its page', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page
      .getByRole('region', { name: 'Key numbers' })
      .getByRole('link', { name: /Open tasks/ })
      .click()
    await page.waitForURL('**/team-admin/mortgage/tasks')
    await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()
  })

  test('has no horizontal scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })
})

test.describe('Team Admin demo logins', () => {
  for (const [button, url, home] of [
    ['Team Admin Mortgage', '**/team-admin/mortgage/dashboard', 'Loan Files'],
    ['Team Admin Realtor', '**/team-admin/realtor/dashboard', 'Listings & Transactions'],
  ] as const) {
    test(`the ${button} button signs in to its own CRM`, async ({ page }) => {
      await page.goto('/login')
      await page.getByRole('button', { name: button }).click()
      await page.getByRole('button', { name: 'Log in' }).click()
      await page.waitForURL(url)
      expect(await pagesIn(page, 'Leads & CRM')).toContain(home)
    })
  }
})

test.describe('Super Admin sidebar is unchanged', () => {
  test('still shows the Super Admin sections to a Super Admin', async ({ page }) => {
    await signIn(page, 'avery.lindqvist@crm-platform.example.com')
    await page.waitForURL('**/super-admin/mortgage/dashboard')
    await expect(sections(page).first()).toHaveText('Platform & Ecosystem Control')
    await expect(page.locator('[data-slot="team-admin-workspace"]')).toHaveCount(0)
  })
})

test.describe('Team Admin Users & Teams pages', () => {
  const OPEN_SECTION_PAGES = ['Users', 'Teams & Branches', 'Roles & Permissions', 'Invitations']

  test('each page opens from the sidebar in the Mortgage CRM and is not a stand-in', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    expect(await pagesIn(page, 'Users & Teams')).toEqual(OPEN_SECTION_PAGES)
    for (const name of OPEN_SECTION_PAGES) {
      await page.locator('[data-slot="sidebar-menu-sub-button"]', { hasText: name }).first().click()
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('the Users page lists the organization’s users and its seats', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/users')
    await expect(page.getByRole('table', { name: 'Users' })).toBeVisible()
    await expect(page.getByText('Emily Carter').first()).toBeVisible()
    await expect(page.getByText('7 of 16 seats used')).toBeVisible()
    await expect(page.getByText('Rachel Donovan')).toHaveCount(0)
  })

  test('adding a user takes a seat', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/users')
    await page.getByRole('button', { name: 'Add user' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add a user' })
    await dialog.getByLabel('First name').fill('Nina')
    await dialog.getByLabel('Last name').fill('Park')
    await dialog.getByLabel('Work email').fill('nina.park@bluepeak.example.com')
    await dialog.getByRole('combobox', { name: 'Role' }).click()
    await page.getByRole('option', { name: 'Loan Officer' }).click()
    await dialog.getByRole('button', { name: 'Add user' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('8 of 16 seats used')).toBeVisible()
  })

  test('clicking a user opens their own page, not a panel, with Users still active in the sidebar', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/users')
    await page.getByRole('link', { name: 'View Sofia Martinez' }).click()
    await page.waitForURL('**/team-admin/mortgage/users/user_012')
    await expect(page.getByRole('heading', { level: 1, name: 'Sofia Martinez' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Membership metadata' })).toBeVisible()
    await expect(
      page.locator('[data-slot="card-title"]', { hasText: 'Recent lead assignments' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Users', exact: true }).first()).toHaveAttribute(
      'aria-current',
      'page',
    )
    for (const tab of ['Activity Logs', 'Pipeline Leads', 'Roles & Permissions', 'Overview & KPIs']) {
      await page.getByRole('tab', { name: tab }).click()
      await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true')
    }
  })

  test('a user added in this session has a working page too', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/users')
    await page.getByRole('button', { name: 'Add user' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add a user' })
    await dialog.getByLabel('First name').fill('Nina')
    await dialog.getByLabel('Last name').fill('Park')
    await dialog.getByLabel('Work email').fill('nina.park@bluepeak.example.com')
    await dialog.getByRole('combobox', { name: 'Role' }).click()
    await page.getByRole('option', { name: 'Loan Officer' }).click()
    await dialog.getByRole('button', { name: 'Add user' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('link', { name: 'View Nina Park' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Nina Park' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Resend invitation' })).toBeVisible()
  })

  test('another organization’s user is not found, and a bad CRM is a 404', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/users/user_020')
    await expect(page.getByText('User not found')).toBeVisible()
    await expect(page.getByText('Rachel Donovan')).toHaveCount(0)
    await page.goto('/team-admin/nowhere/users/user_012')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
  })

  test('Teams & Branches has Add team, Add branch and an All Branches tab', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/teams-branches')
    await expect(page.getByRole('button', { name: 'Add team' })).toBeVisible()
    await page.getByRole('button', { name: 'Add branch' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add branch' })
    await dialog.getByLabel('Name').fill('Denver Branch')
    await dialog.getByRole('combobox', { name: 'Manager' }).click()
    await page.getByRole('option', { name: 'Jordan Ellis' }).click()
    await dialog.getByRole('button', { name: 'Add branch' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('tab', { name: 'All Branches' }).click()
    await expect(page.getByRole('table', { name: 'Branches' }).getByText('Denver Branch')).toBeVisible()
  })

  test('the Realtor CRM shows Realtor teams and roles, not mortgage ones', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/teams-branches')
    await expect(page.getByRole('button', { name: /Keystone Buyers Team/ })).toBeVisible()
    await expect(page.getByText('BluePeak HQ')).toHaveCount(0)
    await page.goto('/team-admin/realtor/roles-permissions')
    await expect(page.getByRole('button', { name: /^Realtor \/ Real Estate Agent/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Loan Officer/ })).toHaveCount(0)
  })

  test('a preset role is changed for the organization, can be reset, and a clone can be changed', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/roles-permissions')
    await page.getByRole('button', { name: /^Loan Officer/ }).click()
    await expect(page.getByText(/is a preset role from the platform/)).toBeVisible()
    await page.getByRole('button', { name: 'Lead, View: Allowed' }).click()
    await expect(page.getByText('Changed for your organization')).toBeVisible()
    await page.getByRole('button', { name: 'Reset to the original' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Reset role' }).click()
    await expect(page.getByText('Changed for your organization')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Lead, View: Allowed' })).toBeVisible()
    await page.getByRole('button', { name: 'Clone' }).click()
    await page
      .getByRole('dialog', { name: 'Create a role' })
      .getByRole('button', { name: 'Create role' })
      .click()
    await expect(page.getByRole('heading', { level: 1, name: 'Loan Officer (copy)' })).toBeVisible()
    await page.getByRole('button', { name: 'Lead, Delete: Not allowed' }).click()
    await expect(page.getByRole('button', { name: 'Lead, Delete: Allowed' })).toBeVisible()
  })

  test('has no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of ['users', 'users/user_012', 'teams-branches', 'roles-permissions', 'invitations']) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
  })
})

test.describe('Team Admin Leads & CRM pages', () => {
  test('the Mortgage CRM has Leads, Loan Files, Lead Routing and Lead Sources, all built', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    expect(await pagesIn(page, 'Leads & CRM')).toEqual([
      'Leads',
      'Loan Files',
      'Lead Routing',
      'Lead Sources',
    ])
    for (const name of ['Leads', 'Loan Files', 'Lead Routing', 'Lead Sources']) {
      await page.locator('[data-slot="sidebar-menu-sub-button"]', { hasText: name }).first().click()
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('the Realtor CRM has Listings & Transactions instead of Loan Files', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    expect(await pagesIn(page, 'Leads & CRM')).toEqual([
      'Leads',
      'Listings & Transactions',
      'Lead Routing',
      'Lead Sources',
    ])
    await page.goto('/team-admin/realtor/listings-transactions')
    await expect(page.getByRole('heading', { level: 1, name: 'Listings & Transactions' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Listings' })).toBeVisible()
    await page.goto('/team-admin/realtor/loan-files')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
  })

  test('the Leads page lists leads, assigns them in bulk, and imports a CSV', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads')
    await expect(page.getByRole('table', { name: 'Leads' })).toBeVisible()
    await expect(page.getByText('Showing 1 to 10 of 14 leads')).toBeVisible()
    await page.getByRole('checkbox', { name: 'Select Michael Turner' }).check()
    await page.getByRole('checkbox', { name: 'Select Tasha Reed' }).check()
    await expect(page.getByText('2 selected')).toBeVisible()
    await page.locator('[data-slot="bulk-bar"]').getByRole('button', { name: 'Assign' }).click()
    const assign = page.getByRole('dialog', { name: 'Assign 2 leads' })
    await assign.getByRole('combobox', { name: 'Assign to' }).click()
    await page.getByRole('option', { name: 'Grace Kim' }).click()
    await assign.getByRole('button', { name: 'Assign' }).click()
    await expect(assign).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Michael Turner/ })).toContainText('Grace Kim')

    await page.getByRole('button', { name: 'Import leads' }).click()
    const dialog = page.getByRole('dialog', { name: 'Import leads' })
    await dialog.getByRole('button', { name: 'Use the example' }).click()
    await dialog.getByRole('button', { name: 'Check file' }).click()
    await expect(dialog.getByText(/2 leads are ready to import/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Import 2 leads' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('Showing 1 to 10 of 16 leads')).toBeVisible()
  })

  test('the Kanban view has a column for each workflow phase and gates a card dragged forward', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads')
    await page.getByRole('button', { name: 'Kanban view' }).click()
    const board = page.getByRole('list', { name: 'Lead pipeline board' })
    await expect(board).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Pipeline' })).toContainText('Purchase Pipeline')
    const intake = board.getByRole('listitem', { name: 'Lead Intake' })
    const prequal = board.getByRole('listitem', { name: 'Pre-Qualification' })
    const processing = board.getByRole('listitem', { name: 'Application & Processing' })
    await expect(intake.getByRole('article')).toHaveCount(4)
    // A lead cannot leave a phase until its exit criteria are met, so the drop asks for the missing one.
    await intake.getByRole('article', { name: 'Jasmine Wright' }).dragTo(prequal)
    const gate = page.getByRole('dialog', { name: 'Not ready to move Jasmine Wright' })
    await expect(gate).toBeVisible()
    await expect(gate.getByRole('button', { name: 'Move to Pre-Qualification' })).toBeDisabled()
    await gate.getByRole('checkbox', { name: 'Lead marked Engaged / Qualified for Review' }).click()
    await gate.getByRole('button', { name: 'Move to Pre-Qualification' }).click()
    await expect(gate).toHaveCount(0)
    await expect(prequal.getByRole('article', { name: 'Jasmine Wright' })).toBeVisible()
    await expect(intake.getByRole('article')).toHaveCount(3)
    // Wait for the dialog to finish closing before the next drag.
    await expect(page.getByRole('dialog', { name: /Not ready/ })).toHaveCount(0)
    // Going back to an earlier phase needs nothing.
    await processing.getByRole('article', { name: 'Michael Turner' }).dragTo(prequal)
    await expect(prequal.getByRole('article', { name: 'Michael Turner' })).toBeVisible()
    // Another pipeline has its own leads, in the same phases.
    await page.getByRole('combobox', { name: 'Pipeline' }).click()
    await page.getByRole('option', { name: 'Refinance Pipeline' }).click()
    await expect(
      board
        .getByRole('listitem', { name: 'Underwriting & Clear to Close' })
        .getByRole('article', { name: 'Kevin Alvarez' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'List view' }).click()
    await expect(page.getByRole('table', { name: 'Leads' })).toBeVisible()
  })

  test('a lead opens on its own page, not a panel, with its phase, loan sections and actions', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads')
    await page.getByRole('searchbox', { name: 'Search leads' }).fill('michael turner')
    await page.getByRole('link', { name: /^Michael Turner/ }).click()
    await page.waitForURL('**/team-admin/mortgage/leads/lead_001')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Michael Turner' })).toBeVisible()
    // Leads stays the active item in the sidebar.
    await expect(
      page
        .locator(
          '[data-slot="sidebar-content"] [aria-current="page"], [data-slot="sidebar-content"] [data-active="true"]',
        )
        .first(),
    ).toBeVisible()
    // The sections are split into tabs: the overview opens first, and each tab shows only its own sections.
    const tabs = page.getByRole('tablist', { name: 'Lead sections' })
    await expect(tabs.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('region', { name: 'Workflow phase' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Documents vault' })).toHaveCount(0)
    await tabs.getByRole('tab', { name: 'Loan', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Loan requirements' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Workflow phase' })).toHaveCount(0)
    await tabs.getByRole('tab', { name: 'Documents & compliance' }).click()
    await expect(page.getByRole('region', { name: 'Documents vault' })).toBeVisible()
    await tabs.getByRole('tab', { name: 'Timeline' }).click()
    await expect(page.getByRole('region', { name: 'Interaction history & timeline' })).toBeVisible()
    // A quick note goes on the timeline.
    await page.getByRole('textbox', { name: 'Quick agent note' }).fill('Wants a rate lock')
    await page.getByRole('button', { name: 'Save note' }).click()
    await expect(page.getByRole('list', { name: 'Timeline' }).getByText('Wants a rate lock')).toBeVisible()
    await page.getByRole('navigation', { name: 'breadcrumb' }).getByRole('link', { name: 'Leads' }).click()
    await page.waitForURL('**/team-admin/mortgage/leads')
  })

  test('a Realtor lead has buyer sections, and a lead of the other CRM is not found', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/leads/lead_024')
    await expect(page.getByRole('heading', { level: 1, name: 'James Harper' })).toBeVisible()
    const tabs = page.getByRole('tablist', { name: 'Lead sections' })
    await tabs.getByRole('tab', { name: 'Client & property' }).click()
    await expect(page.getByRole('region', { name: 'Buyer requirements' })).toBeVisible()
    await tabs.getByRole('tab', { name: 'Offers & deal' }).click()
    await expect(page.getByRole('region', { name: 'Transaction' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Loan requirements' })).toHaveCount(0)
    await expect(tabs.getByRole('tab', { name: 'Documents & compliance' })).toHaveCount(0)
    await page.goto('/team-admin/realtor/leads/lead_001')
    await expect(page.getByText('Lead not found')).toBeVisible()
  })

  test('the lead page has no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads/lead_001')
    await expect(page.getByRole('heading', { level: 1, name: 'Michael Turner' })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('Loan Files are filtered by pipeline and shown by the stage that is chosen', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/loan-files')
    const stages = page.getByRole('list', { name: 'Stages' })
    await expect(stages.getByRole('button')).toHaveCount(9)
    await stages.getByRole('button', { name: /Underwriting & Clear to Close/ }).click()
    const table = page.getByRole('table', { name: 'Loan files' })
    await expect(table.getByText('Kevin Alvarez').first()).toBeVisible()
    await expect(table.getByText('Michael Turner')).toHaveCount(0)
    await page.getByRole('combobox', { name: 'Pipeline' }).click()
    await page.getByRole('option', { name: 'Refinance' }).click()
    await expect(table.getByRole('row')).toHaveCount(2)
    await page.getByRole('combobox', { name: 'Pipeline' }).click()
    await page.getByRole('option', { name: 'Commercial' }).click()
    await expect(page.getByText('No files here')).toBeVisible()
  })

  test('the Communications pages are built: Team Inbox, SMS, Email, Calls and AI Draft Approvals', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['team-inbox', 'Team chat'],
      ['sms', 'SMS'],
      ['email', 'Email'],
      ['calls', 'Calls'],
      ['ai-draft-approvals', 'AI Draft Approvals'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('the Team Inbox is the team chat: chats on the left, messages on the right, and a message is sent', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/team-inbox')
    const chat = page.locator('[data-slot="team-chat"]')
    await expect(chat).toBeVisible()
    // No tabs, header or cards: only the chat.
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await expect(page.locator('[data-slot="page-header"]')).toHaveCount(0)
    await expect(page.locator('[data-slot="stat-card"]')).toHaveCount(0)
    await expect(chat.getByRole('button', { name: /^lending/ })).toBeVisible()
    await chat.getByRole('button', { name: /^lending/ }).click()
    await expect(chat.getByRole('region', { name: 'Chat lending' })).toBeVisible()
    await chat.getByRole('textbox', { name: 'Message' }).fill('Who is covering the 3pm call?')
    await chat.getByRole('button', { name: 'Send message' }).click()
    await expect(
      chat.getByRole('list', { name: 'Messages' }).getByText('Who is covering the 3pm call?'),
    ).toBeVisible()
    await expect(chat.getByRole('textbox', { name: 'Message' })).toHaveValue('')
    await chat.getByRole('textbox', { name: 'Message' }).fill('Sent with Enter')
    await chat.getByRole('textbox', { name: 'Message' }).press('Enter')
    await expect(chat.getByRole('list', { name: 'Messages' }).getByText('Sent with Enter')).toBeVisible()
    await chat.getByRole('button', { name: /^processing/ }).click()
    await expect(chat.getByRole('textbox', { name: 'Message' })).toHaveCount(0)
    await chat.getByRole('button', { name: /^announcements/ }).click()
    await expect(chat.getByRole('note')).toContainText('Announcements are one-way')
  })

  test('the Realtor CRM has the same team chat', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/team-inbox')
    const chat = page.locator('[data-slot="team-chat"]')
    await expect(chat.getByRole('region', { name: 'Chat listings' })).toBeVisible()
    await chat.getByRole('textbox', { name: 'Message' }).fill('New listing tomorrow')
    await chat.getByRole('button', { name: 'Send message' }).click()
    await expect(chat.getByRole('list', { name: 'Messages' }).getByText('New listing tomorrow')).toBeVisible()
  })

  test('SMS and Email switch to their delivery views, and Calls to the web phone', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/sms')
    await page.getByRole('link', { name: 'Delivery & credits' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'SMS delivery & credits' })).toBeVisible()
    await expect(page.getByText('Credits used')).toBeVisible()
    await page.goto('/team-admin/mortgage/email')
    await page.getByRole('link', { name: 'Delivery & engagement' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Email delivery & engagement' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Suppressed addresses' })).toBeVisible()
    await page.goto('/team-admin/mortgage/calls?view=reports')
    await expect(page.getByText('Billed minutes')).toBeVisible()
    await page.getByRole('tab', { name: 'Dialer' }).click()
    await page.waitForURL('**/team-admin/mortgage/calls')
    await expect(page.getByRole('table', { name: 'Contacts to call' })).toBeVisible()
  })

  test('a waiting AI draft is approved, and a blocked one can only be rewritten or rejected', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/ai-draft-approvals')
    const table = page.getByRole('table', { name: 'AI drafts' })
    await expect(table.getByRole('row')).toHaveCount(7)
    // The blocked draft quotes a rate: there is no plain Approve.
    await table
      .getByRole('row', { name: /5\.99%/ })
      .getByRole('link')
      .first()
      .click()
    await page.waitForURL('**/team-admin/mortgage/ai-draft-approvals/ai_draft_*')
    await expect(page.getByText('Quotes an interest rate').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)
    await page
      .getByRole('textbox', { name: 'Draft text' })
      .fill('Hi, do you have 15 minutes to talk this week?')
    await page.getByRole('button', { name: 'Approve with my changes' }).click()
    await expect(page.locator('[data-slot="draft-hero"]:visible')).toContainText('Edited and approved')
    await page.getByRole('link', { name: 'Back to AI Draft Approvals' }).click()
    await page.waitForURL('**/team-admin/mortgage/ai-draft-approvals')
    await expect(table.getByRole('row', { name: /talk this week/ })).toContainText('Edited and approved')
    // The waiting voicemail script is approved as written.
    await table
      .getByRole('row', { name: /Voicemail script/ })
      .filter({ hasText: 'Waiting for review' })
      .getByRole('link')
      .first()
      .click()
    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(page.locator('[data-slot="draft-hero"]:visible')).toContainText('Approved')
    await page.getByRole('link', { name: 'Back to AI Draft Approvals' }).click()
    await expect(page.getByText('Waiting for review').first()).toBeVisible()
  })

  test('the Communications pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of ['team-inbox', 'sms', 'email', 'calls', 'ai-draft-approvals']) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test('the Outreach & Compliance pages are built, for both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['templates', 'Templates & Snippets'],
      ['follow-up-sequences', 'Follow-Up Sequences'],
      ['campaigns', 'Drip & Nurture Campaigns'],
      ['consent-dnc', 'Consent Management'],
      ['communication-settings', 'Call windows & frequency caps'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('Follow-Up Sequences, Campaigns and Consent switch to their second view', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/follow-up-sequences')
    await page.getByRole('link', { name: 'Post-closing follow-up' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Post-Closing & Long-Term Follow-Up' }),
    ).toBeVisible()
    await page.goto('/team-admin/mortgage/campaigns')
    await page.getByRole('link', { name: 'SMS keywords' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'SMS keywords' })).toBeVisible()
    await page.goto('/team-admin/mortgage/consent-dnc')
    await page.getByRole('link', { name: 'Consent vault' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Consent vault & compliance records' }),
    ).toBeVisible()
    await page.getByRole('tab', { name: 'Bulk scrubs' }).click()
    await expect(page.getByRole('table', { name: 'Bulk scrub jobs' })).toBeVisible()
  })

  test('a template is created, and the call window and caps are saved', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/templates')
    await page.getByRole('button', { name: 'New template' }).click()
    const dialog = page.getByRole('dialog', { name: 'New template' })
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Thanks for applying')
    await dialog.getByRole('combobox', { name: 'Category' }).click()
    await page.getByRole('option', { name: 'Nurture' }).click()
    await dialog.getByRole('textbox', { name: 'Text message' }).fill('Hi {{firstName}}, thanks for applying!')
    await dialog.getByRole('button', { name: 'Create template' }).click()
    await expect(dialog).toHaveCount(0)
    await page.goto('/team-admin/mortgage/communication-settings')
    const form = page.getByRole('form', { name: 'Call window and caps' })
    await form.getByRole('textbox', { name: 'Opens at' }).fill('09:30')
    await form.getByRole('spinbutton', { name: 'Texts a week' }).fill('3')
    await form.getByRole('button', { name: 'Save rules' }).click()
    await expect(page.getByText('Last saved')).toBeVisible()
    await expect(page.getByText('09:30 - 20:00')).toBeVisible()
  })

  test('the Outreach & Compliance pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      'templates',
      'follow-up-sequences',
      'campaigns',
      'consent-dnc',
      'communication-settings',
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test('the Tasks & Collaboration pages are built, for both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['tasks', 'Tasks'],
      ['task-reports', 'Task Reports'],
      ['announcements-meetings', 'Announcements'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of ['tasks', 'task-reports', 'announcements-meetings']) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('a task is made, worked in its panel, and completed', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/tasks')
    await page.getByRole('button', { name: 'New task' }).click()
    const dialog = page.getByRole('dialog', { name: 'New task' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Send closing disclosure')
    await dialog.getByRole('combobox', { name: 'Task type' }).click()
    await page.getByRole('option', { name: 'Admin task' }).click()
    await dialog.getByRole('button', { name: 'Create task' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByText('Send closing disclosure', { exact: true }).first().click()
    const panel = page.getByRole('dialog', { name: 'Send closing disclosure' })
    await panel.getByRole('button', { name: 'Complete', exact: true }).click()
    const complete = page.getByRole('dialog', { name: 'Complete this task' })
    await complete.getByRole('textbox', { name: /Completion note/ }).fill('Sent by email')
    await complete.getByRole('button', { name: 'Complete task' }).click()
    await expect(complete).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Reopen' })).toBeVisible()
    await expect(panel.getByText('Sent by email').first()).toBeVisible()
  })

  test('Tasks switches to recurring tasks and to statuses & types, and shows a calendar', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/tasks')
    await page.getByRole('link', { name: 'Recurring & scheduled' }).click()
    await expect(page.getByRole('table', { name: 'Recurring schedules' })).toBeVisible()
    await page.getByRole('link', { name: 'Statuses & types' }).click()
    await expect(page.getByRole('form', { name: 'Status names' })).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Task views' })
      .getByRole('link', { name: 'Tasks', exact: true })
      .click()
    await page.getByRole('button', { name: 'Calendar' }).click()
    await expect(page.getByRole('table', { name: 'Task calendar' })).toBeVisible()
  })

  test('Task Reports switches between its reports, and Announcements & Meetings between its views', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/task-reports')
    await page.getByRole('tab', { name: 'Weekly' }).click()
    await expect(page.getByRole('table', { name: 'Weekly task report' })).toBeVisible()
    await page.getByRole('tab', { name: 'Escalations' }).click()
    await expect(page.getByRole('table', { name: 'Escalations' })).toBeVisible()
    await page.goto('/team-admin/mortgage/announcements-meetings')
    await expect(page.getByRole('list', { name: 'Announcements' })).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Team communication views' })
      .getByRole('link', { name: 'Meetings' })
      .click()
    await expect(page.getByRole('heading', { level: 1, name: 'Meetings' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Meetings' })).toBeVisible()
  })

  test('an announcement is posted and a meeting is scheduled', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/announcements-meetings')
    await page.getByRole('button', { name: 'New announcement' }).click()
    const post = page.getByRole('dialog', { name: 'New announcement' })
    await post.getByRole('textbox', { name: 'Title' }).fill('Holiday party')
    await post.getByRole('textbox', { name: 'Message' }).fill('Friday at 6.')
    await post.getByRole('button', { name: 'Post announcement' }).click()
    await expect(post).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 2, name: 'Holiday party' })).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Team communication views' })
      .getByRole('link', { name: 'Meetings' })
      .click()
    await page.getByRole('button', { name: 'Schedule meeting' }).click()
    const meeting = page.getByRole('dialog', { name: 'Schedule a meeting' })
    await meeting.getByRole('textbox', { name: 'Title' }).fill('Pipeline kick-off')
    await meeting.getByRole('checkbox', { name: 'Sofia Martinez' }).click()
    await meeting.getByRole('button', { name: 'Schedule meeting' }).click()
    await expect(meeting).toHaveCount(0)
    await expect(page.getByRole('table', { name: 'Meetings' }).getByText('Pipeline kick-off')).toBeVisible()
  })

  test('the Tasks & Collaboration pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      'tasks',
      'tasks?view=recurring',
      'tasks?view=setup',
      'task-reports',
      'announcements-meetings',
      'announcements-meetings?view=meetings',
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test('the Pipelines & Automation pages are built, for both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['pipelines', 'Pipelines'],
      ['workflows', 'Workflows'],
      ['sla-escalations', 'SLA & Escalations'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of ['pipelines', 'workflows', 'sla-escalations']) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('a pipeline is made from a template, a stage is changed, and the history says so', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/pipelines')
    await page.getByRole('button', { name: 'New pipeline' }).click()
    const dialog = page.getByRole('dialog', { name: 'New pipeline' })
    await dialog.getByRole('textbox', { name: 'Pipeline name' }).fill('Second Purchase')
    await dialog.getByRole('textbox', { name: 'Description' }).fill('A second purchase line')
    await dialog.getByRole('combobox', { name: 'Template' }).click()
    await page.getByRole('option', { name: 'Mortgage Default (System Template)' }).click()
    await dialog.getByRole('textbox', { name: 'Stage 2 SLA (days)' }).fill('8')
    await dialog.getByRole('button', { name: 'Add pipeline' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(
      page.getByRole('table', { name: 'Pipelines' }).getByText('Second Purchase', { exact: true }),
    ).toBeVisible()
    await page.getByRole('link', { name: 'History' }).click()
    await expect(
      page.getByRole('table', { name: 'Pipeline history' }).getByText(/Created from/),
    ).toBeVisible()
  })

  test('Pipelines switches to templates, stage tasks and history', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/pipelines')
    const views = page.getByRole('navigation', { name: 'Pipeline views' })
    await views.getByRole('link', { name: 'Templates' }).click()
    await expect(page.getByRole('table', { name: 'Templates' })).toBeVisible()
    await views.getByRole('link', { name: 'Stage tasks' }).click()
    await expect(page.getByRole('table', { name: 'Stage tasks' })).toBeVisible()
    await views.getByRole('link', { name: 'History' }).click()
    await expect(page.getByRole('table', { name: 'Pipeline history' })).toBeVisible()
  })

  test('an automation is built, and a late task is escalated', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/workflows')
    await page.getByRole('button', { name: 'New automation' }).click()
    const dialog = page.getByRole('dialog', { name: 'New automation' })
    await dialog.getByRole('textbox', { name: 'Automation name' }).fill('Update the checklist on upload')
    await dialog.getByRole('combobox', { name: 'This happens' }).click()
    await page.getByRole('option', { name: 'A document is uploaded' }).click()
    await dialog.getByRole('combobox', { name: 'Action 1', exact: true }).click()
    await page.getByRole('option', { name: 'Update the checklist' }).click()
    await dialog.getByRole('button', { name: 'Add automation' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(
      page.getByRole('table', { name: 'Automations' }).getByText('Update the checklist on upload'),
    ).toBeVisible()
    await page.goto('/team-admin/mortgage/sla-escalations')
    await page.getByRole('button', { name: 'Overdue tasks' }).click()
    await page
      .getByRole('button', { name: /^Escalate / })
      .first()
      .click()
    const escalate = page.getByRole('dialog', { name: 'Escalate this item' })
    await escalate.getByRole('button', { name: 'Escalate' }).click()
    await expect(escalate).toHaveCount(0)
    await page
      .getByRole('navigation', { name: 'SLA views' })
      .getByRole('link', { name: 'Escalations' })
      .click()
    await expect(
      page.getByRole('table', { name: 'Escalations' }).getByText('Overdue task').first(),
    ).toBeVisible()
  })

  test('the Pipelines & Automation pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      'pipelines',
      'pipelines?view=templates',
      'pipelines?view=tasks',
      'pipelines?view=history',
      'workflows',
      'workflows?view=runs',
      'sla-escalations',
      'sla-escalations?view=escalations',
      'sla-escalations?view=rules',
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test('the HR & Attendance pages are built, for both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['attendance', 'Attendance'],
      ['leave-holidays', 'Leave & Holidays'],
      ['attendance-reports', 'Attendance Reports'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of ['attendance', 'leave-holidays', 'attendance-reports']) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('the signed-in person takes a break, comes back and clocks out', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/attendance')
    const clock = page.locator('[data-slot="my-clock"]')
    await expect(clock.getByText(/Clocked in at 15:01 UTC/)).toBeVisible()
    await clock.getByRole('button', { name: 'Start break' }).click()
    await expect(clock.getByText(/On a break since/)).toBeVisible()
    await clock.getByRole('button', { name: 'End break' }).click()
    await clock.getByRole('button', { name: 'Clock out' }).click()
    await expect(clock.getByText(/Day finished/)).toBeVisible()
  })

  test('Attendance switches to the records and the corrections, and a correction is approved', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/attendance')
    const views = page.getByRole('navigation', { name: 'Attendance views' })
    await views.getByRole('link', { name: 'Records' }).click()
    await expect(page.getByRole('table', { name: 'Attendance records' })).toBeVisible()
    await views.getByRole('link', { name: 'Corrections' }).click()
    await page.getByRole('button', { name: 'Actions for correction of Grace Kim' }).click()
    await page.getByRole('menuitem', { name: 'Approve' }).click()
    await expect(
      page.getByRole('table', { name: 'Attendance corrections' }).getByText('Approved'),
    ).toBeVisible()
  })

  test('leave and a holiday are marked, and show on the calendar', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leave-holidays')
    await page.getByRole('button', { name: 'Mark leave' }).click()
    const leave = page.getByRole('dialog', { name: 'Mark leave' })
    await leave.getByRole('combobox', { name: 'Person' }).click()
    await page.getByRole('option', { name: 'Sofia Martinez' }).click()
    await leave.getByLabel('First day').fill('2026-11-10')
    await leave.getByLabel('Last day').fill('2026-11-11')
    await leave.getByRole('button', { name: 'Mark leave' }).click()
    await expect(leave).toHaveCount(0)
    await expect(
      page.getByRole('table', { name: 'Leave applications' }).getByText('Marked by HR'),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Mark holiday' }).click()
    const holiday = page.getByRole('dialog', { name: 'Mark holiday' })
    await holiday.getByRole('textbox', { name: 'Holiday' }).fill('Veterans Day')
    await holiday.getByLabel('Day', { exact: true }).fill('2026-11-11')
    await holiday.getByRole('button', { name: 'Mark holiday' }).click()
    await expect(holiday).toHaveCount(0)
    await page
      .getByRole('navigation', { name: 'Leave views' })
      .getByRole('link', { name: 'Calendar' })
      .click()
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(
      page.getByRole('table', { name: 'Leave and holiday calendar' }).getByText('Veterans Day'),
    ).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Leave and holiday calendar' }).getByText('Sofia Martinez').first(),
    ).toBeVisible()
  })

  test('Attendance Reports shows the summary, the exceptions and the saved reports', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/attendance-reports')
    await expect(page.getByRole('table', { name: 'Attendance summary' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible()
    await page.getByRole('tab', { name: /Exceptions/ }).click()
    await expect(page.getByRole('table', { name: 'Attendance exceptions' })).toBeVisible()
    await page.getByRole('tab', { name: 'Saved reports' }).click()
    await page.getByRole('button', { name: 'Open report report_result_012' }).click()
    await expect(page.getByRole('dialog', { name: 'Attendance summary report' })).toBeVisible()
  })

  test('the HR & Attendance pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      'attendance',
      'attendance?view=records',
      'attendance?view=corrections',
      'leave-holidays',
      'leave-holidays?view=holidays',
      'leave-holidays?view=calendar',
      'attendance-reports',
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test('the Partners & Lenders pages are built, and Lenders is only in the Mortgage CRM', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['referral-partners', 'Referral Partners'],
      ['referral-fees', 'Referral Fees'],
      ['lenders', 'Lenders'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of ['referral-partners', 'referral-fees']) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.goto('/team-admin/realtor/lenders')
    await expect(page.getByRole('heading', { level: 1, name: 'Lenders', exact: true })).toHaveCount(0)
  })

  test('a referral partner is added, given a fee agreement and suspended', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/referral-partners')
    await page.getByRole('button', { name: 'New partner' }).click()
    const dialog = page.getByRole('dialog', { name: 'New referral partner' })
    await dialog.getByRole('textbox', { name: 'First name' }).fill('Ana')
    await dialog.getByRole('textbox', { name: 'Last name' }).fill('Pérez')
    await dialog.getByRole('textbox', { name: 'Email' }).fill('ana.perez@example.com')
    await dialog.getByRole('textbox', { name: 'Phone' }).fill('+1 303 555 0100')
    await dialog.getByRole('switch', { name: /paid a fee when a deal closes/ }).click()
    await dialog.getByRole('textbox', { name: 'Amount ($)' }).fill('200')
    await dialog.getByRole('button', { name: 'Add partner' }).click()
    await expect(dialog).toHaveCount(0)
    const table = page.getByRole('table', { name: 'Referral partners' })
    await expect(table.getByText('Ana Pérez')).toBeVisible()
    await page.getByRole('button', { name: 'Actions for Ana Pérez' }).click()
    await page.getByRole('menuitem', { name: 'Suspend' }).click()
    await page
      .getByRole('alertdialog', { name: 'Suspend this partner?' })
      .getByRole('button', { name: 'Suspend partner' })
      .click()
    await expect(table.getByRole('row', { name: /Ana Pérez/ }).getByText('Suspended')).toBeVisible()
  })

  test('Referral Partners switches to the referrals sent out and the activity, and Referral Fees to deals and agreements', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/referral-partners')
    const views = page.getByRole('navigation', { name: 'Partner views' })
    await views.getByRole('link', { name: 'Referred out' }).click()
    await expect(page.getByRole('table', { name: 'Outbound referrals' })).toBeVisible()
    await views.getByRole('link', { name: 'Activity' }).click()
    await expect(page.getByRole('table', { name: 'Partner activity' })).toBeVisible()
    await page.goto('/team-admin/mortgage/referral-fees')
    await expect(page.getByRole('table', { name: 'Referral fees' })).toBeVisible()
    const feeViews = page.getByRole('navigation', { name: 'Fee views' })
    await feeViews.getByRole('link', { name: 'Deals' }).click()
    await expect(
      page.locator('[data-slot="card-title"]', { hasText: 'Closed deals with no fee yet' }),
    ).toBeVisible()
    await feeViews.getByRole('link', { name: 'Agreements' }).click()
    await expect(page.getByRole('table', { name: 'Fee agreements' })).toBeVisible()
  })

  test('a lender is added and a loan is recorded as sent to it, then answered', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/lenders')
    await page.getByRole('button', { name: 'New lender' }).click()
    const dialog = page.getByRole('dialog', { name: 'New lender' })
    await dialog.getByRole('textbox', { name: 'Lender name' }).fill('Acme Funding')
    await dialog.getByRole('textbox', { name: 'Licensed states' }).fill('CO, TX')
    await dialog.getByRole('button', { name: 'Add lender' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('table', { name: 'Lenders' }).getByText('Acme Funding')).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Lender views' })
      .getByRole('link', { name: 'Submissions' })
      .click()
    await page.getByRole('button', { name: 'Record submission' }).first().click()
    const submit = page.getByRole('dialog', { name: 'Record a submission' })
    await submit.getByRole('combobox', { name: 'Loan file' }).click()
    await page.getByRole('option').first().click()
    await submit.getByRole('combobox', { name: 'Lender' }).click()
    await page.getByRole('option', { name: 'Acme Funding' }).click()
    await submit.getByRole('button', { name: 'Record submission' }).click()
    await expect(submit).toHaveCount(0)
    await expect(
      page.getByRole('table', { name: 'Lender submissions' }).getByText('Acme Funding'),
    ).toBeVisible()
  })

  test('the Partners & Lenders pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      'referral-partners',
      'referral-partners?view=outbound',
      'referral-partners?view=activity',
      'referral-fees',
      'referral-fees?view=deals',
      'referral-fees?view=agreements',
      'lenders',
      'lenders?view=submissions',
      'lenders?view=performance',
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test('the worklists show stuck leads and data problems', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads')
    await page.getByRole('tab', { name: 'Stuck' }).click()
    await expect(page.getByRole('table', { name: 'Stuck leads' })).toBeVisible()
    await page.getByRole('tab', { name: 'Data quality' }).click()
    await expect(page.getByRole('table', { name: 'Data quality problems' })).toBeVisible()
  })

  test('Lead Routing reorders rules and Lead Sources switches a source off', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/lead-routing')
    await page.getByRole('button', { name: 'Move Mortgage round robin - Lending Team East up' }).click()
    await expect(
      page.locator('ol[aria-label="Routing rules in order"] > li').nth(1).locator('h3'),
    ).toHaveText('Mortgage round robin - Lending Team East')
    await page.goto('/team-admin/mortgage/lead-sources')
    await page.getByRole('searchbox', { name: 'Search sources' }).fill('zillow')
    await page.getByRole('switch', { name: 'Zillow takes leads' }).click()
    await expect(page.getByText('Sources taking leads').locator('..').getByText('20')).toBeVisible()
  })

  test('has no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of ['leads', 'loan-files', 'lead-routing', 'lead-sources']) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
    await page.goto('/team-admin/realtor/listings-transactions')
  })

  test('the Reports & Audit pages are built in both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['reports', 'Reports Overview'],
      ['team-performance', 'Team Performance'],
      ['revenue-forecast', 'Revenue & Forecast'],
      ['ai-agent-performance', 'AI Agent Performance'],
      ['audit-logs', 'Audit Logs'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of [
      'reports',
      'team-performance',
      'revenue-forecast',
      'ai-agent-performance',
      'audit-logs',
    ]) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('a report is run from the library, saved, and found in the saved reports', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/reports')
    await page.getByRole('button', { name: /^Run Team performance/ }).click()
    const dialog = page.getByRole('dialog', { name: /^Team performance/ })
    await expect(dialog.getByRole('table')).toBeVisible()
    await dialog.getByRole('button', { name: 'Save this report' }).click()
    await page.keyboard.press('Escape')
    await page.getByRole('tab', { name: /Saved reports/ }).click()
    await expect(page.getByRole('button', { name: 'Open saved report report_snapshot_001' })).toBeVisible()
  })

  test('a goal is set on Revenue & Forecast and appears in the audit log', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/revenue-forecast')
    await page.getByRole('button', { name: 'Set a goal' }).click()
    const dialog = page.getByRole('dialog', { name: 'Set a production goal' })
    await dialog.getByLabel('Year').fill('2031')
    await dialog.getByLabel('Revenue goal ($)').fill('90000')
    await dialog.getByLabel('Units goal').fill('12')
    await dialog.getByRole('button', { name: 'Set goal' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('table', { name: 'Production goals' }).getByText('Year 2031')).toBeVisible()
    await pagesIn(page, 'Reports & Audit')
    await page.getByRole('link', { name: 'Audit Logs', exact: true }).click()
    await page.waitForURL('**/team-admin/mortgage/audit-logs')
    await expect(
      page.getByRole('table', { name: 'Audit entries' }).getByText('Production goal updated').first(),
    ).toBeVisible()
  })

  test('the Reports & Audit pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      'reports',
      'team-performance',
      'revenue-forecast',
      'ai-agent-performance',
      'audit-logs',
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
  })

  test('the Wallet & Billing pages are built in both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['billing', 'Billing Overview'],
      ['plan-seats-modules', 'Plan, Seats & Modules'],
      ['wallet-credits', 'Wallet & Credits'],
      ['invoices', 'Invoices'],
      ['payment-methods', 'Payment Methods'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of ['billing', 'plan-seats-modules', 'wallet-credits', 'invoices', 'payment-methods']) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('credits are bought with the saved card and the invoice appears in Invoices', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/wallet-credits')
    await page.getByRole('button', { name: 'Buy SMS credits' }).click()
    const dialog = page.getByRole('dialog', { name: /^Buy sms credits/i })
    await dialog.getByRole('button', { name: /^Pay [$]/ }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByLabel('SMS credits balance')).toHaveText('4,420')
    await pagesIn(page, 'Wallet & Billing')
    await page.getByRole('link', { name: 'Invoices', exact: true }).click()
    await page.waitForURL('**/team-admin/mortgage/invoices')
    await expect(page.getByRole('table', { name: 'Invoices' }).getByText('INV-2026-1026')).toBeVisible()
  })

  test('a card is added in Payment Methods and an unpaid invoice is paid with it', async ({ page }) => {
    await signIn(page, BOTH_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/payment-methods')
    await page.getByRole('button', { name: 'Add payment method' }).click()
    const add = page.getByRole('dialog', { name: 'Add a payment method' })
    await add.getByLabel('Name on card').fill('Benjamin Shaw')
    await add.getByLabel('Card number').fill('4242424242424242')
    await add.getByLabel('Month').selectOption('12')
    await add.getByLabel('Year').fill('2030')
    await add.getByLabel('Security code').fill('123')
    await add.getByRole('button', { name: 'Add method' }).click()
    await expect(page.locator('[data-slot="card-title"]', { hasText: 'Visa ending 4242' })).toBeVisible()
    await pagesIn(page, 'Wallet & Billing')
    await page.getByRole('link', { name: 'Invoices', exact: true }).click()
    await page.waitForURL('**/team-admin/mortgage/invoices')
    await page.getByRole('button', { name: 'Pay invoice INV-2026-1016' }).click()
    const pay = page.getByRole('dialog', { name: 'Pay invoice INV-2026-1016' })
    await pay.getByRole('button', { name: /^Pay [$]/ }).click()
    await expect(pay).toHaveCount(0)
    await expect(page.getByText('Outstanding').locator('..').getByText('$0.00')).toBeVisible()
  })

  test('the Wallet & Billing pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of ['billing', 'plan-seats-modules', 'wallet-credits', 'invoices', 'payment-methods']) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
  })

  test('the Organization Settings pages are built in both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const [path, heading] of [
      ['organization-profile', 'Organization Profile'],
      ['organization-preferences', 'Organization Preferences'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of ['organization-profile', 'organization-preferences']) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('the organization name changed on the profile shows in the header and the audit log', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/organization-profile')
    const name = page.getByLabel('Organization name')
    await name.fill('BluePeak Lending Group')
    await page.getByRole('button', { name: 'Save profile' }).click()
    await expect(page.getByText('Everything is saved.')).toBeVisible()
    await expect(page.locator('header').getByText('BluePeak Lending Group')).toBeVisible()
    await pagesIn(page, 'Reports & Audit')
    await page.getByRole('link', { name: 'Audit Logs', exact: true }).click()
    await page.waitForURL('**/team-admin/mortgage/audit-logs')
    await expect(
      page.getByRole('table', { name: 'Audit entries' }).getByText('Tenant profile updated').first(),
    ).toBeVisible()
  })

  test('AI review is turned off after a question and the AI Draft Approvals page follows', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/organization-preferences')
    await page.getByRole('switch', { name: 'Review email drafts' }).click()
    await page
      .getByRole('alertdialog', { name: 'Stop reviewing these drafts?' })
      .getByRole('button', { name: 'Stop reviewing' })
      .click()
    await page.getByRole('button', { name: 'Save preferences' }).click()
    await pagesIn(page, 'Communications')
    await page.getByRole('link', { name: 'AI Draft Approvals', exact: true }).click()
    await page.waitForURL('**/team-admin/mortgage/ai-draft-approvals')
    await expect(page.getByText('Email: no review needed')).toBeVisible()
  })

  test('the Organization Settings pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of ['organization-profile', 'organization-preferences']) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
  })

  test('the Help & Support pages are built in both CRMs, and Support Message is in the menu', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    expect(await pagesIn(page, 'Help & Support')).toEqual(['Support Tickets', 'Support Message'])
    for (const [path, heading] of [
      ['support-tickets', 'Support Tickets'],
      ['support-messages', 'Support Message'],
    ]) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of ['support-tickets', 'support-messages']) {
      await page.goto(`/team-admin/realtor/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await expect(page.getByText('This page is not built yet')).toHaveCount(0)
    }
  })

  test('a ticket is opened and then answered from Support Message', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/support-tickets')
    await page.getByRole('button', { name: 'Open a ticket' }).click()
    const dialog = page.getByRole('dialog', { name: 'Open a support ticket' })
    await dialog.getByLabel('Subject').fill('The pipeline page is slow')
    await dialog.getByLabel('What is it about?').selectOption('BUG')
    await dialog.getByLabel('How urgent?').selectOption('HIGH')
    await dialog.getByLabel('What happened?').fill('The Purchase pipeline takes ten seconds to load.')
    await dialog.getByRole('button', { name: 'Open ticket' }).click()
    await expect(page.getByRole('dialog').getByText('The pipeline page is slow').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await pagesIn(page, 'Help & Support')
    await page.getByRole('link', { name: 'Support Message', exact: true }).click()
    await page.waitForURL('**/team-admin/mortgage/support-messages')
    await page.getByRole('button', { name: /^The pipeline page is slow/ }).click()
    const pane = page.getByRole('region', { name: 'Conversation', exact: true })
    await pane.getByRole('textbox', { name: 'Reply' }).fill('It is worst in the morning.')
    await pane.getByRole('button', { name: 'Send reply' }).click()
    await expect(pane.getByText('It is worst in the morning.')).toBeVisible()
  })

  test('the Help & Support pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of ['support-tickets', 'support-messages']) {
      await page.goto(`/team-admin/mortgage/${path}`)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
  })

  test('the seats sit in the header of the Users page, and the user page edits the role', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/users')
    const header = page.locator('[data-slot="page-header"]')
    await expect(header.getByText('Mortgage CRM seats')).toBeVisible()
    await expect(header.getByText('7 of 16 seats used')).toBeVisible()
    await page.goto('/team-admin/mortgage/users/user_014')
    await page.getByRole('tab', { name: /Roles & Permissions/ }).click()
    await page.getByRole('link', { name: 'Edit permissions' }).click()
    await page.waitForURL('**/team-admin/mortgage/roles-permissions?role=role_loan_processor')
    await expect(page.getByRole('heading', { level: 1, name: 'Loan Processor' })).toBeVisible()
  })

  test('every user page lists some lead assignments and pipeline leads', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const id of ['user_011', 'user_014', 'user_016']) {
      await page.goto(`/team-admin/mortgage/users/${id}`)
      await expect(
        page.getByRole('table', { name: 'Recent lead assignments' }).getByRole('row').nth(1),
      ).toBeVisible()
      await page.getByRole('tab', { name: /Pipeline Leads/ }).click()
      await expect(page.getByRole('table', { name: 'Pipeline leads' }).getByRole('row').nth(1)).toBeVisible()
    }
  })

  test('a Mortgage lead in Pre-Qualification is matched to a lender, and the choice is on the timeline', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads/lead_004')
    const card = page.getByRole('region', { name: 'Lender matching' })
    await expect(card).toBeVisible()
    await expect(card.getByRole('table', { name: 'Lender matches' })).toContainText('Meridian Home Funding')
    await card.getByRole('button', { name: 'Choose Meridian Home Funding, HELOC Flex' }).click()
    await expect(card).toContainText('Chosen lender: Meridian Home Funding')
    await page.getByRole('tab', { name: 'Timeline' }).click()
    await expect(page.getByText(/Lender matched: Meridian Home Funding/).first()).toBeVisible()
    // A lead past Pre-Qualification and a Realtor lead have no lender matching.
    await page.goto('/team-admin/mortgage/leads/lead_001')
    await expect(page.getByRole('region', { name: 'Workflow phase' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Lender matching' })).toHaveCount(0)
  })

  test('a lender is assigned from the AI recommended lenders table of a loan', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads/lead_001?tab=lenders')
    const table = page.getByRole('table', { name: 'Recommended lenders' })
    await expect(table.getByRole('columnheader').last()).toHaveText('Action')
    await table
      .getByRole('button', { name: 'Assign Evergreen Wholesale Lending, Conventional 30 Fixed' })
      .click()
    await expect(page.getByText('Assigned lender: Evergreen Wholesale Lending.')).toBeVisible()
    await expect(table.getByText('Assigned', { exact: true })).toHaveCount(1)
  })

  test('a loan file opens on a page of its own with its steps and tabs, and the Realtor CRM has none', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/loan-files')
    await page
      .getByRole('table', { name: 'Loan files' })
      .getByRole('link', { name: /BP-2026-0002/ })
      .click()
    await page.waitForURL('**/team-admin/mortgage/loan-files/loan_002')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Kevin Alvarez' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Loan progress' }).getByRole('listitem')).toHaveCount(8)
    await expect(page.getByRole('region', { name: 'Loan terms' })).toBeVisible()
    const tabs = page.getByRole('tablist', { name: 'Loan file sections' })
    await tabs.getByRole('tab', { name: 'Borrowers' }).click()
    await expect(page.getByRole('list', { name: 'Borrowers' }).getByRole('listitem').first()).toBeVisible()
    await tabs.getByRole('tab', { name: 'Documents' }).click()
    await expect(page.getByRole('region', { name: 'Documents vault' })).toBeVisible()
    // Loan Files stays the active item in the sidebar.
    await expect(
      page
        .locator(
          '[data-slot="sidebar-content"] [aria-current="page"], [data-slot="sidebar-content"] [data-active="true"]',
        )
        .first(),
    ).toBeVisible()
    await page.getByRole('link', { name: 'Back to loan files' }).click()
    await page.waitForURL('**/team-admin/mortgage/loan-files')
    await page.goto('/team-admin/mortgage/loan-files/loan_does_not_exist')
    await expect(page.getByText('Loan file not found')).toBeVisible()
  })

  test('the loan file page has no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/loan-files/loan_001')
    await expect(page.getByRole('heading', { level: 1, name: 'Michael Turner' })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('a routing rule opens on a page of its own, can be edited there, and both CRMs have it', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/lead-routing')
    await page.getByRole('link', { name: 'Open details of Mortgage round robin - Lending Team East' }).click()
    await page.waitForURL('**/team-admin/mortgage/lead-routing/routing_rule_001')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Mortgage round robin - Lending Team East' }),
    ).toBeVisible()
    await expect(page.getByRole('region', { name: 'How this rule works' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Leads routed by this rule' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Routing order' }).getByRole('listitem')).toHaveCount(4)
    await page.getByRole('button', { name: 'Edit rule' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit routing rule' })
    await dialog.getByRole('textbox', { name: 'Rule name' }).fill('Round robin, renamed')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Round robin, renamed' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to Lead Routing' }).click()
    await page.waitForURL('**/team-admin/mortgage/lead-routing')
    await page.goto('/team-admin/mortgage/lead-routing/routing_rule_does_not_exist')
    await expect(page.getByText('Routing rule not found')).toBeVisible()
  })

  test('a Realtor routing rule has a page, and the routing rule page has no sideways scroll on a phone', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/lead-routing')
    await page
      .getByRole('list', { name: 'Routing rules in order' })
      .getByRole('link', { name: /^Details|Open details/ })
      .first()
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('a lead source opens on a page of its own, with how to connect it, and a stopped connection is reconnected', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/lead-sources')
    await page
      .getByRole('table', { name: 'Lead sources' })
      .getByRole('link', { name: 'Facebook Ads' })
      .click()
    await page.waitForURL('**/team-admin/mortgage/lead-sources/source_facebook_ads')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Facebook Ads' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'How leads arrive' })).toBeVisible()
    const tabs = page.getByRole('tablist', { name: 'Lead source sections' })
    await tabs.getByRole('tab', { name: 'Connection' }).click()
    await expect(page.getByText(/OAuth token expired - reconnect required/)).toBeVisible()
    await expect(page.getByRole('list', { name: 'Steps to connect' }).getByRole('listitem')).toHaveCount(4)
    await expect(page.getByRole('region', { name: 'Connection' })).toContainText('vault://…/facebook_ads')
    await page.getByRole('button', { name: 'Reconnect' }).click()
    const dialog = page.getByRole('dialog', { name: 'Reconnect Facebook Ads' })
    await dialog.getByLabel('Account name').fill('Ads account')
    await dialog.getByLabel('API key').fill('fb_key_abcd5678')
    await dialog.getByRole('button', { name: 'Reconnect' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText(/OAuth token expired/)).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Connection' })).toContainText('•••• •••• 5678')
    await tabs.getByRole('tab', { name: 'Sync history' }).click()
    await expect(page.getByRole('table', { name: 'Sync history' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to Lead Sources' }).click()
    await page.waitForURL('**/team-admin/mortgage/lead-sources')
    await page.goto('/team-admin/mortgage/lead-sources/source_does_not_exist')
    await expect(page.getByText('Lead source not found')).toBeVisible()
  })

  test('the lead source page has no sideways scroll on a phone, in both CRMs', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/lead-sources/source_redfin')
    await expect(page.getByRole('heading', { level: 1, name: 'Redfin' })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('the Email page is a mail client with folders, a list by day and a reading pane', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/email')
    const client = page.locator('[data-slot="email-client"]')
    const folders = client.getByRole('navigation', { name: 'Email folders' })
    await expect(folders.getByRole('button')).toHaveCount(4)
    await expect(client.getByRole('heading', { level: 3 }).first()).toBeVisible()
    await client.getByRole('button', { name: 'Star Priya Nair' }).click()
    await folders.getByRole('button', { name: /^Starred/ }).click()
    await expect(client.getByRole('button', { name: 'Remove the star from Priya Nair' })).toBeVisible()
    await folders.getByRole('button', { name: /^Inbox/ }).click()
    await client
      .getByRole('list', { name: /^Emails / })
      .first()
      .getByRole('button')
      .first()
      .click()
    await expect(
      client.locator('[data-slot="email-reader"]').getByRole('heading', { level: 2 }),
    ).toBeVisible()
    await client.getByRole('button', { name: 'Delete', exact: true }).click()
    await folders.getByRole('button', { name: /^Deleted items/ }).click()
    await expect(client.getByRole('list', { name: /^Emails / }).first()).toBeVisible()
  })

  test('the Realtor CRM has the same mail client and dialer', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/email')
    await expect(page.locator('[data-slot="email-client"]')).toBeVisible()
    await page.goto('/team-admin/realtor/calls')
    await expect(page.getByRole('table', { name: 'Contacts to call' })).toBeVisible()
  })

  test('the Email page has no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/email')
    await expect(page.getByRole('heading', { level: 1, name: 'Email' })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('the Calls page is a dialer: a contact list, a dialing session, settings and reports', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/calls')
    const tabs = page.getByRole('tablist', { name: 'Call views' })
    await expect(tabs.getByRole('tab')).toHaveCount(3)
    const table = page.getByRole('table', { name: 'Contacts to call' })
    await expect(table.getByRole('row')).toHaveCount(6)
    await table.getByRole('link', { name: 'Start Dialing Session →' }).first().click()
    await page.waitForURL('**/team-admin/mortgage/calls?session=*')
    const session = page.locator('[data-slot="dial-session"]')
    await expect(session.getByRole('heading', { level: 2, name: 'Dial Session' })).toBeVisible()
    await expect(session.getByRole('group', { name: 'Dial pad' }).getByRole('button')).toHaveCount(12)
    await expect(page.getByText('Your role can read calls but not place them.')).toBeVisible()
    await session.getByRole('link', { name: 'Next contact' }).click()
    await expect(session).toContainText('Contacts: 2 of 5')
    await session.getByRole('link', { name: 'End Dialing Session' }).click()
    await page.waitForURL('**/team-admin/mortgage/calls')
    await tabs.getByRole('tab', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Call settings' })).toBeVisible()
    await expect(page.getByLabel('Call window')).toBeVisible()
    await tabs.getByRole('tab', { name: 'Reports' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Call Logs & Recordings' })).toBeVisible()
  })

  test('the Calls page and a dialing session have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of ['calls', 'calls?session=mtg_ct_01', 'calls?view=settings']) {
      await page.goto('/team-admin/mortgage/' + path)
      await expect(page.getByRole('tablist', { name: 'Call views' })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
  })

  test('an AI draft opens on a page of its own, is judged as it is rewritten, and is approved there', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/ai-draft-approvals')
    await page.getByRole('table', { name: 'AI drafts' }).getByRole('link').first().click()
    await page.waitForURL('**/team-admin/mortgage/ai-draft-approvals/ai_draft_*')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(' for ')
    await expect(page.getByRole('region', { name: 'Safety checks' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'How the AI wrote it' })).toBeVisible()
    await page.goto('/team-admin/mortgage/ai-draft-approvals/ai_draft_002')
    const box = page.getByRole('textbox', { name: 'Draft text' })
    await box.fill('I can lock you at 5.5% today.')
    await expect(page.getByRole('button', { name: 'Approve with my changes' })).toBeDisabled()
    await box.fill('Hi, do you have 15 minutes to talk this week?')
    await page.getByRole('button', { name: 'Approve with my changes' }).click()
    await expect(page.locator('[data-slot="draft-hero"]:visible')).toContainText('Edited and approved')
    await expect(page.getByText('What the AI wrote')).toBeVisible()
    await page.getByRole('link', { name: 'Back to AI Draft Approvals' }).click()
    await page.waitForURL('**/team-admin/mortgage/ai-draft-approvals')
    await page.goto('/team-admin/mortgage/ai-draft-approvals/ai_draft_does_not_exist')
    await expect(page.getByText('AI draft not found')).toBeVisible()
  })

  test('a Realtor AI draft has a page, and the draft page has no sideways scroll on a phone', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/ai-draft-approvals/ai_draft_001')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(' for ')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('a listing, an offer and a deal open on pages of their own, and the Mortgage CRM has none', async ({
    page,
  }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/listings-transactions')
    await page.getByRole('table', { name: 'Listings' }).getByRole('link').first().click()
    await page.waitForURL('**/listings-transactions/listings/listing_*')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const tabs = page.getByRole('tablist', { name: 'Listing sections' })
    await expect(tabs.getByRole('tab')).toHaveCount(4)
    await expect(page.getByRole('region', { name: 'Listing terms' })).toBeVisible()
    await tabs.getByRole('tab', { name: 'Property' }).click()
    await expect(page.getByRole('region', { name: 'The property' })).toBeVisible()
    await tabs.getByRole('tab', { name: 'Offers' }).click()
    await page.getByRole('region', { name: 'Offers on this listing' }).getByRole('link').first().click()
    await page.waitForURL('**/listings-transactions/offers/offer_*')
    await expect(page.getByRole('heading', { level: 1 }).first()).toContainText('Offer on')
    await page.getByRole('tab', { name: 'Negotiation' }).click()
    await expect(page.getByRole('list', { name: 'Negotiation steps' })).toBeVisible()
    await page.goto('/team-admin/realtor/listings-transactions/transactions/transaction_001')
    await expect(page.getByRole('region', { name: 'Deal terms' })).toBeVisible()
    await page.getByRole('tab', { name: 'Commission' }).click()
    await expect(page.getByRole('list', { name: 'How the commission splits' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to transactions' }).first().click()
    await page.waitForURL('**/listings-transactions?tab=transactions')
    await expect(page.getByRole('tab', { name: 'Transactions' })).toHaveAttribute('aria-selected', 'true')
    await page.goto('/team-admin/realtor/listings-transactions/listings/listing_does_not_exist')
    await expect(page.getByText('Listing not found')).toBeVisible()
  })

  test('the listing, offer and deal pages have no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of [
      'listings/listing_001',
      'listings/listing_002?tab=activity',
      'offers/offer_001?tab=negotiation',
      'transactions/transaction_001?tab=milestones',
    ]) {
      await page.goto('/team-admin/realtor/listings-transactions/' + path)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test('a Mortgage Team Admin cannot open a listing page', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/listings-transactions/listings/listing_001')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Listing terms' })).toHaveCount(0)
  })

  test('the Tasks page of each CRM lists the extra sample tasks', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/tasks')
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible()
    await expect(page.getByRole('tab', { name: /^All/ })).toContainText('52')
    await page.getByRole('tab', { name: /^All/ }).click()
    await page.getByRole('searchbox', { name: 'Search tasks' }).fill('Kevin Alvarez')
    await expect(page.getByText('Call Kevin Alvarez about the letter of explanation').first()).toBeVisible()

    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/tasks')
    await expect(page.getByRole('tab', { name: /^All/ })).toContainText('39')
    await page.getByRole('tab', { name: /^All/ }).click()
    await page.getByRole('searchbox', { name: 'Search tasks' }).fill('Juniper Ridge')
    await expect(page.getByText('Confirm showing times for 77 Juniper Ridge Court').first()).toBeVisible()
  })

  test('a task opens in a dialog, not a side sheet, and fits a phone', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/tasks')
    await page.getByRole('tab', { name: /^All/ }).click()
    await page.getByRole('searchbox', { name: 'Search tasks' }).fill('Kevin Alvarez')
    await page.getByText('Call Kevin Alvarez about the letter of explanation').first().click()
    const dialog = page.getByRole('dialog', { name: 'Call Kevin Alvarez about the letter of explanation' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('data-slot', 'dialog-content')
    const box = await dialog.boundingBox()
    const view = page.viewportSize()
    expect(box && view && box.x > 0 && box.x + box.width < view.width).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)

    await page.setViewportSize({ width: 375, height: 700 })
    await page.getByText('Call Kevin Alvarez about the letter of explanation').first().click()
    await expect(dialog).toBeVisible()
    const phone = await dialog.boundingBox()
    expect(phone && phone.x >= 0 && phone.x + phone.width <= 375 && phone.height <= 700).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('a pipeline opens on its own page with its stages, leads and history, and fits a phone', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/pipelines')
    await page
      .getByRole('link', { name: /^Purchase Pipeline/ })
      .first()
      .click()
    await page.waitForURL('**/team-admin/mortgage/pipelines/pipeline_005')
    await expect(page.getByRole('heading', { level: 1, name: 'Purchase Pipeline' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Stages with their leads' }).locator('> li')).toHaveCount(9)
    await page.getByRole('tab', { name: 'Stages' }).click()
    await expect(page.getByRole('list', { name: 'Stage details' }).locator('> li')).toHaveCount(9)
    await page.getByRole('tab', { name: /^Leads \(/ }).click()
    await expect(page.getByRole('table', { name: 'Leads in the pipeline' })).toBeVisible()
    await page.getByRole('tab', { name: /^History \(/ }).click()
    await expect(page.getByRole('list', { name: 'Pipeline history' })).toContainText('Underwriting SLA')
    await page.setViewportSize({ width: 375, height: 700 })
    await page.getByRole('tab', { name: 'Overview' }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await page.goto('/team-admin/mortgage/pipelines/pipeline_009')
    await expect(page.getByText('Pipeline not found')).toBeVisible()
  })

  test('a referral partner opens on its own page in both CRMs and fits a phone', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/referral-partners')
    await page
      .getByRole('link', { name: /^Owen Blake/ })
      .first()
      .click()
    await page.waitForURL('**/team-admin/mortgage/referral-partners/partner_002')
    await expect(page.getByRole('heading', { level: 1, name: 'Owen Blake' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Leads by status' })).toBeVisible()
    await page.getByRole('tab', { name: /^Fees \(/ }).click()
    await expect(page.getByRole('table', { name: 'Fees of the partner' })).toContainText('$770.00')
    await page.getByRole('tab', { name: /^Activity \(/ }).click()
    await expect(page.getByRole('list', { name: 'Partner activity' })).toBeVisible()
    await page.setViewportSize({ width: 375, height: 700 })
    await page.getByRole('tab', { name: 'Overview' }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.goto('/team-admin/mortgage/referral-partners/partner_005')
    await expect(page.getByText('Referral partner not found')).toBeVisible()

    await page.context().clearCookies()
    await page.setViewportSize({ width: 1280, height: 800 })
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/referral-partners/partner_005')
    await expect(page.getByRole('heading', { level: 1, name: 'Lena Fischer' })).toBeVisible()
    await page.getByRole('tab', { name: /^Deals \(/ }).click()
    await expect(page.getByRole('table', { name: 'Deals of the partner' })).toBeVisible()
  })

  test('a lender opens on its own page with its products, guidelines and loans, and fits a phone', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/lenders')
    await page
      .getByRole('link', { name: /^Atlas Capital Mortgage/ })
      .first()
      .click()
    await page.waitForURL('**/team-admin/mortgage/lenders/lender_003')
    await expect(page.getByRole('heading', { level: 1, name: 'Atlas Capital Mortgage' })).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Relationship score 91' })).toBeVisible()
    await page.getByRole('tab', { name: /^Products \(/ }).click()
    await expect(page.getByRole('list', { name: 'Lender products' })).toBeVisible()
    await page.getByRole('tab', { name: /^Guidelines \(/ }).click()
    await expect(page.getByRole('table', { name: 'Guidelines' })).toContainText('Gift funds policy')
    await page.getByRole('tab', { name: /^Contacts \(/ }).click()
    await expect(page.getByRole('list', { name: 'Account executive cards' })).toContainText('Tom Becker')
    await page.getByRole('tab', { name: /^Loans \(/ }).click()
    await expect(page.getByRole('table', { name: 'Submissions to the lender' })).toContainText('BP-2026-0005')
    await page.setViewportSize({ width: 375, height: 700 })
    await page.getByRole('tab', { name: 'Overview' }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.goto('/team-admin/mortgage/lenders/lender_007')
    await expect(page.getByText('Lender not found')).toBeVisible()

    // The Realtor CRM has no lenders.
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/lenders/lender_003')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
  })

  test('the Mortgage Leads table shows each lead’s loan file, and the lead page lists it in Related records', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads')
    const table = page.getByRole('table', { name: 'Leads' })
    await expect(table.getByRole('columnheader', { name: /Records/ })).toBeVisible()
    const turner = table.getByRole('row', { name: /Michael Turner/ })
    await expect(turner.getByRole('link', { name: /Loan file 1/ })).toBeVisible()
    await expect(table.getByRole('row', { name: /Jasmine Wright/ }).getByText('None')).toBeVisible()
    await turner.getByRole('link', { name: /Loan file 1/ }).click()
    await page.waitForURL('**/team-admin/mortgage/leads/lead_001?tab=records')
    await expect(page.getByRole('tab', { name: 'Related records' })).toHaveAttribute('aria-selected', 'true')
    const loan = page.getByRole('region', { name: 'Loan file' })
    await expect(loan.getByRole('link', { name: 'BP-2026-0001', exact: true })).toBeVisible()
    // this lead has its one loan file already, so no second one is offered
    await expect(page.getByRole('button', { name: 'Create loan file' })).toHaveCount(0)
    await loan.getByRole('link', { name: 'Open BP-2026-0001' }).click()
    await page.waitForURL('**/team-admin/mortgage/loan-files/loan_001')

    // a lead with no loan file says so
    await page.goto('/team-admin/mortgage/leads/lead_008?tab=records')
    await expect(page.getByText('No loan file has been created for this lead yet.')).toBeVisible()
  })

  test('the Loan Files table names the lead of each file and links to it', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/loan-files')
    const table = page.getByRole('table', { name: 'Loan files' })
    await expect(table.getByRole('columnheader', { name: 'Lead' })).toBeVisible()
    const row = table.getByRole('row', { name: /BP-2026-0001/ })
    await row.getByRole('link', { name: 'Michael Turner' }).click()
    await page.waitForURL('**/team-admin/mortgage/leads/lead_001')
  })

  test('the Realtor Leads table shows listings, offers and deals, and Listings & Transactions names the lead of each', async ({
    page,
  }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/leads')
    await page.getByRole('searchbox', { name: 'Search leads' }).fill('Grace Liu')
    const seller = page.getByRole('table', { name: 'Leads' }).getByRole('row', { name: /Grace Liu/ })
    await expect(seller).toContainText('Listing 1')
    await expect(seller).toContainText('Offers 2')
    await seller.getByRole('link', { name: /Listing 1/ }).click()
    await page.waitForURL('**/team-admin/realtor/leads/lead_027?tab=records')
    await expect(page.getByRole('region', { name: 'Listing' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Offers' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Deal' })).toBeVisible()
    // this seller has its one listing, and an offer is made from a buyer lead
    await expect(page.getByRole('button', { name: 'Create listing' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Create offer' })).toHaveCount(0)

    // a buyer with no records, and a renter
    await page.goto('/team-admin/realtor/leads/lead_029?tab=records')
    await expect(page.getByText('No offer has been made yet.')).toBeVisible()
    await page.goto('/team-admin/realtor/leads/lead_044?tab=records')
    await expect(page.getByText(/This is a renter lead/)).toBeVisible()

    // the lists name the lead; a listing with no seller of ours says No Lead
    await page.goto('/team-admin/realtor/listings-transactions')
    const listings = page.getByRole('table', { name: 'Listings' })
    await expect(listings.getByRole('columnheader', { name: 'Lead' })).toBeVisible()
    const ours = listings.getByRole('row', { name: /77 Juniper Ridge Court/ })
    await expect(ours.getByRole('link', { name: 'Grace Liu' })).toBeVisible()
    await expect(
      listings.getByRole('row', { name: /615 Copper Canyon Road/ }).getByText('No Lead'),
    ).toBeVisible()
    await page.goto('/team-admin/realtor/listings-transactions?tab=offers')
    await expect(
      page.getByRole('table', { name: 'Offers' }).getByRole('columnheader', { name: 'Lead' }),
    ).toBeVisible()
    await page.goto('/team-admin/realtor/listings-transactions?tab=transactions')
    await expect(
      page
        .getByRole('table', { name: 'Transactions' })
        .getByRole('row', { name: /615 Copper Canyon Road/ })
        .getByRole('link', { name: 'James Harper', exact: true }),
    ).toBeVisible()
  })

  test('the Related records tab fits a phone in both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.setViewportSize({ width: 375, height: 700 })
    await page.goto('/team-admin/mortgage/leads/lead_001?tab=records')
    await expect(page.getByRole('region', { name: 'Loan file' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.goto('/team-admin/mortgage/leads')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await page.context().clearCookies()
    await page.setViewportSize({ width: 1280, height: 800 })
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.setViewportSize({ width: 375, height: 700 })
    await page.goto('/team-admin/realtor/leads/lead_027?tab=records')
    await expect(page.getByRole('region', { name: 'Listing' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('a Mortgage Team Admin creates a loan file from a lead, and it shows in Loan Files, the Leads table and the timeline', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads/lead_008?tab=records')
    const loan = page.getByRole('region', { name: 'Loan file' })
    await expect(loan.getByText('No loan file has been created for this lead yet.')).toBeVisible()
    await loan.getByRole('button', { name: 'Create loan file' }).click()
    const dialog = page.getByRole('dialog', { name: 'Create loan file' })
    await expect(dialog).toContainText('For Jasmine Wright')

    // the form is checked first
    await dialog.getByRole('button', { name: 'Create loan file' }).click()
    await expect(dialog.getByText('Enter the loan amount in whole dollars')).toBeVisible()
    await dialog.getByRole('combobox', { name: 'Purpose' }).click()
    await page.getByRole('option', { name: 'HELOC' }).click()
    await dialog.getByRole('combobox', { name: 'Loan type' }).click()
    await page.getByRole('option', { name: 'HELOC' }).click()
    await dialog.getByRole('textbox', { name: 'Loan amount' }).fill('75000')
    await dialog.getByRole('button', { name: 'Create loan file' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Loan file created')).toBeVisible()

    // on the lead: listed, and no second one can be made
    await expect(loan.getByRole('link', { name: 'BP-2026-0015', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create loan file' })).toHaveCount(0)
    // a lead with a record is kept
    await expect(page.getByRole('button', { name: 'Delete lead' })).toBeDisabled()
    await page.getByRole('tab', { name: 'Timeline' }).click()
    await expect(page.getByText('Loan file BP-2026-0015 was created from this lead')).toBeVisible()

    // in Loan Files, with the lead named
    await page.getByRole('tab', { name: 'Related records' }).click()
    await loan.getByRole('link', { name: 'All loan files' }).click()
    await page.waitForURL('**/team-admin/mortgage/loan-files')
    await page.getByRole('searchbox').first().fill('BP-2026-0015')
    const row = page.getByRole('table', { name: 'Loan files' }).getByRole('row', { name: /BP-2026-0015/ })
    await expect(row.getByRole('link', { name: 'Jasmine Wright' })).toBeVisible()

    // its own page opens, and the Leads table counts it
    await row.getByRole('link', { name: 'Jasmine Wright' }).click()
    await page.waitForURL('**/team-admin/mortgage/leads/lead_008')
    await page.getByRole('navigation', { name: 'breadcrumb' }).getByRole('link', { name: 'Leads' }).click()
    await page.waitForURL('**/team-admin/mortgage/leads')
    await expect(
      page
        .getByRole('table', { name: 'Leads' })
        .getByRole('row', { name: /Jasmine Wright/ })
        .getByRole('link', { name: /Loan file 1/ }),
    ).toBeVisible()
  })

  test('a Realtor Team Admin creates a listing, an offer, accepts it and creates the deal', async ({
    page,
  }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')

    // a listing from a seller lead
    await page.goto('/team-admin/realtor/leads/lead_030?tab=records')
    const listing = page.getByRole('region', { name: 'Listing' })
    await listing.getByRole('button', { name: 'Create listing' }).click()
    const listingDialog = page.getByRole('dialog', { name: 'Create listing' })
    await listingDialog.getByRole('textbox', { name: 'Street' }).fill('12 Aspen Way')
    await listingDialog.getByRole('textbox', { name: 'City' }).fill('Denver')
    await listingDialog.getByRole('textbox', { name: 'State' }).fill('CO')
    await listingDialog.getByRole('textbox', { name: 'ZIP code' }).fill('80202')
    await listingDialog.getByRole('textbox', { name: 'List price' }).fill('515000')
    await listingDialog.getByRole('button', { name: 'Create listing' }).click()
    await expect(listingDialog).toBeHidden()
    await expect(listing.getByRole('link', { name: /12 Aspen Way/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create listing' })).toHaveCount(0)
    await listing.getByRole('link', { name: 'All listings' }).click()
    await page.waitForURL('**/team-admin/realtor/listings-transactions')
    const listed = page.getByRole('table', { name: 'Listings' }).getByRole('row', { name: /12 Aspen Way/ })
    await expect(listed.getByRole('link', { name: 'Raymond Cho', exact: true })).toBeVisible()

    // an offer from a buyer lead, reached without reloading so the new records are kept
    await page.getByRole('link', { name: 'Leads', exact: true }).first().click()
    await page.waitForURL('**/team-admin/realtor/leads')
    await page.getByRole('searchbox', { name: 'Search leads' }).fill('Sophie Larsen')
    await page
      .getByRole('table', { name: 'Leads' })
      .getByRole('row', { name: /Sophie Larsen/ })
      .getByRole('link', { name: 'Sophie Larsen' })
      .click()
    await page.waitForURL('**/team-admin/realtor/leads/lead_029')
    await page.getByRole('tab', { name: 'Related records' }).click()
    const offers = page.getByRole('region', { name: 'Offers' })
    const deal = page.getByRole('region', { name: 'Deal' })
    await expect(deal.getByRole('button', { name: 'Create deal' })).toBeDisabled()
    await offers.getByRole('button', { name: 'Create offer' }).click()
    const offerDialog = page.getByRole('dialog', { name: 'Create offer' })
    await offerDialog.getByRole('combobox', { name: 'Listing' }).click()
    await page.getByRole('option', { name: /12 Aspen Way/ }).click()
    await offerDialog.getByRole('textbox', { name: 'Offer amount' }).fill('505000')
    await offerDialog.getByRole('combobox', { name: 'Start as' }).click()
    await page.getByRole('option', { name: 'Submitted' }).click()
    await offerDialog.getByRole('button', { name: 'Create offer' }).click()
    await expect(offerDialog).toBeHidden()
    await expect(offers.getByRole('link', { name: /12 Aspen Way/ }).first()).toBeVisible()

    // accept it, then make the deal
    await offers.getByRole('button', { name: /^Mark the offer on .* accepted$/ }).click()
    await page
      .getByRole('alertdialog', { name: 'Mark this offer accepted?' })
      .getByRole('button', { name: 'Mark accepted' })
      .click()
    await expect(offers.getByText('Accepted')).toBeVisible()
    await deal.getByRole('button', { name: 'Create deal' }).click()
    const dealDialog = page.getByRole('dialog', { name: 'Create deal' })
    await dealDialog.getByLabel('Closing date').fill('2026-12-18')
    await dealDialog.getByRole('textbox', { name: /Commission rate/ }).fill('2.5')
    await dealDialog.getByRole('button', { name: 'Create deal' }).click()
    await expect(dealDialog).toBeHidden()
    await expect(deal.getByRole('link', { name: /12 Aspen Way/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create deal' })).toHaveCount(0)
    await page.getByRole('tab', { name: 'Timeline' }).click()
    await expect(page.getByText('An offer was marked accepted')).toBeVisible()
    await expect(page.getByText(/Deal created from this lead/)).toBeVisible()

    // the deal is listed with its lead
    await page.getByRole('tab', { name: 'Related records' }).click()
    await deal.getByRole('link', { name: 'All deals' }).click()
    await page.waitForURL('**/team-admin/realtor/listings-transactions?tab=transactions')
    await expect(
      page
        .getByRole('table', { name: 'Transactions' })
        .getByRole('row', { name: /12 Aspen Way/ })
        .getByRole('link', { name: 'Sophie Larsen', exact: true }),
    ).toBeVisible()
  })

  test('a Team Admin deletes a lead that has no records and is taken back to the list', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leads/lead_008')
    await page.getByRole('button', { name: 'Delete lead' }).click()
    const confirm = page.getByRole('alertdialog', { name: 'Delete Jasmine Wright?' })
    await expect(confirm).toContainText('This cannot be undone')
    await confirm.getByRole('button', { name: 'Delete lead' }).click()
    await page.waitForURL('**/team-admin/mortgage/leads')
    await expect(page.getByText('Lead deleted')).toBeVisible()
    await expect(page.getByRole('table', { name: 'Leads' }).getByText('Jasmine Wright')).toHaveCount(0)

    // a lead with a loan file cannot be deleted
    await page.goto('/team-admin/mortgage/leads/lead_001')
    await expect(page.getByRole('button', { name: 'Delete lead' })).toBeDisabled()
  })

  test('a Mortgage Team Admin edits a loan file, and the file, the list and the lead show the change', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/loan-files/loan_004')
    const hero = page.locator('[data-slot="loan-hero"]')
    await expect(hero).toContainText('Pre-qualification')
    await hero.getByRole('button', { name: 'Edit loan file' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit loan file' })
    await expect(dialog).toContainText('BP-2026-0004, for Robert Chen')
    await expect(dialog.getByRole('textbox', { name: 'Loan amount' })).toHaveValue('80000')

    // the form is checked
    await dialog.getByRole('textbox', { name: 'Loan amount' }).fill('')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(dialog.getByText('Enter the loan amount in dollars')).toBeVisible()

    await dialog.getByRole('textbox', { name: 'Loan amount' }).fill('100000')
    await dialog.getByRole('textbox', { name: 'Interest rate %' }).fill('7')
    await dialog.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Processing', exact: true }).click()
    await dialog.getByLabel('Expected closing').fill('2026-12-18')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Loan file updated')).toBeVisible()

    // the file
    await expect(hero).toContainText('Processing')
    await expect(hero).toContainText('Step 4 of 7')
    const figures = hero.getByLabel('Loan figures')
    await expect(figures).toContainText('$100,000')
    await expect(figures).toContainText('7%')
    await expect(figures).toContainText('16.39%')

    // the list, reached without reloading so the change is kept
    await hero.getByRole('link', { name: 'Back to loan files' }).click()
    await page.waitForURL('**/team-admin/mortgage/loan-files')
    await page.getByRole('searchbox').first().fill('BP-2026-0004')
    const row = page.getByRole('table', { name: 'Loan files' }).getByRole('row', { name: /BP-2026-0004/ })
    await expect(row).toContainText('$100,000')
    await expect(row).toContainText('Processing')

    // the lead's timeline
    await row.getByRole('link', { name: 'Robert Chen' }).click()
    await page.waitForURL('**/team-admin/mortgage/leads/lead_004')
    await page.getByRole('tab', { name: 'Timeline' }).click()
    await expect(page.getByText('Loan file BP-2026-0004 was updated: status is now Processing')).toBeVisible()
  })

  test('the Edit loan file form fits a phone', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.setViewportSize({ width: 375, height: 700 })
    await page.goto('/team-admin/mortgage/loan-files/loan_004')
    await page.getByRole('button', { name: 'Edit loan file' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit loan file' })
    await expect(dialog).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const box = await dialog.boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true)
  })

  test('a campaign opens on its own page, not a side sheet, in both CRMs', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/campaigns')
    await page.getByRole('link', { name: 'Rate watch - past leads' }).click()
    await page.waitForURL('**/team-admin/mortgage/campaigns/mtg_cmp_01')
    await expect(page.getByRole('heading', { level: 1, name: 'Rate watch - past leads' })).toBeVisible()
    await expect(page.locator('[data-slot="sheet-content"]')).toHaveCount(0)
    const hero = page.locator('[data-slot="campaign-hero"]')
    await expect(hero).toContainText('Active')
    await expect(hero.getByRole('group', { name: 'How the campaign has done' })).toContainText('420')

    // the tabs
    await page.getByRole('tab', { name: 'Results' }).click()
    await expect(page.getByRole('list', { name: 'Delivery funnel' }).getByRole('listitem')).toHaveCount(6)
    await page.getByRole('tab', { name: /Message steps/ }).click()
    await expect(page.getByRole('list', { name: 'Campaign steps' }).getByRole('listitem')).toHaveCount(2)

    // it can be paused and resumed, and the list shows it
    await hero.getByRole('button', { name: 'Pause' }).click()
    await expect(hero).toContainText('Paused')
    await hero.getByRole('link', { name: 'Back to campaigns' }).click()
    await page.waitForURL('**/team-admin/mortgage/campaigns')
    await expect(
      page
        .getByRole('table', { name: /Campaigns of the Mortgage CRM/ })
        .getByRole('row', { name: /Rate watch - past leads/ }),
    ).toContainText('Paused')

    // View details in the row menu goes to the page too
    await page.getByRole('button', { name: 'Actions for First-time buyer education drip' }).click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    await page.waitForURL('**/team-admin/mortgage/campaigns/mtg_cmp_02')
    await expect(page.locator('[data-slot="sheet-content"]')).toHaveCount(0)
    await expect(
      page.getByRole('heading', { level: 1, name: 'First-time buyer education drip' }),
    ).toBeVisible()

    // the Realtor CRM has its own
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/campaigns')
    await page.getByRole('link', { name: 'Monthly market update' }).click()
    await page.waitForURL('**/team-admin/realtor/campaigns/rlt_cmp_01')
    await expect(page.getByRole('heading', { level: 1, name: 'Monthly market update' })).toBeVisible()

    // another CRM's campaign, or one that does not exist, is not found
    await page.goto('/team-admin/realtor/campaigns/mtg_cmp_01')
    await expect(page.getByText('Campaign not found')).toBeVisible()
  })

  test('the Consent & DNC page counts SMS, email and voicemail consent, and each opens its list', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/consent-dnc')
    const cards = page.getByRole('region', { name: 'Consent by channel' })
    await expect(cards.getByRole('heading', { level: 2 })).toHaveText([
      'SMS consent',
      'Email consent',
      'Voicemail consent',
    ])
    await expect(cards).toContainText('4of 5 contacts · 80%')
    await expect(cards).toContainText('5of 5 contacts · 100%')
    await expect(cards).toContainText('3of 5 contacts · 60%')

    // the list of a card: granted first, then the other states
    await cards.getByRole('link', { name: 'View SMS consent list' }).click()
    await page.waitForURL('**/team-admin/mortgage/consent-dnc/sms')
    await expect(page.getByRole('heading', { level: 1, name: 'SMS consent' })).toBeVisible()
    const table = page.getByRole('table', { name: 'SMS consent by contact' })
    await expect(table.getByRole('row')).toHaveCount(5)
    await expect(table).not.toContainText('Daniel Brooks')
    await page.getByRole('tab', { name: /^Withdrawn/ }).click()
    await expect(table).toContainText('Daniel Brooks')

    // view details of a contact
    await page.getByRole('tab', { name: /^Granted/ }).click()
    await page.getByRole('button', { name: 'Actions for Michael Turner' }).click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const dialog = page.getByRole('dialog', { name: 'Michael Turner' })
    await expect(dialog.getByRole('list', { name: 'Consent history of this contact' })).toContainText(
      'SMS granted',
    )
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toBeHidden()

    // voicemail, then back to the page
    await page.getByRole('link', { name: 'Back to Consent & DNC' }).first().click()
    await page.waitForURL('**/team-admin/mortgage/consent-dnc')
    await page.getByRole('link', { name: 'View Voicemail consent list' }).click()
    await page.waitForURL('**/team-admin/mortgage/consent-dnc/voicemail')
    await expect(page.getByRole('heading', { level: 1, name: 'Voicemail consent' })).toBeVisible()
    await page.getByRole('tab', { name: /^No record/ }).click()
    await expect(page.getByRole('table', { name: 'Voicemail consent by contact' })).toContainText(
      'Daniel Brooks',
    )

    // a channel that is not one of the three is not found
    await page.goto('/team-admin/mortgage/consent-dnc/fax')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
  })

  test('a request has View details in its action column, in both CRMs', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/consent-dnc')
    await expect(page.getByRole('region', { name: 'Consent by channel' })).toContainText(
      '6of 7 contacts · 86%',
    )
    await page.getByRole('tab', { name: 'Requests' }).click()
    const requests = page.getByRole('table', { name: 'Permission requests' })
    const first = requests.getByRole('row').nth(1)
    await first.getByRole('button', { name: /^Actions for/ }).click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const dialog = page.getByRole('dialog', { name: /Permission request to/ })
    await expect(dialog).toContainText('Where each channel stands now')
    await expect(dialog).toContainText('nothing is sent to the contact')
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toBeHidden()

    await page.context().clearCookies()
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/consent-dnc')
    await page.getByRole('tab', { name: 'Requests' }).click()
    await page
      .getByRole('table', { name: 'Permission requests' })
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    await expect(page.getByRole('dialog', { name: /Permission request to Priya Nair/ })).toBeVisible()
  })

  test('the new campaign and consent pages fit a phone in both CRMs', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    const noSideScroll = async (path: string) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(
        true,
      )
    }
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      '/team-admin/mortgage/campaigns/mtg_cmp_01',
      '/team-admin/mortgage/campaigns/mtg_cmp_01?tab=results',
      '/team-admin/mortgage/campaigns/mtg_cmp_02?tab=steps',
      '/team-admin/mortgage/consent-dnc',
      '/team-admin/mortgage/consent-dnc/sms',
      '/team-admin/mortgage/consent-dnc/voicemail',
    ])
      await noSideScroll(path)
    await page.context().clearCookies()
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    for (const path of [
      '/team-admin/realtor/campaigns/rlt_cmp_04?tab=steps',
      '/team-admin/realtor/consent-dnc/email',
    ])
      await noSideScroll(path)
  })

  test('the consent vault has View details with proof, and the disclosure versions can be added and edited', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/consent-dnc?view=vault')

    // an email consent collected by a web form, with its proof
    const vault = page.getByRole('table', { name: 'Consent vault' })
    await expect(vault.getByRole('columnheader', { name: 'Action' })).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search the consent vault' }).fill('Kevin Alvarez')
    await vault
      .getByRole('row', { name: /Kevin Alvarez.*Email.*Web form/i })
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const proof = page.getByRole('dialog', { name: /^Email consent/ })
    await expect(proof).toContainText('Proof of consent')
    await expect(proof).toContainText('Web form')
    await expect(proof).toContainText('203.0.113.17')
    await expect(proof).toContainText('106353adc81c')
    await proof.getByRole('button', { name: 'Done' }).click()
    await expect(proof).toBeHidden()

    // the disclosure versions: the platform's cannot be edited, an add works and can then be edited
    await page.getByRole('tab', { name: 'Disclosure versions' }).click()
    await expect(page.getByRole('button', { name: 'Edit v2026.1' })).toBeDisabled()
    await page.getByRole('button', { name: 'View details of v2026.1' }).click()
    const version = page.getByRole('dialog', { name: /^Disclosure v2026.1/ })
    await expect(version).toContainText('cannot be changed here')
    await version.getByRole('button', { name: 'Done' }).click()

    await page.getByRole('button', { name: 'Add version' }).click()
    const add = page.getByRole('dialog', { name: 'Add disclosure version' })
    await add.getByRole('button', { name: 'Add version' }).click()
    await expect(add.getByText('Choose at least one channel')).toBeVisible()
    await add.getByRole('textbox', { name: 'Version name' }).fill('v2026.1')
    await add
      .getByRole('textbox', { name: 'What the contact agrees to' })
      .fill('I agree to receive texts about my loan from this lender.')
    await add.getByRole('checkbox', { name: 'Text message' }).click()
    await add.getByRole('button', { name: 'Add version' }).click()
    await expect(add.getByText('A version with this name already exists. Use another name.')).toBeVisible()
    await add.getByRole('textbox', { name: 'Version name' }).fill('v2026.2')
    await add.getByRole('button', { name: 'Add version' }).click()
    await expect(add).toBeHidden()
    const list = page.getByRole('list', { name: 'Disclosure versions' })
    await expect(list.getByRole('listitem')).toHaveCount(3)
    await expect(list.getByRole('heading', { level: 3 }).first()).toHaveText('v2026.2')

    await page.getByRole('button', { name: 'Edit v2026.2' }).click()
    const edit = page.getByRole('dialog', { name: 'Edit disclosure version' })
    await edit
      .getByRole('textbox', { name: 'What the contact agrees to' })
      .fill('I agree to receive texts and emails about my loan.')
    await edit.getByRole('checkbox', { name: 'Email' }).click()
    await edit.getByRole('button', { name: 'Save changes' }).click()
    await expect(edit).toBeHidden()
    await expect(list.getByRole('listitem').first()).toContainText('Text message, Email')

    // a release request and a bulk scrub, in full
    await page.getByRole('tab', { name: 'Release requests' }).click()
    const releases = page.getByRole('table', { name: 'Do-not-call release requests' })
    await expect(releases.getByRole('columnheader', { name: 'Action' })).toBeVisible()
    await releases
      .getByRole('row', { name: /Client emailed asking for calls again/ })
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const release = page.getByRole('dialog', { name: /^Release request for/ })
    await expect(release).toContainText('Requires fresh written consent via consent page')
    await release.getByRole('button', { name: 'Done' }).click()

    await page.getByRole('tab', { name: 'Bulk scrubs' }).click()
    const scrubs = page.getByRole('table', { name: 'Bulk scrub jobs' })
    await expect(scrubs.getByRole('columnheader', { name: 'Action' })).toBeVisible()
    await scrubs
      .getByRole('row')
      .nth(1)
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const scrub = page.getByRole('dialog', { name: /^Bulk scrub/ })
    await expect(scrub).toContainText('120')
    await expect(scrub).toContainText('12 minutes')
  })

  test('the Realtor consent vault opens a waiting release request and the entries a scrub added', async ({
    page,
  }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/consent-dnc?view=vault')
    await page.getByRole('tab', { name: 'Release requests' }).click()
    await page
      .getByRole('table', { name: 'Do-not-call release requests' })
      .getByRole('row', { name: /Pending/ })
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const release = page.getByRole('dialog', { name: /^Release request for/ })
    await expect(release).toContainText('Waiting for a decision')
    await expect(release).toContainText('dnc_scrub_002')
    await expect(release).toContainText('kept by its owner')
    await release.getByRole('button', { name: 'Done' }).click()

    await page.getByRole('tab', { name: 'Bulk scrubs' }).click()
    await page
      .getByRole('table', { name: 'Bulk scrub jobs' })
      .getByRole('row')
      .nth(1)
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const scrub = page.getByRole('dialog', { name: /^Bulk scrub/ })
    await expect(scrub.getByRole('list', { name: 'Entries added by this scrub' })).toContainText(
      'Federal list',
    )
  })

  test('an organization’s own disclosure version that consent has used keeps its text and can be retired', async ({
    page,
  }) => {
    await signIn(page, 'victor.hale@riverbend.example.com')
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/consent-dnc?view=vault')
    await page.getByRole('tab', { name: 'Disclosure versions' }).click()
    await page.getByRole('button', { name: 'Edit RB-2026.1' }).click()
    const edit = page.getByRole('dialog', { name: 'Edit disclosure version' })
    await expect(edit).toContainText('25 consent records agreed to this version')
    await expect(edit.getByRole('textbox', { name: 'Version name' })).toBeDisabled()
    await expect(edit.getByRole('textbox', { name: 'What the contact agrees to' })).toBeDisabled()
    await edit.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Retired' }).click()
    await edit.getByRole('button', { name: 'Save changes' }).click()
    await expect(edit).toBeHidden()
    await expect(
      page
        .getByRole('list', { name: 'Disclosure versions' })
        .getByRole('listitem')
        .filter({ hasText: 'RB-2026.1' }),
    ).toContainText('Retired')
  })

  test('a failed bulk scrub shows why', async ({ page }) => {
    await signIn(page, 'isabel.moreno@cedargrove.example.com')
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/consent-dnc?view=vault')
    await page.getByRole('tab', { name: 'Bulk scrubs' }).click()
    await page
      .getByRole('table', { name: 'Bulk scrub jobs' })
      .getByRole('row', { name: /Failed/ })
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    await expect(page.getByRole('dialog', { name: /^Bulk scrub/ })).toContainText(
      'Federal registry download timed out (mock)',
    )
  })

  test('the consent vault and its dialogs fit a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/consent-dnc?view=vault')
    const noSideScroll = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await noSideScroll()
    await page.getByRole('tab', { name: 'Disclosure versions' }).click()
    await noSideScroll()
    await page.getByRole('button', { name: 'Add version' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add disclosure version' })
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true)
    await noSideScroll()
  })

  test('the Tasks tabs start with My tasks, All, Team tasks, and Grouped has the statuses on the left and the tasks on the right', async ({
    page,
  }) => {
    for (const [email, crm] of [
      [MORTGAGE_ADMIN, 'mortgage'],
      [REALTOR_ADMIN, 'realtor'],
    ] as const) {
      await page.context().clearCookies()
      await signIn(page, email)
      await page.waitForURL(`**/team-admin/${crm}/dashboard`)
      await page.goto(`/team-admin/${crm}/tasks`)

      const tabs = page.getByRole('tablist', { name: 'Task views' }).getByRole('tab')
      await expect(tabs.nth(0)).toContainText('My tasks')
      await expect(tabs.nth(1)).toContainText('All')
      await expect(tabs.nth(2)).toContainText('Team tasks')
      await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true')

      await tabs.nth(1).click()
      await page.getByRole('button', { name: 'Grouped' }).click()
      const groups = page.getByRole('navigation', { name: 'Task groups' })
      const names = groups.getByRole('button')
      await expect(names).toHaveCount(8)
      await expect(names.nth(0)).toContainText('Pending')
      await expect(names.nth(1)).toContainText('In progress')
      await expect(names.nth(2)).toContainText('Completed')
      await expect(groups).toContainText('Other statuses')

      // choosing a status shows its tasks on the right
      await groups.getByRole('button', { name: /^In progress/ }).click()
      const right = page.getByRole('region', { name: 'In progress tasks' })
      await expect(right.getByRole('listitem').first()).toBeVisible()
      await expect(groups.getByRole('button', { name: /^In progress/ })).toHaveAttribute(
        'aria-current',
        'true',
      )
      await groups.getByRole('button', { name: /^Completed/ }).click()
      await expect(
        page.getByRole('region', { name: 'Completed tasks' }).getByRole('listitem').first(),
      ).toBeVisible()

      // a task opens from the right
      await page
        .getByRole('region', { name: 'Completed tasks' })
        .getByRole('listitem')
        .first()
        .getByRole('button')
        .first()
        .click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
  })

  test('the grouped Tasks view fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/tasks')
    await page.getByRole('tablist', { name: 'Task views' }).getByRole('tab').nth(1).click()
    await page.getByRole('button', { name: 'Grouped' }).click()
    await expect(page.getByRole('navigation', { name: 'Task groups' })).toBeVisible()
    await expect(page.getByRole('region', { name: /tasks$/ })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('every fee, deal and agreement on Referral Fees has View details, in both CRMs', async ({ page }) => {
    for (const [email, crm, deal] of [
      [MORTGAGE_ADMIN, 'mortgage', 'Loan file'],
      [REALTOR_ADMIN, 'realtor', 'Transaction'],
    ] as const) {
      await page.context().clearCookies()
      await signIn(page, email)
      await page.waitForURL(`**/team-admin/${crm}/dashboard`)
      await page.goto(`/team-admin/${crm}/referral-fees`)

      // a fee, even a paid one
      const fees = page.getByRole('table', { name: 'Referral fees' })
      await expect(fees.getByRole('columnheader', { name: 'Action' })).toBeVisible()
      await fees
        .getByRole('row')
        .nth(1)
        .getByRole('button', { name: /^Actions for/ })
        .click()
      await page.getByRole('menuitem', { name: 'View details' }).click()
      const dialog = page.getByRole('dialog', { name: /^Fee of/ })
      await expect(dialog).toContainText('Worked out as')
      await expect(dialog).toContainText(deal)
      await expect(dialog.getByRole('link').first()).toBeVisible()
      await dialog.getByRole('button', { name: 'Done' }).click()
      await expect(dialog).toBeHidden()

      // an agreement goes to the partner's page
      await page.goto(`/team-admin/${crm}/referral-fees?view=agreements`)
      await page
        .getByRole('table', { name: 'Fee agreements' })
        .getByRole('link', { name: /^View details of / })
        .first()
        .click()
      await page.waitForURL(`**/team-admin/${crm}/referral-partners/**`)
    }
  })

  test('the clock of your day counts the work and the break to the second, and the board filters by person', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/attendance')
    const clock = page.locator('[data-slot="my-clock"]')
    const worked = clock.getByRole('timer', { name: 'Worked today' })
    await expect(worked).toHaveText(/^\d{2}:\d{2}:\d{2}$/)
    const first = await worked.textContent()
    await expect.poll(async () => worked.textContent(), { timeout: 6000 }).not.toBe(first)

    // a break has a timer of its own, and the work timer stands still
    await clock.getByRole('button', { name: 'Start break' }).click()
    const onBreak = clock.getByRole('timer', { name: 'On break' })
    await expect(onBreak).toHaveText('00:00:00')
    await expect.poll(async () => onBreak.textContent(), { timeout: 6000 }).not.toBe('00:00:00')
    const frozen = await worked.textContent()
    await page.waitForTimeout(2200)
    await expect(worked).toHaveText(frozen as string)
    await clock.getByRole('button', { name: 'End break' }).click()
    await expect(clock.getByRole('timer', { name: 'Breaks today' })).not.toHaveText('00:00:00')
    await expect(clock.getByRole('list', { name: 'Breaks today' })).toBeVisible()

    // the board has no team filter: it filters by the organization's own people
    await expect(page.getByRole('combobox', { name: 'Team' })).toHaveCount(0)
    await page.getByRole('combobox', { name: 'Person' }).click()
    await page.getByRole('option', { name: 'Grace Kim' }).click()
    const board = page.getByRole('table', { name: /^Attendance on / })
    await expect(board.getByRole('row')).toHaveCount(2)
    await expect(board).toContainText('Grace Kim')
  })

  test('leave applications: by status, in full, approved, denied, applied for, cancelled and counted in the balances', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leave-holidays')
    const statuses = page.getByRole('tablist', { name: 'Leave applications by status' }).getByRole('tab')
    await expect(statuses).toHaveText([
      /All applications\s*5/,
      /Pending\s*2/,
      /Approved\s*1/,
      /Denied\s*1/,
      /Cancelled\s*1/,
    ])
    const table = page.getByRole('table', { name: 'Leave applications' })
    await expect(table.getByRole('columnheader', { name: 'Action' })).toBeVisible()
    const row = (name: string) =>
      table
        .getByRole('row')
        .filter({ has: page.getByRole('button', { name: `Actions for ${name}'s leave application` }) })

    // a denied application in full
    await row('Sofia Martinez')
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const details = page.getByRole('dialog', { name: /^Sofia Martinez/ })
    await expect(details.getByRole('list', { name: 'History of this application' })).toContainText(
      'Please pick dates after January 5.',
    )
    await details.getByRole('button', { name: 'Done' }).click()

    // approve one: it becomes leave
    await row('Grace Kim')
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'Approve' }).click()
    await page
      .getByRole('dialog', { name: 'Approve leave' })
      .getByRole('button', { name: 'Approve leave' })
      .click()
    await expect(row('Grace Kim')).toContainText('Approved')

    // deny the other, which takes a reason
    await row('Noah Patel')
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'Deny' }).click()
    const deny = page.getByRole('dialog', { name: 'Deny leave' })
    await deny.getByRole('button', { name: 'Deny leave' }).click()
    await expect(deny.getByText('Say why it is denied')).toBeVisible()
    await deny.getByRole('textbox', { name: 'Why is it denied?' }).fill('Thanksgiving week is our busiest.')
    await deny.getByRole('button', { name: 'Deny leave' }).click()
    await expect(row('Noah Patel')).toContainText('Denied')
    await expect(statuses.nth(1)).toContainText('0')

    // apply for leave: it waits
    await page.getByRole('button', { name: 'New leave application' }).click()
    const apply = page.getByRole('dialog', { name: 'New leave application' })
    await apply.getByRole('button', { name: 'Send application' }).click()
    await expect(apply.getByText('Say why, in at least 5 characters')).toBeVisible()
    await apply.getByRole('combobox', { name: 'Person' }).click()
    await page.getByRole('option', { name: 'Sofia Martinez' }).click()
    await apply.getByRole('combobox', { name: 'Type' }).click()
    await page.getByRole('option', { name: 'Sick' }).click()
    await apply.getByLabel('First day').fill('2026-12-08')
    await apply.getByLabel('Last day').fill('2026-12-09')
    await expect(apply.getByText('2 working days')).toBeVisible()
    await apply.getByRole('textbox', { name: 'Reason' }).fill('Dentist, then a day to recover')
    await apply.getByRole('button', { name: 'Send application' }).click()
    await expect(apply).toBeHidden()
    await expect(table.getByRole('row').filter({ hasText: 'Dentist, then a day to recover' })).toContainText(
      'Pending',
    )

    // cancel it again
    await row('Sofia Martinez')
      .first()
      .getByRole('button', { name: /^Actions for/ })
      .click()
    await page.getByRole('menuitem', { name: 'Cancel application' }).click()
    await page
      .getByRole('alertdialog', { name: 'Cancel this application?' })
      .getByRole('button', { name: 'Cancel application' })
      .click()
    await expect(statuses.nth(4)).toContainText('2')

    // the balances follow the approved leave
    await page
      .getByRole('navigation', { name: 'Leave views' })
      .getByRole('link', { name: 'Balances' })
      .click()
    const balances = page.getByRole('table', { name: 'Leave balances' })
    await expect(balances.getByRole('row').filter({ hasText: 'Liam Okafor' })).toContainText('12 left')
    await expect(balances.getByRole('row').filter({ hasText: 'Grace Kim' })).toContainText('1 used')
    await page.getByRole('button', { name: 'Set allowances' }).click()
    const allowances = page.getByRole('dialog', { name: 'Leave allowances' })
    await allowances.getByRole('textbox', { name: 'Vacation leave (working days a year)' }).fill('20')
    await allowances.getByRole('button', { name: 'Save allowances' }).click()
    await expect(balances.getByRole('row').filter({ hasText: 'Liam Okafor' })).toContainText('17 left')
  })

  test('the Realtor leave page has its own applications, and a pending one can be opened and approved', async ({
    page,
  }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/leave-holidays')
    const table = page.getByRole('table', { name: 'Leave applications' })
    await expect(table.getByRole('row')).toHaveCount(5)
    await expect(table).toContainText('Lucas Reyes')
    await expect(table).not.toContainText('Liam Okafor')
    await page.getByRole('tab', { name: /^Cancelled/ }).click()
    await expect(page.getByText('No application is cancelled.')).toBeVisible()
    await page.getByRole('tab', { name: /^Pending/ }).click()
    await page.getByRole('button', { name: "Actions for Lucas Reyes's leave application" }).click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    const details = page.getByRole('dialog', { name: /^Lucas Reyes/ })
    await expect(details).toContainText('Vacation leave in 2026')
    await details.getByRole('button', { name: 'Approve' }).click()
    await page
      .getByRole('dialog', { name: 'Approve leave' })
      .getByRole('button', { name: 'Approve leave' })
      .click()
    await page.getByRole('tab', { name: /^Approved/ }).click()
    await expect(table).toContainText('Lucas Reyes')
  })

  test('the calendar shows an application that waits apart from leave', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/leave-holidays?view=calendar')
    await page.getByRole('button', { name: 'Next month' }).click()
    const calendar = page.getByRole('table', { name: 'Leave and holiday calendar' })
    await expect(calendar.getByText('Noah Patel (waiting)').first()).toBeVisible()
    await expect(calendar.getByText('Liam Okafor').first()).toBeVisible()
  })

  test('Attendance and Leave & Holidays fit a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      '/team-admin/mortgage/attendance',
      '/team-admin/mortgage/leave-holidays',
      '/team-admin/mortgage/leave-holidays?view=balances',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(
        true,
      )
    }
    await page.goto('/team-admin/mortgage/leave-holidays')
    await page.getByRole('button', { name: 'New leave application' }).click()
    const dialog = page.getByRole('dialog', { name: 'New leave application' })
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true)
  })

  test('a plan is read in full before it is requested', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/plan-seats-modules')
    const plans = page.getByRole('table', { name: 'Plans' })
    await expect(plans.getByRole('columnheader', { name: 'Details' })).toBeVisible()
    await plans.getByRole('button', { name: 'View details of Enterprise' }).click()
    const details = page.getByRole('dialog', { name: /Enterprise/ })
    await expect(details.getByText('Modules included (10)')).toBeVisible()
    await expect(
      details.getByRole('list', { name: 'Modules this plan includes' }).getByRole('listitem'),
    ).toHaveCount(10)
    // a module of the plan opens its own page
    await details.getByRole('link', { name: 'See details of Outbound Dialing' }).click()
    await page.waitForURL('**/team-admin/mortgage/plan-seats-modules/modules/module_outbound_dialing')
    await expect(page.getByRole('heading', { level: 1, name: 'Outbound Dialing' })).toBeVisible()
    // (Back keeps the page as it was, with the window open, so open the page afresh)
    await page.goto('/team-admin/mortgage/plan-seats-modules')
    // request it from its details
    await plans.getByRole('button', { name: 'View details of Enterprise' }).click()
    await page
      .getByRole('dialog', { name: /Enterprise/ })
      .getByRole('button', { name: 'Request this plan' })
      .click()
    await page
      .getByRole('dialog', { name: 'Request the Enterprise plan' })
      .getByRole('button', { name: 'Send request' })
      .click()
    await expect(plans.getByText('Requested')).toBeVisible()
  })

  test('extra seats are requested, only the seats that are missing, and nothing is bought', async ({
    page,
  }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/plan-seats-modules?tab=seats')
    await expect(page.getByRole('button', { name: 'Change seats' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Request seats' }).click()
    const dialog = page.getByRole('dialog', { name: 'Request Mortgage CRM seats' })
    await dialog.getByLabel('Extra seats').fill('15')
    await dialog.getByRole('button', { name: 'Send request' }).click()
    await expect(dialog.getByText(/at most 14 more seats/)).toBeVisible()
    await dialog.getByLabel('Extra seats').fill('2')
    await expect(dialog.getByText(/16 seats now, 18 once it is confirmed/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Send request' }).click()
    await expect(page.getByText('2 extra seats requested')).toBeVisible()
    // the seats are still 16
    await expect(page.getByText('7 of 16 seats in use')).toBeVisible()
    await page.getByRole('tab', { name: /^Requests/ }).click()
    await expect(page.getByRole('table', { name: 'Plan and module requests' })).toContainText(
      'Mortgage CRM: 2 extra seats',
    )
  })

  test('the modules are in three lists and every module has its own page', async ({ page }) => {
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    await page.goto('/team-admin/mortgage/plan-seats-modules?tab=modules')
    const lists = page.getByRole('tablist', { name: 'Module lists' }).getByRole('tab')
    await expect(lists).toHaveText([/In the plan\s*11/, /Requested\s*0/, /Request\s*5/])

    // read a module before asking for it
    await lists.nth(2).click()
    const request = page.getByRole('table', { name: 'Modules to request' })
    await request.getByRole('link', { name: 'See details of Marketing & Social Media' }).click()
    await page.waitForURL('**/team-admin/mortgage/plan-seats-modules/modules/module_marketing_tools')
    await expect(page.getByRole('heading', { level: 1, name: 'Marketing & Social Media' })).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Functions of this module' }).getByRole('listitem'),
    ).toHaveCount(3)
    await expect(page.getByText('Not in the plan', { exact: true }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Request this module' }).click()
    await page
      .getByRole('dialog', { name: 'Request Marketing & Social Media' })
      .getByRole('button', { name: 'Send request' })
      .click()
    await expect(
      page.locator('[data-slot="module-hero"]').getByText('Requested', { exact: true }),
    ).toBeVisible()

    // back to the list it came from: it is listed as requested, in Requested and still in Request
    await page.getByRole('link', { name: 'Back to modules' }).click()
    await page.waitForURL(/group=request/)
    await expect(
      page.getByRole('table', { name: 'Modules to request' }).getByText('Requested', { exact: true }),
    ).toBeVisible()
    await page.getByRole('tab', { name: /^Requested\s*1/ }).click()
    await expect(page.getByRole('table', { name: 'Requested modules' })).toContainText(
      'Marketing & Social Media',
    )
    await page
      .getByRole('table', { name: 'Requested modules' })
      .getByRole('button', { name: 'Withdraw request for Marketing & Social Media' })
      .click()
    await expect(page.getByText('No module is waiting for the platform.')).toBeVisible()

    // a module that is in the plan, with the pages it works in
    await page.getByRole('tab', { name: /^In the plan/ }).click()
    await page
      .getByRole('table', { name: 'Modules in the plan' })
      .getByRole('link', { name: 'See details of Email Marketing & Newsletter' })
      .click()
    await page.waitForURL('**/modules/module_email_marketing')
    await expect(
      page.getByRole('list', { name: 'Pages of this module' }).getByRole('link', { name: 'Campaigns' }),
    ).toBeVisible()
    await page.getByRole('tab', { name: 'Plans' }).click()
    await expect(page.getByRole('table', { name: 'Plans and this module' })).toContainText('Current plan')
  })

  test('the Realtor CRM has its own module lists and module pages', async ({ page }) => {
    await signIn(page, REALTOR_ADMIN)
    await page.waitForURL('**/team-admin/realtor/dashboard')
    await page.goto('/team-admin/realtor/plan-seats-modules?tab=modules')
    await expect(page.getByRole('table', { name: 'Modules in the plan' })).toContainText('Realtor CRM')
    await expect(page.getByRole('table', { name: 'Modules in the plan' })).not.toContainText('Mortgage CRM')
    await page
      .getByRole('table', { name: 'Modules in the plan' })
      .getByRole('link', { name: 'See details of Realtor CRM' })
      .click()
    await page.waitForURL('**/team-admin/realtor/plan-seats-modules/modules/module_realtor_crm')
    await expect(page.getByRole('list', { name: 'Functions of this module' })).toContainText('Listings')
    // a module of the other CRM is not found here
    await page.goto('/team-admin/realtor/plan-seats-modules/modules/module_mortgage_crm')
    await expect(page.getByText('Module not found')).toBeVisible()
  })

  test('Plan, Seats & Modules and a module page fit a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await signIn(page, MORTGAGE_ADMIN)
    await page.waitForURL('**/team-admin/mortgage/dashboard')
    for (const path of [
      '/team-admin/mortgage/plan-seats-modules?tab=modules',
      '/team-admin/mortgage/plan-seats-modules?tab=modules&group=request',
      '/team-admin/mortgage/plan-seats-modules?tab=seats',
      '/team-admin/mortgage/plan-seats-modules/modules/module_ai_drafting',
      '/team-admin/mortgage/plan-seats-modules/modules/module_marketing_tools',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(
        true,
      )
    }
    await page.goto('/team-admin/mortgage/plan-seats-modules')
    await page
      .getByRole('table', { name: 'Plans' })
      .getByRole('button', { name: 'View details of Enterprise' })
      .click()
    const box = await page.getByRole('dialog', { name: /Enterprise/ }).boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true)
  })
})
