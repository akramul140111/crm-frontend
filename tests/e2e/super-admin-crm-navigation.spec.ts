import { expect, test, type Page } from '@playwright/test'

/** Signs in as the demo Super Admin and waits for the Mortgage CRM dashboard. */
async function signInAsSuperAdmin(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Super Admin' }).click()
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL('**/super-admin/mortgage/dashboard')
}

/** The sidebar's section rows, as the names the user sees. */
const sections = (page: Page) =>
  page.locator('[data-slot="sidebar-content"] [data-slot="sidebar-menu-item"] > div > button')

async function switchCrm(page: Page, name: 'Mortgage CRM' | 'Realtor CRM') {
  await page.getByRole('button', { name: /Current CRM/ }).click()
  await page.getByRole('menuitemradio', { name }).click()
}

/** Opens a section and returns the names of its pages. */
async function pagesIn(page: Page, section: string) {
  const row = page.getByRole('button', { name: section, exact: true })
  if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click()
  const links = page.locator('[data-slot="sidebar-menu-sub-button"]')
  await expect(links.first()).toBeVisible()
  return links.allInnerTexts()
}

test.describe('Super Admin CRM navigation', () => {
  test('starts in the Mortgage CRM with all eleven sections', async ({ page }) => {
    await signInAsSuperAdmin(page)
    await expect(page.getByRole('button', { name: /Current CRM: Mortgage CRM/ })).toBeVisible()
    await expect(sections(page)).toHaveText([
      'Platform & Ecosystem Control',
      'Commercial Management',
      'Pipeline Builder',
      'Communication & Conversations',
      'Tenants',
      'White Label Partners',
      'Add-ons and Optional Modules',
      'AI Models & Predictive Governance',
      'Compliance and Audit Logs',
      'Support',
      'Infrastructure & Settings',
    ])
  })

  test('shows Mortgage Data in the Mortgage CRM and not in the Realtor CRM', async ({ page }) => {
    await signInAsSuperAdmin(page)
    expect(await pagesIn(page, 'AI Models & Predictive Governance')).toContain('Mortgage Data')

    await switchCrm(page, 'Realtor CRM')
    await page.waitForURL('**/super-admin/realtor/dashboard')
    const realtorPages = await pagesIn(page, 'AI Models & Predictive Governance')
    expect(realtorPages).not.toContain('Mortgage Data')
    // Common pages are still there.
    expect(realtorPages).toContain('AI Governance Overview')
  })

  test('keeps the common menus in both CRMs and sends product menus to the selected CRM', async ({
    page,
  }) => {
    await signInAsSuperAdmin(page)
    for (const [crm, name] of [
      ['mortgage', 'Mortgage CRM'],
      ['realtor', 'Realtor CRM'],
    ] as const) {
      if (crm === 'realtor') {
        await switchCrm(page, name)
        await page.waitForURL('**/super-admin/realtor/dashboard')
      }
      const commercial = await pagesIn(page, 'Commercial Management')
      expect(commercial).toContain('Payment Gateway') // common
      expect(commercial).toContain('Invoices') // product specific
      await expect(page.getByRole('link', { name: 'Invoices' })).toHaveAttribute(
        'href',
        `/super-admin/${crm}/invoices`,
      )
      await expect(page.getByRole('link', { name: 'Payment Gateway' })).toHaveAttribute(
        'href',
        `/super-admin/${crm}/payment-gateway`,
      )
    }
  })

  test('keeps the selected CRM after a refresh and when opening a page', async ({ page }) => {
    await signInAsSuperAdmin(page)
    await switchCrm(page, 'Realtor CRM')
    await page.waitForURL('**/super-admin/realtor/dashboard')
    await pagesIn(page, 'Commercial Management')
    await page.getByRole('link', { name: 'Invoices' }).click()
    await page.waitForURL('**/super-admin/realtor/invoices')

    await page.reload()
    await expect(page.getByRole('button', { name: /Current CRM: Realtor CRM/ })).toBeVisible()
    await expect(
      page.locator('[data-slot="sidebar-menu-sub-button"]', { hasText: 'Invoices' }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible()
    await expect(
      page.locator('[data-slot="page-header"]').getByText('Realtor CRM', { exact: true }),
    ).toBeVisible()
  })

  test('labels a common page as shared by both CRMs', async ({ page }) => {
    await signInAsSuperAdmin(page)
    await page.goto('/super-admin/realtor/payment-gateway')
    await expect(page.getByRole('heading', { level: 1, name: 'Payment Gateway' })).toBeVisible()
    await expect(page.getByText('Common to both CRMs')).toBeVisible()
  })

  test('does not open a Mortgage-only page, an unknown CRM or an unknown page by typing the URL', async ({
    page,
  }) => {
    await signInAsSuperAdmin(page)
    for (const path of [
      '/super-admin/realtor/mortgage-data',
      '/super-admin/other/invoices',
      '/super-admin/realtor/not-a-page',
      '/super-admin/invoices',
    ]) {
      await page.goto(path)
      await expect(page.getByText('This page could not be found.'), path).toBeVisible()
    }
    await page.goto('/super-admin/mortgage/mortgage-data')
    await expect(page.getByRole('heading', { name: 'Mortgage Data' })).toBeVisible()
  })

  test('still sends a signed-out visitor to the log-in page', async ({ page }) => {
    await page.goto('/super-admin/realtor/invoices')
    await page.waitForURL('**/login**')
    expect(new URL(page.url()).searchParams.get('next')).toBe('/super-admin/realtor/invoices')
  })
})
