import { expect, test, type Page } from '@playwright/test'

type Crm = 'mortgage' | 'realtor'

const PAGES = [
  { slug: 'white-label-partners', link: 'White Label Partners', heading: 'White Label Partners' },
  {
    slug: 'white-label-applications',
    link: 'White Label Partner Applications',
    heading: 'White Label Partner Applications',
  },
  { slug: 'sub-tenants', link: 'All Sub Tenants', heading: 'All Sub Tenants' },
  { slug: 'partner-plans', link: 'All Plans', heading: 'All Plans' },
  { slug: 'revenue-share', link: 'Revenue Share and Commission', heading: 'Revenue Share and Commission' },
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

async function openLink(page: Page, link: string) {
  const section = sidebar(page).getByRole('button', { name: 'White Label Partners', exact: true })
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

test.describe('White Label Partners pages', () => {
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

  test('the five sidebar links go to the right pages and keep the CRM', async ({ page }) => {
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/dashboard`)
      for (const { slug, link, heading } of PAGES) {
        await openLink(page, link)
        await page.waitForURL(`**/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      }
    }
  })

  test('shows different partners, sub-tenants, plans and revenue in the two CRMs', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/white-label-partners')
    await expect(page.getByText('Cornerstone Broker Network')).toBeVisible()
    const mortgagePartners = await statValue(page, 'Total partners')
    await page.getByRole('searchbox', { name: 'Search partners' }).fill('Homestead')
    await expect(page.getByText('No partners match')).toBeVisible()
    await page.goto('/super-admin/realtor/white-label-partners')
    await expect(page.getByText('Homestead CRM Partners')).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search partners' }).fill('Cornerstone')
    await expect(page.getByText('No partners match')).toBeVisible()
    expect(mortgagePartners).toBe('6')

    await page.goto('/super-admin/mortgage/sub-tenants')
    await expect(page.getByText('Showing 1 to 6 of 14 sub-tenants')).toBeVisible()
    await page.goto('/super-admin/realtor/sub-tenants')
    await expect(page.getByText('Showing 1 to 6 of 15 sub-tenants')).toBeVisible()

    await page.goto('/super-admin/mortgage/partner-plans')
    await expect(page.getByText('Showing 1 to 6 of 11 plans')).toBeVisible()
    await page.goto('/super-admin/realtor/partner-plans')
    await expect(page.getByText('Showing 1 to 6 of 10 plans')).toBeVisible()

    await page.goto('/super-admin/mortgage/revenue-share')
    const mortgageRevenue = await statValue(page, 'Total revenue')
    await page.goto('/super-admin/realtor/revenue-share')
    expect(await statValue(page, 'Total revenue')).not.toEqual(mortgageRevenue)
  })

  test('approving an application creates the partner and its package in that CRM only', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/white-label-applications')
    await page.getByRole('searchbox', { name: 'Search applications' }).fill('Sunbelt')
    await page.getByRole('button', { name: 'Actions for Sunbelt Lending Tech' }).click()
    await page.getByRole('menuitem', { name: 'Approve application' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('will be added as a pending partner of the Mortgage CRM')
    await confirm.getByRole('button', { name: 'Approve application' }).click()
    await expect(confirm).toBeHidden()
    expect(await statValue(page, 'Approved applications')).toBe('4')

    // In the app, the new partner and its package are in the Mortgage CRM.
    await openLink(page, 'White Label Partners')
    await page.waitForURL('**/super-admin/mortgage/white-label-partners')
    expect(await statValue(page, 'Total partners')).toBe('7')
    expect(await statValue(page, 'Pending partners')).toBe('2')
    await openLink(page, 'All Plans')
    await page.waitForURL('**/super-admin/mortgage/partner-plans')
    expect(await statValue(page, 'Total plans')).toBe('12')

    // Switching to the Realtor CRM inside the app: it has not got them.
    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Realtor CRM/ }).click()
    await page.waitForURL('**/super-admin/realtor/dashboard')
    await openLink(page, 'White Label Partners')
    await page.waitForURL('**/super-admin/realtor/white-label-partners')
    expect(await statValue(page, 'Total partners')).toBe('6')
    await page.getByRole('searchbox', { name: 'Search partners' }).fill('Sunbelt')
    await expect(page.getByText('No partners match')).toBeVisible()
  })

  test('adds a sub-tenant under a partner, and suspends a partner', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/realtor/sub-tenants')
    await page.getByRole('button', { name: 'New sub-tenant' }).click()
    const form = page.getByRole('dialog', { name: 'New sub-tenant' })
    await form.getByRole('button', { name: 'Add sub-tenant' }).click()
    await expect(form.getByText('Choose a partner', { exact: true })).toBeVisible()
    await form.getByLabel('Company name').fill('Northwind Realty')
    await form.getByLabel('Contact person').fill('Pat Doe')
    await form.getByLabel('Email address').fill('pat@northwindrealty.example.com')
    await form.getByLabel('City').fill('Denver')
    await form.getByLabel('State').fill('CO')
    await form.getByRole('combobox', { name: 'Partner' }).click()
    await page.getByRole('option', { name: 'Homestead CRM Partners' }).click()
    await form.getByRole('combobox', { name: 'Plan' }).click()
    await page.getByRole('option', { name: /^Homestead Standard/ }).click()
    await form.getByRole('button', { name: 'Add sub-tenant' }).click()
    await expect(form).toBeHidden()
    expect(await statValue(page, 'Total sub-tenants')).toBe('16')

    await openLink(page, 'White Label Partners')
    await page.waitForURL('**/super-admin/realtor/white-label-partners')
    await page.getByRole('searchbox', { name: 'Search partners' }).fill('Homestead')
    await page.getByRole('button', { name: 'Actions for Homestead CRM Partners' }).click()
    await page.getByRole('menuitem', { name: 'Suspend partner' }).click()
    const suspend = page.getByRole('dialog', { name: 'Suspend this partner?' })
    await suspend.getByRole('button', { name: 'Suspend' }).click()
    await expect(suspend.getByText('Choose a reason')).toBeVisible()
    await suspend.getByRole('combobox', { name: 'Reason' }).click()
    await page.getByRole('option', { name: 'Unpaid platform fees' }).click()
    await suspend.getByRole('button', { name: 'Suspend' }).click()
    await expect(suspend).toBeHidden()
    expect(await statValue(page, 'Suspended partners')).toBe('2')
  })

  test('opens a partner on its own page, and the route ID decides which partner it shows', async ({
    page,
  }) => {
    const errors = watchErrors(page)
    await signIn(page)
    await page.goto('/super-admin/mortgage/white-label-partners')
    await page.getByRole('searchbox', { name: 'Search partners' }).fill('Cornerstone')
    await page.getByRole('button', { name: 'Actions for Cornerstone Broker Network' }).click()
    await page.getByRole('menuitem', { name: 'View details' }).click()
    await page.waitForURL('**/super-admin/mortgage/white-label-partners/partner_m_1')
    await expect(page.getByRole('heading', { level: 1, name: 'Cornerstone Broker Network' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    for (const label of [
      'Total Sub-Tenants',
      'Total Teams',
      'Total Users',
      'Account Activation Date',
      'Total Revenue',
      'Total Commission for Super Admin',
    ])
      await expect(page.locator('[data-slot="stat-card"]', { hasText: label })).toBeVisible()
    await page.getByRole('tab', { name: 'Plans' }).click()
    await expect(page.getByText('Billed to the partner')).toBeVisible()
    await page.getByRole('tab', { name: 'Credits and usage' }).click()
    for (const label of ['AI credits', 'SMS credits', 'Email credits', 'Voicemail credits'])
      await expect(
        page.getByRole('progressbar', { name: `${label} used`, exact: true }).first(),
      ).toBeVisible()
    await page.getByRole('tab', { name: 'Add-ons and modules' }).click()
    await expect(page.getByText('Optional modules', { exact: true }).first()).toBeVisible()
    await page.getByRole('tab', { name: 'Sub-tenants' }).click()
    await expect(page.getByText('Keystone Broker Group')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Cornerstone Broker Network' })).toBeVisible()

    await page.goto('/super-admin/mortgage/white-label-partners/partner_m_2')
    await expect(page.getByRole('heading', { level: 1, name: 'Atlas Lender Services' })).toBeVisible()
    await page.goto('/super-admin/mortgage/white-label-partners/partner_nope')
    await expect(page.getByRole('heading', { level: 1, name: 'Partner not found' })).toBeVisible()
    await page.goto('/super-admin/realtor/white-label-partners/partner_m_1')
    await expect(page.getByRole('heading', { level: 1, name: 'Partner not found' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('logs in as a partner: confirmation, banner on every page, exit', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/white-label-partners')
    await page.getByRole('searchbox', { name: 'Search partners' }).fill('Cornerstone')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Actions for Cornerstone Broker Network' }).click()
    await page.getByRole('menuitem', { name: 'Login as partner' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm.getByText('Log in as Cornerstone Broker Network?')).toBeVisible()
    await expect(confirm.getByText('partner_m_1')).toBeVisible()
    await confirm.getByRole('button', { name: 'Start impersonation' }).click()
    const banner = page.getByRole('status', { name: 'Impersonation session' })
    await expect(banner).toContainText('Impersonating Cornerstone Broker Network')
    // It stays while the Super Admin moves around the app.
    await sidebar(page).getByRole('link', { name: 'All Sub Tenants', exact: true }).click()
    await page.waitForURL('**/sub-tenants')
    await expect(banner).toBeVisible()
    // A page reload ends the mock session: it lives in the tab's memory only.
    await page.reload()
    await expect(page.getByRole('status', { name: 'Impersonation session' })).toHaveCount(0)
  })

  test('exits an impersonation from the banner and returns to the page it began on', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/white-label-partners/partner_m_1')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Login as partner' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Start impersonation' }).click()
    const banner = page.getByRole('status', { name: 'Impersonation session' })
    await expect(banner).toBeVisible()
    await banner.getByRole('button', { name: 'Exit impersonation' }).click()
    await expect(page.getByRole('status', { name: 'Impersonation session' })).toHaveCount(0)
    await expect(page).toHaveURL(/white-label-partners\/partner_m_1$/)
  })

  test('filters the revenue by partner, and the cards follow', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/revenue-share')
    const all = await statValue(page, 'Total revenue')
    await page.getByRole('combobox', { name: 'Partner' }).click()
    await page.getByRole('option', { name: 'Atlas Lender Services' }).click()
    const one = await statValue(page, 'Total revenue')
    expect(one).not.toEqual(all)
    await expect(page.getByRole('table', { name: 'Revenue by partner of the Mortgage CRM' })).toContainText(
      'Atlas Lender Services',
    )
  })

  test('is still protected: a signed-out visitor is sent to log in', async ({ page }) => {
    for (const { slug } of PAGES) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      await page.waitForURL('**/login**')
      expect(new URL(page.url()).searchParams.get('next')).toBe(`/super-admin/mortgage/${slug}`)
    }
  })
})

test.describe('responsive layout of the White Label Partners pages', () => {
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
