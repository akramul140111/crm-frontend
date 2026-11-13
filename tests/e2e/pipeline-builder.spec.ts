import { expect, test, type Page } from '@playwright/test'

type Crm = 'mortgage' | 'realtor'

const PAGES = [
  { slug: 'pipeline-templates', heading: 'Templates' },
  { slug: 'pipelines', heading: 'Pipelines' },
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

/** The big number of the visible stat card with this label. */
const statValue = async (page: Page, label: string) => {
  const card = page
    .locator('[data-slot="stat-card"]')
    .filter({ has: page.getByText(label, { exact: true }) })
    .filter({ visible: true })
  return (await card.locator('[data-slot="stat-value"]').innerText()).trim()
}

test.describe('Pipeline Builder pages', () => {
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
        await expect(page.getByText('Pipeline Builder').first()).toBeVisible()
        await expect(page.getByText('Coming soon')).toHaveCount(0)
      }
    }
    expect(errors).toEqual([])
  })

  test('the sidebar links go to the right pages and keep the CRM', async ({ page }) => {
    await signIn(page)
    for (const crm of ['mortgage', 'realtor'] as const) {
      await page.goto(`/super-admin/${crm}/dashboard`)
      const section = sidebar(page).getByRole('button', { name: 'Pipeline Builder', exact: true })
      if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click()
      await sidebar(page).getByRole('link', { name: 'Templates', exact: true }).click()
      await page.waitForURL(`**/super-admin/${crm}/pipeline-templates`)
      await expect(page.getByRole('heading', { level: 1, name: 'Templates' })).toBeVisible()
      await sidebar(page).getByRole('link', { name: 'Pipelines', exact: true }).click()
      await page.waitForURL(`**/super-admin/${crm}/pipelines`)
      await expect(page.getByRole('heading', { level: 1, name: 'Pipelines' })).toBeVisible()
    }
  })

  test('shows different templates and pipelines in the two CRMs', async ({ page }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/pipeline-templates')
    await expect(page.getByText('Summit Mortgage Standard (Reseller Template)')).toBeVisible()
    await expect(
      page.getByText('Realtor Buyer Default (System Template)').filter({ visible: true }),
    ).toHaveCount(0)
    const mortgageTemplates = await statValue(page, 'Total templates')
    await page.goto('/super-admin/realtor/pipeline-templates')
    await expect(page.getByText('Realtor Buyer Default (System Template)')).toBeVisible()
    await expect(page.getByText('Mortgage Default (System Template)').filter({ visible: true })).toHaveCount(
      0,
    )
    expect(await statValue(page, 'Total templates')).not.toEqual(mortgageTemplates)

    await page.goto('/super-admin/mortgage/pipelines')
    const mortgagePipelines = await statValue(page, 'Total pipelines')
    await expect(page.getByText('Showing 1 to 6 of 11 pipelines')).toBeVisible()
    await page.goto('/super-admin/realtor/pipelines')
    await expect(page.getByText('Showing 1 to 6 of 10 pipelines')).toBeVisible()
    expect(await statValue(page, 'Total pipelines')).not.toEqual(mortgagePipelines)
  })

  test('creates a template and a pipeline made from it, and the other CRM does not get them', async ({
    page,
  }) => {
    await signIn(page)
    await page.goto('/super-admin/mortgage/pipeline-templates')
    await page.getByRole('button', { name: 'New template' }).click()
    const form = page.getByRole('dialog', { name: 'New template' })
    await form.getByRole('button', { name: 'Add template' }).click()
    await expect(form.getByText('Enter a template name')).toBeVisible()
    await form.getByLabel('Template name').fill('Jumbo Purchase Template')
    await form.getByLabel('Description').fill('For jumbo purchase loans')
    await form.getByRole('button', { name: 'Add stage' }).click()
    await form.getByLabel('Stage 3 name').fill('Appraisal')
    await form.getByRole('button', { name: 'Move stage 3 up' }).click()
    await expect(form.getByLabel('Stage 2 name')).toHaveValue('Appraisal')
    await form.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Active', exact: true }).click()
    await form.getByRole('button', { name: 'Add template' }).click()
    await expect(form).toBeHidden()
    await expect(page.getByText('Showing 1 to 5 of 8 templates')).toBeVisible()
    expect(await statValue(page, 'Total templates')).toBe('8')

    // The new, active template is offered for a new pipeline of this CRM.
    await sidebar(page).getByRole('link', { name: 'Pipelines', exact: true }).click()
    await page.waitForURL('**/super-admin/mortgage/pipelines')
    await page.getByRole('button', { name: 'New pipeline' }).click()
    const pipelineForm = page.getByRole('dialog', { name: 'New pipeline' })
    await pipelineForm.getByLabel('Pipeline name').fill('Jumbo Loans')
    await pipelineForm.getByLabel('Description').fill('Jumbo loans of Riverbend')
    await pipelineForm.getByRole('combobox', { name: 'Customer' }).click()
    await page.getByRole('option', { name: 'Riverbend Home Lending' }).click()
    await pipelineForm.getByRole('combobox', { name: 'Template' }).click()
    await page.getByRole('option', { name: 'Jumbo Purchase Template' }).click()
    await expect(pipelineForm.getByLabel('Stage 3 name')).toHaveValue('Closed')
    await pipelineForm.getByRole('button', { name: 'Add pipeline' }).click()
    await expect(pipelineForm).toBeHidden()
    await page.getByRole('searchbox', { name: 'Search pipelines' }).fill('Jumbo Loans')
    await expect(page.getByRole('table', { name: 'Pipelines of the Mortgage CRM' })).toContainText(
      'Jumbo Loans',
    )

    // Switch to the Realtor CRM inside the app: it has neither the template nor the pipeline.
    await page.getByRole('button', { name: /Current CRM/ }).click()
    await page.getByRole('menuitemradio', { name: /Realtor CRM/ }).click()
    await page.waitForURL('**/super-admin/realtor/dashboard')
    const section = sidebar(page).getByRole('button', { name: 'Pipeline Builder', exact: true })
    if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click()
    await sidebar(page).getByRole('link', { name: 'Pipelines', exact: true }).click()
    await page.waitForURL('**/super-admin/realtor/pipelines')
    await expect(page.getByText('Showing 1 to 6 of 10 pipelines')).toBeVisible()
    await expect(page.getByRole('table', { name: 'Pipelines of the Realtor CRM' })).not.toContainText(
      'Jumbo Loans',
    )
    await sidebar(page).getByRole('link', { name: 'Templates', exact: true }).click()
    await page.waitForURL('**/super-admin/realtor/pipeline-templates')
    await expect(
      page.getByRole('table', { name: 'Pipeline templates of the Realtor CRM' }),
    ).not.toContainText('Jumbo Purchase Template')
  })

  test('is still protected: a signed-out visitor is sent to log in', async ({ page }) => {
    for (const { slug } of PAGES) {
      await page.goto(`/super-admin/mortgage/${slug}`)
      await page.waitForURL('**/login**')
      expect(new URL(page.url()).searchParams.get('next')).toBe(`/super-admin/mortgage/${slug}`)
    }
  })
})

test.describe('responsive layout of the Pipeline Builder pages', () => {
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
