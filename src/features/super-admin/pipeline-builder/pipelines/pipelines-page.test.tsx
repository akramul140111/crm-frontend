import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { PipelinesPage } from '@/features/super-admin/pipeline-builder/pipelines/pipelines-page'
import { summarizePipelines } from '@/features/super-admin/pipeline-builder/pipelines/pipelines'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmPipelineBuilderData } from '@/mocks/pipeline-builder/by-crm'
import { selectPipelines, selectTemplates } from '@/redux/pipeline-builder/pipeline-builder-slice'

const caption = (crm: CrmModule) => `Pipelines of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
type User = ReturnType<typeof userEvent.setup>
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<PipelinesPage crm={crm} />)
  return { user, ...view }
}
/** Narrows the table to what a search finds, so a pipeline is on the page whatever the order and page size. */
async function show(user: User, text: string) {
  const box = screen.getByRole('searchbox', { name: 'Search pipelines' })
  await user.clear(box)
  await user.type(box, text)
}
async function menu(user: User, name: string, item: string, search = name) {
  await show(user, search)
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const names = (crm: CrmModule) => {
  const table = screen.queryByRole('table', { name: caption(crm) })
  return table ? rows(caption(crm)).map((r) => r.querySelector('td button')?.textContent ?? '') : []
}
const optionsOf = async (user: User, dialog: HTMLElement, label: string) => {
  await user.click(within(dialog).getByRole('combobox', { name: label }))
  const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
  await user.keyboard('{Escape}')
  return options
}

describe('PipelinesPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Pipelines' })).toBeInTheDocument()
    expect(screen.getByText('Pipeline Builder')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s pipelines', (crm) => {
    setup(crm)
    const s = summarizePipelines(initialCrmPipelineBuilderData(crm).pipelines)
    expect(cardValue('Total pipelines')).toBe(String(s.total))
    expect(cardValue('Active pipelines')).toBe(String(s.active))
    expect(cardValue('Inactive pipelines')).toBe(String(s.inactive))
    expect(cardValue('Draft pipelines')).toBe(String(s.draft))
    expect(cardValue('Customers with pipelines')).toBe(String(s.customers))
    expect(s.active + s.inactive + s.draft).toBe(s.total)
  })

  it('has its own numbers for each CRM', () => {
    const { unmount } = setup('mortgage')
    expect(cardValue('Total pipelines')).toBe('11')
    expect(cardValue('Customers with pipelines')).toBe('5')
    unmount()
    setup('realtor')
    expect(cardValue('Total pipelines')).toBe('10')
    expect(cardValue('Customers with pipelines')).toBe('3')
  })

  it('shows Mortgage pipelines in the Mortgage CRM and never Realtor ones, and the other way round', async () => {
    const { user, unmount } = setup('mortgage')
    expect(screen.getByText('Showing 1 to 6 of 11 pipelines')).toBeInTheDocument()
    await show(user, 'buyer')
    expect(names('mortgage')).toEqual([])
    await show(user, 'refinance')
    expect(names('mortgage').length).toBeGreaterThan(0)
    unmount()
    const next = setup('realtor')
    expect(screen.getByText('Showing 1 to 6 of 10 pipelines')).toBeInTheDocument()
    await show(next.user, 'refinance')
    expect(names('realtor')).toEqual([])
    await show(next.user, 'buyer')
    expect(names('realtor').length).toBeGreaterThan(0)
  })

  it('pages through the pipelines', async () => {
    const { user } = setup()
    expect(rows(caption('mortgage'))).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 7 to 11 of 11 pipelines')).toBeInTheDocument()
  })

  describe('search, filters and sorting', () => {
    it('searches by name, customer, template and stage', async () => {
      const { user } = setup()
      await show(user, 'granite')
      expect(names('mortgage')).toEqual(['Purchase Pipeline'])
      await show(user, 'summit')
      expect(names('mortgage')).toEqual(['Purchase Pipeline (Summit Standard)'])
      await show(user, 'jumbo')
      expect(names('mortgage')).toEqual(['Jumbo Purchase Pipeline (Draft)'])
      await show(user, 'zzz-nothing')
      expect(screen.getByText('No pipelines match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 6 of 11 pipelines')).toBeInTheDocument()
    })

    it('filters by status, type, template and customer', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Pipeline status' }))
      await user.click(await screen.findByRole('option', { name: 'Draft' }))
      expect(names('mortgage')).toEqual(['Jumbo Purchase Pipeline (Draft)'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Pipeline type' }))
      await user.click(await screen.findByRole('option', { name: 'Refinance' }))
      expect(screen.getByText('Showing 1 to 3 of 3 pipelines')).toBeInTheDocument()

      await user.click(screen.getByRole('combobox', { name: 'Pipeline customer' }))
      await user.click(await screen.findByRole('option', { name: 'Riverbend Home Lending' }))
      expect(screen.getByText('Showing 1 to 2 of 2 pipelines')).toBeInTheDocument()

      await user.click(screen.getByRole('combobox', { name: 'Pipeline status' }))
      await user.click(await screen.findByRole('option', { name: 'Inactive' }))
      expect(names('mortgage')).toEqual(['Legacy Refinance Pipeline'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Pipeline template' }))
      await user.click(
        await screen.findByRole('option', { name: 'Summit Mortgage Standard (Reseller Template)' }),
      )
      expect(names('mortgage')).toEqual(['Purchase Pipeline (Summit Standard)'])
    })

    it('offers only the templates, types and customers of this CRM in the filters', async () => {
      const { user, unmount } = setup('mortgage')
      await user.click(screen.getByRole('combobox', { name: 'Pipeline template' }))
      const templates = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(templates).toContain('Mortgage Default (System Template)')
      expect(templates.some((t) => /Realtor|HarborView|Rental/.test(t ?? ''))).toBe(false)
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('combobox', { name: 'Pipeline type' }))
      expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
        'All types',
        'Purchase',
        'Refinance',
        'HELOC',
        'Commercial',
        'Custom',
      ])
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('combobox', { name: 'Pipeline customer' }))
      const customers = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(customers).toContain('BluePeak Mortgage Group')
      expect(customers).not.toContain('Keystone Realty Partners')
      unmount()

      const next = setup('realtor')
      await next.user.click(screen.getByRole('combobox', { name: 'Pipeline template' }))
      const realtor = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(realtor).toContain('Realtor Buyer Default (System Template)')
      expect(realtor.some((t) => /Mortgage/.test(t ?? ''))).toBe(false)
    })

    it('sorts by name and by the number of stages', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Pipeline/ }))
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
      await user.click(screen.getByRole('button', { name: /^Stages/ }))
      const counts = rows(caption('mortgage')).map((r) => Number(r.querySelectorAll('td')[4]?.textContent))
      expect(counts).toEqual([...counts].sort((a, b) => a - b))
    })
  })

  describe('details', () => {
    it('opens a pipeline with its facts and its stages as a flow', async () => {
      const { user } = setup()
      await show(user, 'Summit Standard')
      await user.click(screen.getByRole('button', { name: 'Purchase Pipeline (Summit Standard)' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('pipeline_011')).toBeInTheDocument()
      expect(within(sheet).getByText('Lakeshore Homes & Loans')).toBeInTheDocument()
      expect(within(sheet).getByText('Summit Mortgage Standard (Reseller Template)')).toBeInTheDocument()
      expect(within(sheet).getByText('Yes, by the reseller template')).toBeInTheDocument()
      const flow = within(sheet).getByRole('list', { name: 'Stages of Purchase Pipeline (Summit Standard)' })
      expect(
        within(flow)
          .getAllByRole('listitem')
          .filter((li) => li.matches('[data-slot="stage-flow-item"]')),
      ).toHaveLength(9)
      expect(within(flow).getByText('Clear to Close')).toBeInTheDocument()
    })

    it('shows the Realtor stages of a Realtor pipeline', async () => {
      const { user } = setup('realtor')
      await show(user, 'Rental')
      await user.click(screen.getByRole('button', { name: 'Rental & Lease (Custom)' }))
      const sheet = await screen.findByRole('dialog')
      const flow = within(sheet).getByRole('list', { name: 'Stages of Rental & Lease (Custom)' })
      expect(within(flow).getByText('Lease Signed')).toBeInTheDocument()
      expect(within(flow).queryByText('Underwriting')).not.toBeInTheDocument()
      expect(within(sheet).getByText('Keystone Realty Partners')).toBeInTheDocument()
    })
  })

  describe('creating a pipeline', () => {
    async function openForm(crm: CrmModule = 'mortgage') {
      const view = setup(crm)
      await view.user.click(screen.getByRole('button', { name: 'New pipeline' }))
      return { ...view, dialog: await screen.findByRole('dialog') }
    }
    async function choose(user: User, dialog: HTMLElement, field: string, option: string) {
      await user.click(within(dialog).getByRole('combobox', { name: field }))
      await user.click(await screen.findByRole('option', { name: option }))
    }

    it('shows what is missing, including the stages, and adds nothing', async () => {
      const { user, dialog, store } = await openForm()
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
      expect(await within(dialog).findByText('Enter a pipeline name')).toBeInTheDocument()
      expect(within(dialog).getByText('Describe the pipeline')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a customer')).toBeInTheDocument()
      expect(within(dialog).getByText('Choose a template')).toBeInTheDocument()
      expect(within(dialog).getByText('Add at least 2 stages')).toBeInTheDocument()
      expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('offers the active templates and the customers of this CRM only', async () => {
      const { user, dialog } = await openForm()
      expect(await optionsOf(user, dialog, 'Template')).toEqual([
        'Mortgage Default (System Template)',
        'Mortgage Refinance Default (System Template)',
        'Mortgage HELOC Default (System Template)',
        'Mortgage Commercial Default (System Template)',
        'Summit Mortgage Standard (Reseller Template)',
      ])
      const customers = await optionsOf(user, dialog, 'Customer')
      expect(customers).toContain('BluePeak Mortgage Group')
      expect(customers).toContain('Lakeshore Homes & Loans')
      expect(customers).not.toContain('Keystone Realty Partners')
      expect(customers).not.toContain('Cedar Grove Realty')
    })

    it('offers the Realtor CRM its own templates and customers, never the Mortgage ones', async () => {
      const { user, dialog } = await openForm('realtor')
      const templates = await optionsOf(user, dialog, 'Template')
      expect(templates).toEqual([
        'Realtor Buyer Default (System Template)',
        'Realtor Seller/Listing Default (System Template)',
        'Rental & Lease (Custom Template)',
        'HarborView Buyer Standard (Reseller Template)',
      ])
      const customers = await optionsOf(user, dialog, 'Customer')
      expect(customers).toContain('Keystone Realty Partners')
      expect(customers).not.toContain('BluePeak Mortgage Group')
      expect(await optionsOf(user, dialog, 'Type')).toEqual(['Buyer', 'Seller / Listing', 'Custom'])
    })

    it('copies the stages and the type of the template into the form', async () => {
      const { user, dialog } = await openForm()
      expect(within(dialog).queryByLabelText('Stage 1 name')).not.toBeInTheDocument()
      await choose(user, dialog, 'Template', 'Mortgage Refinance Default (System Template)')
      expect(await within(dialog).findByLabelText('Stage 9 name')).toHaveValue('Post-Close Nurture')
      expect(within(dialog).getByLabelText('Stage 5 name')).toHaveValue('Underwriting')
      expect(within(dialog).getByLabelText('Stage 3 required fields')).toHaveValue(
        'loanAmount, propertyValue, occupancy',
      )
      expect(within(dialog).getByRole('combobox', { name: 'Type' })).toHaveTextContent('Refinance')
    })

    it('adds a pipeline of the template’s CRM for a customer, with stages of its own', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'Purchase Pipeline')
      await user.type(within(dialog).getByLabelText('Description'), 'Purchases of Riverbend')
      await choose(user, dialog, 'Customer', 'Riverbend Home Lending')
      await choose(user, dialog, 'Template', 'Mortgage Default (System Template)')
      await within(dialog).findByLabelText('Stage 9 name')
      await user.click(within(dialog).getByRole('button', { name: 'Remove stage 9' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add stage' }))
      await user.type(within(dialog).getByLabelText('Stage 9 name'), 'Funding')
      await choose(user, dialog, 'Status', 'Active')
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const added = selectPipelines(store.getState(), 'mortgage').at(-1)!
      expect(added).toMatchObject({
        id: 'pb_pipe_m_1',
        crm: 'mortgage',
        tenantId: 'tenant_003',
        name: 'Purchase Pipeline',
        templateId: 'pipeline_001',
        pipelineType: 'PURCHASE',
        status: 'ACTIVE',
        version: 1,
        isLocked: false,
      })
      expect(added.stages).toHaveLength(9)
      expect(added.stages.at(-1)?.name).toBe('Funding')
      const template = selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pipeline_001')!
      expect(added.stages.some((s) => template.stages.some((t) => t.id === s.id))).toBe(false)
      expect(new Set(added.stages.map((s) => s.id)).size).toBe(9)
      // The template itself is untouched.
      expect(template.stages.at(-1)?.name).toBe('Post-Close Nurture')
      expect(selectPipelines(store.getState(), 'realtor')).toHaveLength(10)
      expect(cardValue('Total pipelines')).toBe('12')
      expect(cardValue('Active pipelines')).toBe('10')
    })

    it('locks a pipeline made from a locked reseller template', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'Summit Purchase')
      await user.type(within(dialog).getByLabelText('Description'), 'From Summit')
      await choose(user, dialog, 'Customer', 'Pinnacle Mortgage Advisors')
      await choose(user, dialog, 'Template', 'Summit Mortgage Standard (Reseller Template)')
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
      await waitFor(() => expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(12))
      expect(selectPipelines(store.getState(), 'mortgage').at(-1)).toMatchObject({
        templateId: 'pipeline_004',
        isLocked: true,
      })
    })

    it('refuses a name the customer already has, but allows it for another customer', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'purchase pipeline')
      await user.type(within(dialog).getByLabelText('Description'), 'Duplicate')
      await choose(user, dialog, 'Customer', 'BluePeak Mortgage Group')
      await choose(user, dialog, 'Template', 'Mortgage Default (System Template)')
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
      expect(
        await within(dialog).findByText('This customer already has a pipeline with this name'),
      ).toBeInTheDocument()
      expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(11)
      await choose(user, dialog, 'Customer', 'Riverbend Home Lending')
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
      await waitFor(() => expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(12))
    })

    it('checks the stages that came from the template', async () => {
      const { user, dialog } = await openForm()
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'Odd')
      await user.type(within(dialog).getByLabelText('Description'), 'Odd')
      await choose(user, dialog, 'Customer', 'Riverbend Home Lending')
      await choose(user, dialog, 'Template', 'Mortgage Default (System Template)')
      await user.clear(await within(dialog).findByLabelText('Stage 2 name'))
      await user.type(within(dialog).getByLabelText('Stage 2 name'), 'New Lead')
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
      expect(await within(dialog).findByText('Another stage has this name')).toBeInTheDocument()
    })

    it('adds a Realtor pipeline to the Realtor CRM only', async () => {
      const { user, dialog, store } = await openForm('realtor')
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'Buyer Pipeline')
      await user.type(within(dialog).getByLabelText('Description'), 'Buyers')
      await choose(user, dialog, 'Customer', 'Lakeshore Homes & Loans')
      await choose(user, dialog, 'Template', 'Realtor Buyer Default (System Template)')
      await within(dialog).findByLabelText('Stage 7 name')
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
      // Lakeshore already has a "Buyer Pipeline" in the Realtor CRM.
      expect(
        await within(dialog).findByText('This customer already has a pipeline with this name'),
      ).toBeInTheDocument()
      await user.clear(within(dialog).getByLabelText('Pipeline name'))
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'Referral Buyers')
      await user.click(within(dialog).getByRole('button', { name: 'Add pipeline' }))
      await waitFor(() => expect(selectPipelines(store.getState(), 'realtor')).toHaveLength(11))
      expect(selectPipelines(store.getState(), 'realtor').at(-1)).toMatchObject({
        id: 'pb_pipe_r_1',
        crm: 'realtor',
        templateId: 'pipeline_002',
        pipelineType: 'BUYER',
      })
      expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(11)
    })

    it('adds nothing when cancelled', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'Half typed')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(11)
    })
  })

  describe('editing a pipeline and its stages', () => {
    it('keeps the customer and the template fixed, and shows the stages', async () => {
      const { user } = setup()
      await menu(user, 'Commercial Pipeline', 'Edit pipeline')
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('combobox', { name: 'Customer' })).toBeDisabled()
      expect(within(dialog).getByRole('combobox', { name: 'Template' })).toBeDisabled()
      expect(within(dialog).getByRole('combobox', { name: 'Template' })).toHaveTextContent(
        'Mortgage Commercial Default (System Template)',
      )
      expect(within(dialog).getByLabelText('Stage 9 name')).toHaveValue('Post-Close Nurture')
    })

    it('adds, edits, moves and removes stages, keeps the ids of the stages that stay, and bumps the version', async () => {
      const { user, store } = setup()
      await menu(user, 'Commercial Pipeline', 'Edit pipeline')
      const dialog = await screen.findByRole('dialog')
      const before = selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pipeline_008')!
      await user.clear(within(dialog).getByLabelText('Pipeline name'))
      await user.type(within(dialog).getByLabelText('Pipeline name'), 'Commercial Loans')
      // Remove "Processing" (stage 4), move "Underwriting" (now 4) up, rename stage 1, add a last stage.
      await user.click(within(dialog).getByRole('button', { name: 'Remove stage 4' }))
      expect(within(dialog).getByLabelText('Stage 4 name')).toHaveValue('Underwriting')
      await user.click(within(dialog).getByRole('button', { name: 'Move stage 4 up' }))
      expect(within(dialog).getByLabelText('Stage 3 name')).toHaveValue('Underwriting')
      expect(within(dialog).getByLabelText('Stage 4 name')).toHaveValue('Application')
      await user.clear(within(dialog).getByLabelText('Stage 1 name'))
      await user.type(within(dialog).getByLabelText('Stage 1 name'), 'Inquiry')
      await user.click(within(dialog).getByRole('button', { name: 'Add stage' }))
      await user.type(within(dialog).getByLabelText('Stage 9 name'), 'Servicing')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const saved = selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pipeline_008')!
      expect(saved).toMatchObject({ name: 'Commercial Loans', version: before.version + 1 })
      expect(saved.stages.map((s) => s.name)).toEqual([
        'Inquiry',
        'Pre-Qualification',
        'Underwriting',
        'Application',
        'Conditional Approval',
        'Clear to Close',
        'Closed',
        'Post-Close Nurture',
        'Servicing',
      ])
      const idOf = (name: string) => before.stages.find((s) => s.name === name)?.id
      expect(saved.stages[2].id).toBe(idOf('Underwriting'))
      expect(saved.stages[3].id).toBe(idOf('Application'))
      expect(saved.stages[0].id).toBe(idOf('New Lead'))
      expect(saved.stages.some((s) => s.id === idOf('Processing'))).toBe(false)
      expect(new Set(saved.stages.map((s) => s.id)).size).toBe(9)
      // The template and the other pipelines are unchanged.
      expect(
        selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pb_tpl_m_commercial')?.stages,
      ).toHaveLength(9)
      expect(
        selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pipeline_005')?.stages,
      ).toHaveLength(9)
    })

    it('keeps the stages in the new order when moved down, and cannot move the first up or the last down', async () => {
      const { user } = setup()
      await menu(user, 'Commercial Pipeline', 'Edit pipeline')
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('button', { name: 'Move stage 1 up' })).toBeDisabled()
      expect(within(dialog).getByRole('button', { name: 'Move stage 9 down' })).toBeDisabled()
      await user.click(within(dialog).getByRole('button', { name: 'Move stage 1 down' }))
      expect(within(dialog).getByLabelText('Stage 1 name')).toHaveValue('Pre-Qualification')
      expect(within(dialog).getByLabelText('Stage 2 name')).toHaveValue('New Lead')
    })

    it('refuses to remove the stages below two', async () => {
      const { user, store } = setup()
      await menu(user, 'Commercial Pipeline', 'Edit pipeline')
      const dialog = await screen.findByRole('dialog')
      for (let n = 9; n > 1; n -= 1) {
        await user.click(within(dialog).getByRole('button', { name: `Remove stage ${n}` }))
      }
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(await within(dialog).findByText('Add at least 2 stages')).toBeInTheDocument()
      expect(
        selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pipeline_008')?.stages,
      ).toHaveLength(9)
    })

    it('stops adding stages at the limit', async () => {
      const { user } = setup()
      await menu(user, 'Commercial Pipeline', 'Edit pipeline')
      const dialog = await screen.findByRole('dialog')
      for (let n = 9; n < 20; n += 1)
        await user.click(within(dialog).getByRole('button', { name: 'Add stage' }))
      expect(within(dialog).getByRole('button', { name: 'Add stage' })).toBeDisabled()
      expect(within(dialog).getByText('The most stages is 20.')).toBeInTheDocument()
    })

    it('opens the edit form from the details panel, and does not keep edits when cancelled', async () => {
      const { user, store } = setup()
      await show(user, 'Commercial Pipeline')
      await user.click(screen.getByRole('button', { name: 'Commercial Pipeline' }))
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Edit pipeline' }),
      )
      const dialog = await screen.findByRole('heading', { name: 'Edit Commercial Pipeline' })
      expect(dialog).toBeInTheDocument()
      const form = screen.getByRole('form', { name: 'Pipeline' })
      await user.clear(within(form).getByLabelText('Pipeline name'))
      await user.type(within(form).getByLabelText('Pipeline name'), 'Unsaved')
      await user.click(within(form).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('form', { name: 'Pipeline' })).not.toBeInTheDocument())
      expect(selectPipelines(store.getState(), 'mortgage').some((p) => p.name === 'Unsaved')).toBe(false)
    })
  })

  describe('duplicating, activating, deactivating and deleting', () => {
    it('duplicates a pipeline as a draft with its own ids, in this CRM only', async () => {
      const { user, store } = setup()
      await menu(user, 'Commercial Pipeline', 'Duplicate pipeline')
      const copy = selectPipelines(store.getState(), 'mortgage').at(-1)!
      expect(copy).toMatchObject({
        id: 'pb_pipe_m_1',
        name: 'Commercial Pipeline (copy)',
        status: 'DRAFT',
        version: 1,
        tenantId: 'tenant_001',
        templateId: 'pb_tpl_m_commercial',
        isLocked: false,
      })
      const original = selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pipeline_008')!
      expect(copy.stages.map((s) => s.name)).toEqual(original.stages.map((s) => s.name))
      expect(copy.stages.some((s) => original.stages.some((o) => o.id === s.id))).toBe(false)
      expect(selectPipelines(store.getState(), 'realtor')).toHaveLength(10)
      expect(cardValue('Draft pipelines')).toBe('2')
      await menu(user, 'Commercial Pipeline', 'Duplicate pipeline')
      expect(selectPipelines(store.getState(), 'mortgage').at(-1)?.name).toBe('Commercial Pipeline (copy 2)')
    })

    it('activates a draft and an inactive pipeline at once', async () => {
      const { user, store } = setup()
      await menu(user, 'Jumbo Purchase Pipeline (Draft)', 'Activate pipeline')
      expect(
        selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pb_pipe_m_jumbo')?.status,
      ).toBe('ACTIVE')
      await menu(user, 'Legacy Refinance Pipeline', 'Reactivate pipeline')
      expect(
        selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pb_pipe_m_legacy')?.status,
      ).toBe('ACTIVE')
      expect(cardValue('Active pipelines')).toBe('11')
      expect(cardValue('Inactive pipelines')).toBe('0')
      expect(cardValue('Draft pipelines')).toBe('0')
    })

    it('asks before deactivating, and does nothing when cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Commercial Pipeline', 'Deactivate pipeline')
      const confirm = await screen.findByRole('alertdialog')
      expect(
        within(confirm).getByText(/BluePeak Mortgage Group will be switched off|BluePeak Mortgage Group/),
      ).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pipeline_008')?.status).toBe(
        'ACTIVE',
      )
      await menu(user, 'Commercial Pipeline', 'Deactivate pipeline')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate pipeline' }),
      )
      await waitFor(() =>
        expect(
          selectPipelines(store.getState(), 'mortgage').find((p) => p.id === 'pipeline_008')?.status,
        ).toBe('INACTIVE'),
      )
      expect(cardValue('Inactive pipelines')).toBe('2')
    })

    it('asks before deleting, deletes only on confirmation, and leaves the template and the other CRM alone', async () => {
      const { user, store } = setup()
      await menu(user, 'Commercial Pipeline', 'Delete pipeline')
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/and its 9 stages will be deleted/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(11)

      await menu(user, 'Commercial Pipeline', 'Delete pipeline')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete pipeline' }),
      )
      await waitFor(() => expect(selectPipelines(store.getState(), 'mortgage')).toHaveLength(10))
      expect(cardValue('Total pipelines')).toBe('10')
      expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(7)
      expect(selectPipelines(store.getState(), 'realtor')).toEqual(
        initialCrmPipelineBuilderData('realtor').pipelines,
      )
    })

    it('shows an empty state when every match is deleted', async () => {
      const { user } = setup()
      await show(user, 'Jumbo')
      await user.click(screen.getByRole('button', { name: 'Actions for Jumbo Purchase Pipeline (Draft)' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete pipeline' }))
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete pipeline' }),
      )
      expect(await screen.findByText('No pipelines match')).toBeInTheDocument()
    })
  })
})
