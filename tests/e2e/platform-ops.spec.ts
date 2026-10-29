import { expect, test, type Page } from '@playwright/test'

type Crm = 'mortgage' | 'realtor'

/** The pages of the Add-ons, AI, Compliance, Support and Infrastructure sections. `only` limits a page to one CRM. */
const PAGES: { slug: string; heading: string; section: string; only?: Crm }[] = [
  { slug: 'addons', heading: 'All Add-ons', section: 'Add-ons and Optional Modules' },
  { slug: 'optional-modules', heading: 'All Optional Modules', section: 'Add-ons and Optional Modules' },
  { slug: 'ai-governance', heading: 'AI Governance Overview', section: 'AI Models & Predictive Governance' },
  { slug: 'behavioral-data', heading: 'Behavioral Data', section: 'AI Models & Predictive Governance' },
  {
    slug: 'mortgage-data',
    heading: 'Mortgage Data',
    section: 'AI Models & Predictive Governance',
    only: 'mortgage',
  },
  {
    slug: 'realtor-data',
    heading: 'Realtor Data',
    section: 'AI Models & Predictive Governance',
    only: 'realtor',
  },
  { slug: 'ai-management', heading: 'AI Management', section: 'AI Models & Predictive Governance' },
  { slug: 'ai-call-flows', heading: 'AI Call Flows', section: 'AI Models & Predictive Governance' },
  { slug: 'consent-vault', heading: 'Consent Vault', section: 'Compliance and Audit Logs' },
  { slug: 'compliance-center', heading: 'Compliance Center', section: 'Compliance and Audit Logs' },
  { slug: 'ai-activity-logs', heading: 'AI Activity Logs', section: 'Compliance and Audit Logs' },
  { slug: 'audit-trail', heading: 'Audit Trail', section: 'Compliance and Audit Logs' },
  { slug: 'dnc-overrides', heading: 'DNC & Outreach Overrides', section: 'Compliance and Audit Logs' },
  { slug: 'audit-logs', heading: 'Audit Logs', section: 'Compliance and Audit Logs' },
  { slug: 'support-tickets', heading: 'Support Tickets', section: 'Support' },
  { slug: 'support-messages', heading: 'Support Messages', section: 'Support' },
  { slug: 'escalations', heading: 'Escalations', section: 'Support' },
  { slug: 'system-health', heading: 'System Health', section: 'Infrastructure & Settings' },
  { slug: 'integrations', heading: 'Integrations', section: 'Infrastructure & Settings' },
  { slug: 'webhooks', heading: 'Webhooks', section: 'Infrastructure & Settings' },
  { slug: 'settings', heading: 'Settings', section: 'Infrastructure & Settings' },
]
const forCrm = (crm: Crm) => PAGES.filter((p) => !p.only || p.only === crm)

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

async function openLink(page: Page, section: string, link: string) {
  const header = sidebar(page).getByRole('button', { name: section, exact: true })
  if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click()
  await sidebar(page).getByRole('link', { name: link, exact: true }).click()
}

test.describe('Add-ons, AI, Compliance, Support and Infrastructure pages', () => {
  test.setTimeout(300_000)

  test('every page opens in the CRMs it belongs to, with no script errors', async ({ page }) => {
    const errors = watchErrors(page)
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      for (const { slug, heading } of forCrm(crm)) {
        await page.goto(`/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
        await expect(page.getByText('Coming soon')).toHaveCount(0)
      }
    }
    expect(errors).toEqual([])
  })

  test('Mortgage Data and Realtor Data each exist in their own CRM only', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/realtor/mortgage-data')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
    await page.goto('/super-admin/mortgage/realtor-data')
    await expect(page.getByText('This page could not be found.')).toBeVisible()
  })

  test('the sidebar links reach every page of the sections', async ({ page }) => {
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/dashboard`)
      for (const { slug, heading, section } of forCrm(crm)) {
        await openLink(page, section, heading)
        await page.waitForURL(`**/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      }
    }
  })

  test('disabling an add-on asks first, and the status changes', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/addons')
    await page.getByRole('searchbox', { name: 'Search add-ons' }).fill('E-Signature')
    await page.getByRole('button', { name: 'Actions for E-Signature' }).click()
    await page.getByRole('menuitem', { name: 'Disable' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText('Disable E-Signature?')
    await confirm.getByRole('button', { name: 'Disable' }).click()
    await expect(page.getByRole('table', { name: 'Add-ons' }).getByText('Disabled')).toBeVisible()
  })

  test('an escalated ticket shows up on the Escalations page, linked to its ticket', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/support-tickets')
    await page.getByRole('searchbox', { name: 'Search tickets' }).fill('Facebook Ads')
    await page.getByRole('button', { name: 'Actions for support_ticket_010' }).click()
    await page.getByRole('menuitem', { name: 'Escalate' }).click()
    const dialog = page.getByRole('dialog', { name: 'Escalate ticket' })
    await dialog.getByLabel('Reason').fill('The provider connection needs the platform team')
    await dialog.getByRole('button', { name: 'Escalate' }).click()
    await expect(dialog).toBeHidden()
    await openLink(page, 'Support', 'Escalations')
    await page.waitForURL('**/super-admin/mortgage/escalations')
    await expect(
      page.getByText('The provider connection needs the platform team').filter({ visible: true }),
    ).toBeVisible()
  })

  test('the Consent Vault and the Audit Trail are read only', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/consent-vault')
    await page
      .getByRole('button', { name: /^Actions for consent_/ })
      .first()
      .click()
    await expect(page.getByRole('menuitem')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await page.goto('/super-admin/mortgage/audit-trail')
    await expect(page.getByRole('button', { name: /delete|edit/i })).toHaveCount(0)
  })

  test('System Health says its numbers are demo data, and Webhooks never send', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/system-health')
    await expect(page.getByText('Demo data')).toBeVisible()
    await page.goto('/super-admin/mortgage/webhooks')
    await expect(page.getByText(/Nothing is sent|nothing is sent/).first()).toBeVisible()
  })

  test('is still protected: a signed-out visitor is sent to log in', async ({ page }) => {
    for (const { slug } of PAGES.filter((p) => !p.only || p.only === 'mortgage')) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      await page.waitForURL('**/login**')
      expect(new URL(page.url()).searchParams.get('next')).toBe(`/super-admin/mortgage/${slug}`)
    }
  })
})

test.describe('responsive layout of the new pages', () => {
  test.setTimeout(400_000)
  for (const size of [
    { name: 'phone', width: 390, height: 844 },
    { name: 'tablet', width: 820, height: 1100 },
    { name: 'laptop', width: 1280, height: 800 },
  ]) {
    test(`no page scrolls sideways on a ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height })
      await signIn(page)
      for (const crm of ['mortgage', 'realtor'] as const) {
        for (const { slug } of forCrm(crm)) {
          await page.goto(`/super-admin/${crm}/${slug}`)
          await page.waitForLoadState('networkidle')
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
          expect(overflow, `${crm}/${slug} at ${size.width}px`).toBeLessThanOrEqual(0)
        }
      }
    })
  }
})
