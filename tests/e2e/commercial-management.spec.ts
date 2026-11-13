import { expect, test, type Page } from '@playwright/test'

type Crm = 'mortgage' | 'realtor'

const PAGES = [
  { slug: 'revenue', link: 'Revenue Overview', heading: 'Revenue Overview' },
  { slug: 'costs', link: 'Cost Overview', heading: 'Cost Overview' },
  { slug: 'payment-gateway', link: 'Payment Gateway', heading: 'Payment Gateway' },
  { slug: 'billing-automation', link: 'Billing Automation', heading: 'Billing Automation' },
  { slug: 'invoices', link: 'Invoices', heading: 'Invoices' },
  { slug: 'plans', link: 'Plans', heading: 'Plans' },
  { slug: 'licenses', link: 'Licenses', heading: 'Licenses' },
  { slug: 'credit-risk', link: 'Advanced Credit Risk', heading: 'Advanced Credit Risk' },
  { slug: 'transaction-ledger', link: 'Transaction Ledger', heading: 'Transaction Ledger' },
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

async function openCommercial(page: Page) {
  const row = page.getByRole('button', { name: 'Commercial Management', exact: true })
  if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click()
}

/** The big number of the stat card with this label. */
const statValue = async (page: Page, label: string) => {
  const card = page.locator('[data-slot="stat-card"]', { hasText: label }).first()
  return (await card.locator('[data-slot="stat-value"]').innerText()).trim()
}

test.describe('Commercial Management pages', () => {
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
          page.getByRole('button', { name: new RegExp(`Current CRM: ${CRM_LABEL[crm]}`) }),
        ).toBeVisible()
      }
    }
    expect(errors).toEqual([])
  })

  test('the sidebar links go to the right pages and keep the CRM', async ({ page }) => {
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/dashboard`)
      await openCommercial(page)
      for (const { slug, link, heading } of PAGES) {
        await sidebar(page).getByRole('link', { name: link, exact: true }).click()
        await page.waitForURL(`**/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
        await expect(sidebar(page).getByRole('link', { name: link, exact: true })).toHaveAttribute(
          'aria-current',
          'page',
        )
        await expect(
          page.getByRole('navigation', { name: 'breadcrumb' }).getByText('Commercial Management'),
        ).toBeVisible()
      }
    }
  })

  test('Payment Gateway is one page for both CRMs and says so', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/payment-gateway')
    await expect(page.getByText('Common to both CRMs')).toBeVisible()
    const mortgageRows = await page.getByRole('table', { name: 'Payment gateways' }).getByRole('row').count()
    await page.goto('/super-admin/realtor/payment-gateway')
    await expect(page.getByText('Common to both CRMs')).toBeVisible()
    expect(await page.getByRole('table', { name: 'Payment gateways' }).getByRole('row').count()).toBe(
      mortgageRows,
    )
  })

  test('shows different numbers for the two CRMs on the same page', async ({ page }) => {
    await signIn(page)
    for (const [slug, label] of [
      ['revenue', 'Total revenue'],
      ['costs', 'Total costs'],
      ['invoices', 'Total invoices'],
      ['plans', 'Paid subscriptions'],
      ['licenses', 'Total licenses'],
      ['transaction-ledger', 'Total transactions'],
    ] as const) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      const mortgage = await statValue(page, label)
      await page.goto(`/super-admin/realtor/${slug}`)
      const realtor = await statValue(page, label)
      expect(mortgage, `${slug} ${label}`).not.toEqual(realtor)
    }
  })

  test('keeps Mortgage and Realtor invoices apart when switching CRM inside the app', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/invoices')
    await expect(page.getByText(/MTG-INV-/).first()).toBeVisible()
    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Realtor CRM/ }).click()
    await page.waitForURL('**/super-admin/realtor/dashboard')
    await openCommercial(page)
    await sidebar(page).getByRole('link', { name: 'Invoices', exact: true }).click()
    await page.waitForURL('**/super-admin/realtor/invoices')
    await expect(page.getByText(/RLT-INV-/).first()).toBeVisible()
    // The previous page can stay in the DOM, hidden, so only what is visible counts.
    await expect(page.getByText(/MTG-INV-/).filter({ visible: true })).toHaveCount(0)
  })

  test('marks an invoice as paid and finds the payment in the ledger of the same CRM only', async ({
    page,
  }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/transaction-ledger')
    const before = Number(await statValue(page, 'Total transactions'))

    await sidebar(page).getByRole('link', { name: 'Invoices', exact: true }).click()
    await page.waitForURL('**/super-admin/mortgage/invoices')
    await page.getByRole('combobox', { name: 'Invoice status' }).click()
    await page.getByRole('option', { name: 'Overdue' }).click()
    const first = page
      .getByRole('table', { name: /Invoices of the Mortgage CRM/ })
      .getByRole('row')
      .nth(1)
    await first.getByRole('button', { name: /^Actions for/ }).click()
    await page.getByRole('menuitem', { name: 'Mark as paid' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('simulated manual payment')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Mark as paid' }).click()

    await sidebar(page).getByRole('link', { name: 'Transaction Ledger', exact: true }).click()
    await page.waitForURL('**/super-admin/mortgage/transaction-ledger')
    expect(Number(await statValue(page, 'Total transactions'))).toBe(before + 1)

    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Realtor CRM/ }).click()
    await page.waitForURL('**/super-admin/realtor/dashboard')
    await openCommercial(page)
    await sidebar(page).getByRole('link', { name: 'Transaction Ledger', exact: true }).click()
    await page.waitForURL('**/super-admin/realtor/transaction-ledger')
    expect(Number(await statValue(page, 'Total transactions'))).toBe(27)
  })

  test('creates a plan in one CRM that the other CRM does not have', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/plans')
    await page.getByRole('button', { name: 'New plan' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Plan name').fill('Diamond')
    await dialog.getByLabel('Description').fill('Top tier')
    await dialog.getByRole('checkbox', { name: 'Mortgage CRM' }).click()
    await dialog.getByRole('button', { name: 'Add plan' }).click()
    await expect(page.getByRole('button', { name: 'Diamond', exact: true })).toBeVisible()

    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Realtor CRM/ }).click()
    await page.waitForURL('**/super-admin/realtor/dashboard')
    await openCommercial(page)
    await sidebar(page).getByRole('link', { name: 'Plans', exact: true }).click()
    await page.waitForURL('**/super-admin/realtor/plans')
    await expect(page.getByRole('button', { name: 'Diamond', exact: true })).toHaveCount(0)
    await page.getByRole('searchbox', { name: 'Search plans' }).fill('diamond')
    await expect(page.getByText('No plans match')).toBeVisible()
  })

  test('simulates "Run now" on a billing rule without making an invoice', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/billing-automation')
    const row = page
      .getByRole('table', { name: /Billing rules of the Mortgage CRM/ })
      .getByRole('row')
      .nth(1)
    await row.getByRole('button', { name: /^Actions for/ }).click()
    await page.getByRole('menuitem', { name: 'Run now' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('only simulates a run')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Run now' }).click()
    await page.getByRole('tab', { name: 'Execution history' }).click()
    await expect(page.getByRole('table', { name: /Billing executions of the Mortgage CRM/ })).toContainText(
      'Manual',
    )
  })

  test('is still protected: a signed-out visitor is sent to log in', async ({ page }) => {
    for (const { slug } of PAGES) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      await page.waitForURL('**/login**')
      expect(new URL(page.url()).searchParams.get('next')).toBe(`/super-admin/mortgage/${slug}`)
    }
  })

  test('changes the Revenue Overview figures with the time period, in each CRM on its own', async ({
    page,
  }) => {
    await signIn(page)
    const figure = async (label: string) => {
      const card = page
        .locator('[data-slot="stat-card"]')
        .filter({ has: page.getByText(label, { exact: true }) })
        .filter({ visible: true })
      return (await card.locator('[data-slot="stat-value"]').innerText()).trim()
    }
    const totals: Record<Crm, string[]> = { mortgage: [], realtor: [] }
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/revenue`)
      const select = page.getByRole('combobox', { name: 'Time period' })
      await expect(select).toContainText('Monthly')
      for (const period of ['Daily', 'Weekly', 'Monthly', 'Yearly']) {
        await select.click()
        await page.getByRole('option', { name: period, exact: true }).click()
        await expect(select).toContainText(period)
        await expect(page.locator('[data-slot="period-badge"]').filter({ visible: true })).toContainText(
          period,
        )
        totals[crm].push(await figure('Total Revenue'))
        // The card of the open CRM is the page's total; the other CRM's is for comparison only.
        expect(await figure(`${CRM_LABEL[crm]} Revenue`)).toBe(await figure('Total Revenue'))
      }
      expect(new Set(totals[crm]).size).toBe(4)
    }
    expect(totals.mortgage).not.toEqual(totals.realtor)
  })

  test('changes the Cost Overview figures with the time period and adds an AWS cost', async ({ page }) => {
    await signIn(page)
    const figure = async (label: string) => {
      const card = page
        .locator('[data-slot="stat-card"]')
        .filter({ has: page.getByText(label, { exact: true }) })
        .filter({ visible: true })
      return (await card.locator('[data-slot="stat-value"]').innerText()).trim()
    }
    await page.goto('/super-admin/mortgage/costs')
    const select = page.getByRole('combobox', { name: 'Time period' })
    await expect(select).toContainText('Monthly')
    const totals: string[] = []
    for (const period of ['Daily', 'Monthly', 'Yearly']) {
      await select.click()
      await page.getByRole('option', { name: period, exact: true }).click()
      await expect(select).toContainText(period)
      await expect(page.locator('[data-slot="period-badge"]').filter({ visible: true })).toContainText(period)
      totals.push(await figure('Total costs'))
    }
    expect(new Set(totals).size).toBe(3)

    await select.click()
    await page.getByRole('option', { name: 'Monthly', exact: true }).click()
    expect(await figure('AWS cost')).toBe('$0.00')
    await page.getByRole('button', { name: 'Add cost' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add cost' })
    await dialog.getByRole('button', { name: 'Add cost' }).click()
    await expect(dialog.getByText('Describe the cost')).toBeVisible()
    await expect(dialog.getByText('Enter an amount greater than 0')).toBeVisible()
    await dialog.getByLabel('Description').fill('EC2 instances for the API')
    await dialog.getByLabel('Amount (USD)').fill('250')
    await dialog.getByRole('button', { name: 'Add cost' }).click()
    await expect(dialog).toBeHidden()
    expect(await figure('AWS cost')).toBe('$250.00')
    await page.getByRole('searchbox', { name: 'Search costs' }).fill('EC2 instances')
    await expect(page.getByRole('table', { name: 'Cost records of the Mortgage CRM' })).toContainText(
      'EC2 instances for the API',
    )
  })
})

test.describe('responsive layout of the Commercial Management pages', () => {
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
