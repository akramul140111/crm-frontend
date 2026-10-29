import { expect, test, type Page } from '@playwright/test'

type Crm = 'mortgage' | 'realtor'

/** The Super Admin keeps two Communication pages. The rest belong to the Team Admin / Tenant Admin panel. */
const PAGES = [
  { slug: 'team-inbox', link: 'Team Inbox', heading: 'Team Inbox' },
  { slug: 'communication-settings', link: 'Communication Settings', heading: 'Communication Settings' },
] as const

const REMOVED = [
  'sms-inbox',
  'email-inbox',
  'web-phone',
  'call-logs',
  'communication-templates',
  'follow-up-sequences',
  'drip-campaigns',
  'post-closing-follow-up',
  'delivery-logs',
  'conversation-timeline',
  'consent-management',
]

const CRM_LABEL: Record<Crm, string> = { mortgage: 'Mortgage CRM', realtor: 'Realtor CRM' }
const SECTION = 'Communication & Conversations'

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
  const section = sidebar(page).getByRole('button', { name: SECTION, exact: true })
  if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click()
  await sidebar(page).getByRole('link', { name: link, exact: true }).click()
}

test.describe('Communication & Conversations pages', () => {
  test.setTimeout(240_000)

  test('both pages open in both CRMs, with their title and the CRM, and no script errors', async ({
    page,
  }) => {
    const errors = watchErrors(page)
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      for (const { slug, heading } of PAGES) {
        await page.goto(`/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
        await expect(page.getByText(CRM_LABEL[crm]).first()).toBeVisible()
      }
    }
    expect(errors).toEqual([])
  })

  test('the section sits right after Pipeline Builder and has only Team Inbox and Communication Settings', async ({
    page,
  }) => {
    await signIn(page)
    const names = (await sidebar(page).locator('button[aria-expanded]').allInnerTexts()).map((s) => s.trim())
    const at = names.indexOf(SECTION)
    expect(names[at - 1]).toBe('Pipeline Builder')
    expect(names[at + 1]).toBe('Tenants')
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/dashboard`)
      for (const { slug, link, heading } of PAGES) {
        await openLink(page, link)
        await page.waitForURL(`**/super-admin/${crm}/${slug}`)
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      }
    }
    // Opened last, so the section is expanded: it lists exactly its two links.
    const section = sidebar(page).getByRole('button', { name: SECTION, exact: true })
    await expect(section).toHaveAttribute('aria-expanded', 'true')
    await expect(sidebar(page).getByRole('link', { name: 'SMS Inbox' })).toHaveCount(0)
    await expect(sidebar(page).getByRole('link', { name: 'Consent Management' })).toHaveCount(0)
  })

  test('the pages that moved to the Team Admin panel are no longer found', async ({ page }) => {
    await signIn(page)
    for (const slug of REMOVED) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      await expect(page.getByText('This page could not be found.'), slug).toBeVisible()
    }
  })

  test('the Team Inbox shows only the conversations of its own CRM, and a reply is simulated', async ({
    page,
  }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/team-inbox')
    const list = page.getByRole('list', { name: 'List of conversations' }).filter({ visible: true })
    await expect(list.getByText('Robert Kowalski', { exact: true })).toBeVisible()
    await expect(page.getByText('Fiona Walsh').filter({ visible: true })).toHaveCount(0)
    await list
      .getByRole('button', { name: /Aisha Rahman/ })
      .first()
      .click()
    await page.getByRole('textbox', { name: /reply/i }).fill('Thank you, we will confirm the closing time')
    await page.getByRole('button', { name: /^Send/ }).click()
    await expect(page.getByText('Simulated, not sent').first()).toBeVisible()

    await page.goto('/super-admin/realtor/team-inbox')
    const realtor = page.getByRole('list', { name: 'List of conversations' }).filter({ visible: true })
    await expect(realtor.getByText('Fiona Walsh').first()).toBeVisible()
    await expect(page.getByText('Aisha Rahman').filter({ visible: true })).toHaveCount(0)
  })

  test('Communication Settings validates, saves for one CRM only, and links to Call Routing', async ({
    page,
  }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/communication-settings')
    await page.getByRole('textbox', { name: 'From email' }).fill('nope')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByText('Enter a valid email address')).toBeVisible()
    await page.getByRole('textbox', { name: 'From email' }).fill('hello@mortgage.example.com')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByText(/Last saved/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Call Routing' }).first()).toHaveAttribute(
      'href',
      '/super-admin/mortgage/call-routing',
    )
    await page.goto('/super-admin/realtor/communication-settings')
    await expect(page.getByRole('textbox', { name: 'From email' })).toHaveValue(
      'hello@realtor.leadgenerator.example',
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

test.describe('responsive layout of the Communication & Conversations pages', () => {
  test.setTimeout(300_000)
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
