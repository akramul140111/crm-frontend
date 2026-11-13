import { expect, test, type Page } from '@playwright/test'

type Crm = 'mortgage' | 'realtor'

const PAGES = [
  { slug: 'tenants', link: 'All Tenants', heading: 'All Tenants' },
  { slug: 'tenant-applications', link: 'Tenant Applications', heading: 'Tenant Applications' },
] as const

const CRM_LABEL: Record<Crm, string> = { mortgage: 'Mortgage CRM', realtor: 'Realtor CRM' }

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Super Admin' }).click()
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL('**/super-admin/mortgage/dashboard')
}

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource/.test(message.text()))
      errors.push(message.text())
  })
  return errors
}

const sidebar = (page: Page) => page.locator('[data-slot="sidebar-container"]')

async function openTenants(page: Page, link: 'All Tenants' | 'Tenant Applications') {
  const section = sidebar(page).getByRole('button', { name: 'Tenants', exact: true })
  if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click()
  await sidebar(page).getByRole('link', { name: link, exact: true }).click()
}

/** The big number of the visible stat card with this label. */
const statValue = async (page: Page, label: string) => {
  const card = page
    .locator('[data-slot="stat-card"]')
    .filter({ has: page.getByText(label, { exact: true }) })
    .filter({ visible: true })
  return (await card.locator('[data-slot="stat-value"]').innerText()).trim()
}

test.describe('Tenants pages', () => {
  test('every page opens in both CRMs, with its title and the CRM it is in, and no script errors', async ({
    page,
  }) => {
    const errors = watchErrors(page)
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      for (const { slug, heading } of PAGES) {
        await page.goto(`/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
        await expect(page.getByText(CRM_LABEL[crm]).first()).toBeVisible()
        await expect(page.getByText('Coming soon')).toHaveCount(0)
      }
    }
    expect(errors).toEqual([])
  })

  test('the sidebar links go to the right pages and keep the CRM', async ({ page }) => {
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/dashboard`)
      for (const { slug, link, heading } of PAGES) {
        await openTenants(page, link)
        await page.waitForURL(`**/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      }
    }
  })

  test('shows different tenants and applications in the two CRMs', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/tenants')
    await expect(page.getByText('Showing 1 to 6 of 11 tenants')).toBeVisible()
    const mortgageTenants = await statValue(page, 'Total tenants')
    await page.getByRole('searchbox', { name: 'Search tenants' }).fill('Keystone')
    await expect(page.getByText('No tenants match')).toBeVisible()
    await page.goto('/super-admin/realtor/tenants')
    await expect(page.getByText('Showing 1 to 6 of 10 tenants')).toBeVisible()
    expect(await statValue(page, 'Total tenants')).not.toEqual(mortgageTenants)
    await page.getByRole('searchbox', { name: 'Search tenants' }).fill('BluePeak')
    await expect(page.getByText('No tenants match')).toBeVisible()

    await page.goto('/super-admin/mortgage/tenant-applications')
    await expect(page.getByText('Showing 1 to 6 of 11 applications')).toBeVisible()
    const mortgageApps = await statValue(page, 'Total applications')
    await page.goto('/super-admin/realtor/tenant-applications')
    await expect(page.getByText('Showing 1 to 6 of 9 applications')).toBeVisible()
    expect(await statValue(page, 'Total applications')).not.toEqual(mortgageApps)
  })

  test('approving an application creates the tenant in that CRM only', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/tenant-applications')
    await page.getByRole('searchbox', { name: 'Search applications' }).fill('Brightwater')
    await page.getByRole('button', { name: 'Actions for Brightwater Mortgage Co' }).click()
    await page.getByRole('menuitem', { name: 'Approve application' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('will be added as a tenant of the Mortgage CRM')
    await confirm.getByRole('button', { name: 'Approve application' }).click()
    await expect(confirm).toBeHidden()
    expect(await statValue(page, 'Approved applications')).toBe('5')

    // In the app, the new tenant is in the Mortgage CRM's All Tenants.
    await openTenants(page, 'All Tenants')
    await page.waitForURL('**/super-admin/mortgage/tenants')
    expect(await statValue(page, 'Total tenants')).toBe('12')
    await page.getByRole('searchbox', { name: 'Search tenants' }).fill('Brightwater')
    await expect(page.getByRole('table', { name: 'Tenants of the Mortgage CRM' })).toContainText(
      'Brightwater Mortgage Co',
    )

    // Switching to the Realtor CRM inside the app: it has not got it.
    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Realtor CRM/ }).click()
    await page.waitForURL('**/super-admin/realtor/dashboard')
    await openTenants(page, 'All Tenants')
    await page.waitForURL('**/super-admin/realtor/tenants')
    expect(await statValue(page, 'Total tenants')).toBe('10')
    await page.getByRole('searchbox', { name: 'Search tenants' }).fill('Brightwater')
    await expect(page.getByText('No tenants match')).toBeVisible()
  })

  test('creates, suspends and changes the plan of a tenant', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/realtor/tenants')
    await page.getByRole('button', { name: 'New tenant' }).click()
    const form = page.getByRole('dialog', { name: 'New tenant' })
    await form.getByRole('button', { name: 'Add tenant' }).click()
    await expect(form.getByText('Enter the company name')).toBeVisible()
    await form.getByLabel('Company name').fill('Northwind Realty')
    await form.getByLabel('Contact person').fill('Pat Doe')
    await form.getByLabel('Email address').fill('pat@northwindrealty.example.com')
    await form.getByLabel('City').fill('Denver')
    await form.getByLabel('State').fill('CO')
    await form.getByRole('combobox', { name: 'Plan' }).click()
    await page.getByRole('option', { name: /^Gold/ }).click()
    await form.getByRole('button', { name: 'Add tenant' }).click()
    await expect(form).toBeHidden()
    expect(await statValue(page, 'Total tenants')).toBe('11')

    await page.getByRole('searchbox', { name: 'Search tenants' }).fill('Northwind')
    await page.getByRole('button', { name: 'Actions for Northwind Realty' }).click()
    await page.getByRole('menuitem', { name: 'Change plan' }).click()
    const planDialog = page.getByRole('dialog', { name: 'Change plan' })
    await planDialog.getByRole('combobox', { name: 'New plan' }).click()
    await page.getByRole('option', { name: /^Platinum/ }).click()
    await planDialog.getByRole('button', { name: 'Change plan' }).click()
    await expect(planDialog).toBeHidden()

    await page.getByRole('button', { name: 'Actions for Northwind Realty' }).click()
    await page.getByRole('menuitem', { name: 'Suspend tenant' }).click()
    const suspend = page.getByRole('dialog', { name: 'Suspend this tenant?' })
    await suspend.getByRole('button', { name: 'Suspend tenant' }).click()
    await expect(suspend.getByText('Choose a reason')).toBeVisible()
    await suspend.getByRole('combobox', { name: 'Reason' }).click()
    await page.getByRole('option', { name: 'Payment failed' }).click()
    await suspend.getByRole('button', { name: 'Suspend tenant' }).click()
    await expect(suspend).toBeHidden()
    expect(await statValue(page, 'Suspended tenants')).toBe('2')
  })

  test('opens a tenant on its own page with plan dates, credits, modules and totals', async ({ page }) => {
    const errors = watchErrors(page)
    await signIn(page)
    await page.goto('/super-admin/mortgage/tenants')
    await page.getByRole('searchbox', { name: 'Search tenants' }).fill('Ironwood')
    await page.getByRole('link', { name: 'Ironwood Lending Partners' }).click()
    await page.waitForURL('**/super-admin/mortgage/tenants/tenant_008')
    await expect(page.getByRole('heading', { level: 1, name: 'Ironwood Lending Partners' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    for (const label of ['Plan start date', 'Plan end date', 'Active plan'])
      await expect(page.getByText(label, { exact: true })).toBeVisible()
    for (const label of ['AI credits', 'SMS credits', 'Email credits', 'Voicemail credits'])
      await expect(page.locator(`li[aria-label="${label}"]`)).toBeVisible()
    for (const label of ['Total users', 'Total teams', 'Total leads'])
      await expect(page.locator('[data-slot="stat-card"]', { hasText: label })).toBeVisible()
    await expect(page.getByText('Add-ons in use', { exact: true })).toBeVisible()
    await expect(page.getByText('Optional modules in use', { exact: true })).toBeVisible()

    await page.goto('/super-admin/realtor/tenants/tenant_008')
    await expect(page.getByRole('heading', { level: 1, name: 'Tenant not found' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('logs in as a tenant from the table menu, and the session is listed', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/tenants')
    await page.getByRole('searchbox', { name: 'Search tenants' }).fill('Ironwood')
    await page.getByRole('button', { name: 'Actions for Ironwood Lending Partners' }).click()
    await page.getByRole('menuitem', { name: 'Login as tenant' }).click()
    const dialog = page.getByRole('dialog', { name: 'Login as tenant' })
    await dialog.getByRole('button', { name: 'Login as' }).click()
    await expect(dialog.getByText(/Say why, in at least 10 characters/)).toBeVisible()
    await dialog.getByLabel('Reason').fill('Check why the lender list is empty')
    await dialog.getByRole('button', { name: 'Login as' }).click()
    await page.waitForURL('**/super-admin/mortgage/impersonation')
    await expect(page.getByText('Marissa Keane').first()).toBeVisible()
  })

  test('is still protected: a signed-out visitor is sent to log in', async ({ page }) => {
    for (const { slug } of PAGES) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      await page.waitForURL('**/login**')
      expect(new URL(page.url()).searchParams.get('next')).toBe(`/super-admin/mortgage/${slug}`)
    }
  })
})

test.describe('responsive layout of the Tenants pages', () => {
  for (const size of [
    { name: 'phone', width: 390, height: 844 },
    { name: 'tablet', width: 820, height: 1100 },
    { name: 'laptop', width: 1280, height: 800 },
  ]) {
    test(`no page scrolls sideways on a ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height })
      await signIn(page)
      for (const crm of ['mortgage', 'realtor'] as const) {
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
