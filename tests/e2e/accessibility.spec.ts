import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'Demo@CRM2026!'

test('login is keyboard usable and has no automated WCAG AA violations', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible()

  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toBeVisible()

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(results.violations).toEqual([])
})

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
}

/** Pages of the Team Admin that are laid out differently from each other: lists, cards, charts and the detail pages. */
const PAGES = {
  mortgage: {
    email: 'emily.carter@bluepeak.example.com',
    paths: [
      'dashboard',
      'leads',
      'tasks',
      'task-reports',
      'invoices',
      'audit-logs',
      'pipelines',
      'pipelines/pipeline_005',
      'referral-partners/partner_002',
      'lenders/lender_003',
      'loan-files',
      'campaigns/mtg_cmp_01',
      'campaigns/mtg_cmp_01?tab=results',
      'campaigns/mtg_cmp_02?tab=steps',
      'consent-dnc',
      'consent-dnc/sms',
      'consent-dnc/voicemail',
      'consent-dnc?view=vault',
      'attendance',
      'leave-holidays',
      'leave-holidays?view=balances',
      'plan-seats-modules?tab=modules',
      'plan-seats-modules?tab=modules&group=request',
      'plan-seats-modules/modules/module_ai_drafting',
      'plan-seats-modules/modules/module_marketing_tools',
    ],
  },
  realtor: {
    email: 'rachel.donovan@keystonerealty.example.com',
    paths: [
      'dashboard',
      'leads',
      'task-reports',
      'listings-transactions',
      'listings-transactions/listings/listing_001',
      'referral-partners/partner_005',
      'campaigns/rlt_cmp_01',
      'consent-dnc',
      'consent-dnc/email',
      'consent-dnc?view=vault',
      'attendance',
      'leave-holidays',
      'plan-seats-modules?tab=modules',
      'plan-seats-modules/modules/module_realtor_crm',
    ],
  },
} as const

for (const [crm, { email, paths }] of Object.entries(PAGES)) {
  test(`the ${crm} Team Admin pages have no automated WCAG AA violations`, async ({ page }) => {
    // Each page is scanned with axe, so a long list of pages needs more than the default 30 seconds.
    test.setTimeout(120_000)
    await signIn(page, email)
    await page.waitForURL(`**/team-admin/${crm}/dashboard`)
    for (const path of paths) {
      await page.goto(`/team-admin/${crm}/${path}`)
      await expect(page.locator('main h1').first()).toBeVisible()
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      expect(
        results.violations.map((v) => `${path}: ${v.id} (${v.nodes.length})`),
        path,
      ).toEqual([])
    }
  })
}

test('the grouped Tasks view, with its statuses on the left, has no automated WCAG AA violations', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await signIn(page, PAGES.mortgage.email)
  await page.waitForURL('**/team-admin/mortgage/dashboard')
  await page.goto('/team-admin/mortgage/tasks')
  await page.getByRole('button', { name: 'Grouped' }).click()
  await expect(page.getByRole('navigation', { name: 'Task groups' })).toBeVisible()
  // The pointer is still over the button that was clicked, and the shared primary button is lighter under it: scan the page at rest.
  await page.mouse.move(0, 0)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(results.violations.map((v) => `${v.id} (${v.nodes.length})`)).toEqual([])
})
