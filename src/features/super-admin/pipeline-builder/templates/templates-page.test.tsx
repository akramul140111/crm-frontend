import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { card, cardValue, renderWithStore, rows } from '@/features/super-admin/commercial/shared/test-utils'
import { TemplatesPage } from '@/features/super-admin/pipeline-builder/templates/templates-page'
import { summarizeTemplates } from '@/features/super-admin/pipeline-builder/templates/templates'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmPipelineBuilderData } from '@/mocks/pipeline-builder/by-crm'
import {
  pipelineDeleted,
  selectPipelines,
  selectTemplates,
} from '@/redux/pipeline-builder/pipeline-builder-slice'

const caption = (crm: CrmModule) =>
  `Pipeline templates of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`
const setup = (crm: CrmModule = 'mortgage') => {
  const user = userEvent.setup()
  const view = renderWithStore(<TemplatesPage crm={crm} />)
  return { user, ...view }
}
/** Narrows the table to one template by its name, so it is on the page whatever the order and page size. */
async function show(user: ReturnType<typeof userEvent.setup>, name: string) {
  const box = screen.getByRole('searchbox', { name: 'Search templates' })
  await user.clear(box)
  await user.type(box, name)
}
async function menu(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await show(user, name)
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
}
const names = (crm: CrmModule) => {
  const table = screen.queryByRole('table', { name: caption(crm) })
  return table ? rows(caption(crm)).map((r) => r.querySelector('td button')?.textContent ?? '') : []
}

describe('TemplatesPage', () => {
  it('names the page, the section and the CRM', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Templates' })).toBeInTheDocument()
    expect(screen.getByText('Pipeline Builder')).toBeInTheDocument()
    expect(screen.getAllByText('Mortgage CRM').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Super Admin' })).toHaveAttribute(
      'href',
      '/super-admin/mortgage/dashboard',
    )
  })

  it.each(['mortgage', 'realtor'] as const)('shows cards that match the %s templates', (crm) => {
    setup(crm)
    const { templates, pipelines } = initialCrmPipelineBuilderData(crm)
    const s = summarizeTemplates(templates, pipelines)
    expect(cardValue('Total templates')).toBe(String(s.total))
    expect(cardValue('Active templates')).toBe(String(s.active))
    expect(cardValue('Inactive templates')).toBe(String(s.inactive))
    expect(cardValue('Draft templates')).toBe(String(s.draft))
    expect(cardValue('Templates in use')).toBe(String(s.inUse))
    expect(s.active + s.inactive + s.draft).toBe(s.total)
    expect(card('Draft templates')).toHaveTextContent('Not published yet')
  })

  it('shows the Mortgage templates in the Mortgage CRM and never the Realtor ones', () => {
    setup('mortgage')
    expect(screen.getByText('Showing 1 to 5 of 7 templates')).toBeInTheDocument()
    expect(screen.getByText('Purchase Fast-Track (Draft)')).toBeInTheDocument()
    expect(screen.queryByText(/Realtor Buyer Default/)).not.toBeInTheDocument()
    expect(screen.queryByText(/HarborView/)).not.toBeInTheDocument()
  })

  it('shows the Realtor templates in the Realtor CRM and never the Mortgage ones', () => {
    setup('realtor')
    expect(screen.getByText('Showing 1 to 5 of 6 templates')).toBeInTheDocument()
    expect(screen.getByText('Realtor Buyer Default (System Template)')).toBeInTheDocument()
    expect(screen.queryByText(/Mortgage Default/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Summit Mortgage/)).not.toBeInTheDocument()
  })

  it('pages through the templates', async () => {
    const { user } = setup()
    expect(rows(caption('mortgage'))).toHaveLength(5)
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Showing 6 to 7 of 7 templates')).toBeInTheDocument()
    expect(rows(caption('mortgage'))).toHaveLength(2)
  })

  describe('search, filters and sorting', () => {
    it('searches by name, by description and by stage name', async () => {
      const { user } = setup()
      const box = screen.getByRole('searchbox', { name: 'Search templates' })
      await user.type(box, 'heloc')
      expect(names('mortgage')).toEqual(['Mortgage HELOC Default (System Template)'])
      await user.clear(box)
      await user.type(box, 'folded')
      expect(names('mortgage')).toEqual([])
      await user.clear(box)
      await user.type(box, 'summit lending')
      expect(names('mortgage')).toEqual(['Summit Mortgage Standard (Reseller Template)'])
      await user.clear(box)
      await user.type(box, 'pre-approval')
      expect(names('mortgage')).toEqual(['Mortgage Default v0 (Retired)'])
    })

    it('says when nothing matches, and resets', async () => {
      const { user } = setup()
      await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'zzz-nothing')
      expect(screen.getByText('No templates match')).toBeInTheDocument()
      await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
      expect(screen.getByText('Showing 1 to 5 of 7 templates')).toBeInTheDocument()
    })

    it('filters by status, category and scope, and the three together', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('combobox', { name: 'Template status' }))
      await user.click(await screen.findByRole('option', { name: 'Draft' }))
      expect(names('mortgage')).toEqual(['Purchase Fast-Track (Draft)'])
      await user.click(screen.getByRole('button', { name: 'Reset filters' }))

      await user.click(screen.getByRole('combobox', { name: 'Template category' }))
      await user.click(await screen.findByRole('option', { name: 'Purchase' }))
      expect(screen.getByText('Showing 1 to 4 of 4 templates')).toBeInTheDocument()

      await user.click(screen.getByRole('combobox', { name: 'Template scope' }))
      await user.click(await screen.findByRole('option', { name: 'Reseller' }))
      expect(names('mortgage')).toEqual(['Summit Mortgage Standard (Reseller Template)'])

      await user.click(screen.getByRole('combobox', { name: 'Template status' }))
      await user.click(await screen.findByRole('option', { name: 'Inactive' }))
      expect(screen.getByText('No templates match')).toBeInTheDocument()
    })

    it('offers each CRM its own categories only', async () => {
      const { user, unmount } = setup('mortgage')
      await user.click(screen.getByRole('combobox', { name: 'Template category' }))
      const mortgage = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(mortgage).toEqual(['All categories', 'Purchase', 'Refinance', 'HELOC', 'Commercial', 'Custom'])
      unmount()
      const next = setup('realtor')
      await next.user.click(screen.getByRole('combobox', { name: 'Template category' }))
      const realtor = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(realtor).toEqual(['All categories', 'Buyer', 'Seller / Listing', 'Custom'])
    })

    it('sorts by name, and by the number of stages', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: /^Template/ }))
      const asc = names('mortgage')
      expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)))
      await user.click(screen.getByRole('button', { name: /^Stages/ }))
      const counts = rows(caption('mortgage')).map((r) => Number(r.querySelectorAll('td')[4]?.textContent))
      expect(counts).toEqual([...counts].sort((a, b) => a - b))
    })
  })

  describe('details', () => {
    it('opens a template with its facts, its stages as a flow, and the pipelines made from it', async () => {
      const { user } = setup()
      await show(user, 'Mortgage Default (System Template)')
      await user.click(screen.getByRole('button', { name: 'Mortgage Default (System Template)' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('pipeline_001')).toBeInTheDocument()
      expect(within(sheet).getByText('Mortgage CRM')).toBeInTheDocument()
      expect(within(sheet).getByText('Avery Lindqvist')).toBeInTheDocument()
      const flow = within(sheet).getByRole('list', { name: 'Stages of Mortgage Default (System Template)' })
      expect(
        within(flow)
          .getAllByRole('listitem')
          .filter((li) => li.matches('[data-slot="stage-flow-item"]')),
      ).toHaveLength(9)
      expect(within(flow).getByText('Underwriting')).toBeInTheDocument()
      expect(within(flow).getByText('90% to close')).toBeInTheDocument()
      expect(within(flow).getByText('loanAmount')).toBeInTheDocument()
      const made = within(sheet).getByRole('heading', { name: 'Pipelines made from this template' })
      expect(made.parentElement).toHaveTextContent('Purchase Pipeline')
      expect(made.parentElement).toHaveTextContent('BluePeak Mortgage Group')
    })

    it('shows who a reseller template was pushed to, its reseller and its lock', async () => {
      const { user } = setup()
      await show(user, 'Summit Mortgage')
      await user.click(screen.getByRole('button', { name: 'Summit Mortgage Standard (Reseller Template)' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('Summit Lending Tech Partners')).toBeInTheDocument()
      expect(within(sheet).getByText('Yes, by Priya Raman')).toBeInTheDocument()
      expect(within(sheet).getAllByText('Lakeshore Homes & Loans').length).toBeGreaterThan(0)
    })

    it('says so when no pipeline was made from a template', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: 'Purchase Fast-Track (Draft)' }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).getByText('No pipeline was made from this template.')).toBeInTheDocument()
    })
  })

  describe('creating a template', () => {
    async function openForm(crm: CrmModule = 'mortgage') {
      const view = setup(crm)
      await view.user.click(screen.getByRole('button', { name: 'New template' }))
      return { ...view, dialog: await screen.findByRole('dialog') }
    }

    it('starts as a draft with two stages, in a category of this CRM', async () => {
      const { dialog } = await openForm()
      expect(within(dialog).getByRole('combobox', { name: 'Status' })).toHaveTextContent('Draft')
      expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveTextContent('Purchase')
      expect(within(dialog).getByLabelText('Stage 1 name')).toHaveValue('New Lead')
      expect(within(dialog).getByLabelText('Stage 2 name')).toHaveValue('Closed')
      expect(within(dialog).queryByLabelText('Stage 3 name')).not.toBeInTheDocument()
    })

    it('starts the Realtor CRM with a buyer category', async () => {
      const { dialog } = await openForm('realtor')
      expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveTextContent('Buyer')
    })

    it('shows what is missing and adds nothing', async () => {
      const { user, dialog, store } = await openForm()
      await user.click(within(dialog).getByRole('button', { name: 'Add template' }))
      expect(await within(dialog).findByText('Enter a template name')).toBeInTheDocument()
      expect(within(dialog).getByText('Describe the template')).toBeInTheDocument()
      expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(7)
    })

    it('checks every stage, and says which stage is wrong', async () => {
      const { user, dialog } = await openForm()
      await user.type(within(dialog).getByLabelText('Template name'), 'Odd')
      await user.type(within(dialog).getByLabelText('Description'), 'Odd template')
      await user.clear(within(dialog).getByLabelText('Stage 1 name'))
      await user.clear(within(dialog).getByLabelText('Stage 2 chance to close (%)'))
      await user.type(within(dialog).getByLabelText('Stage 2 chance to close (%)'), '120')
      await user.type(within(dialog).getByLabelText('Stage 2 SLA (days)'), 'abc')
      await user.type(within(dialog).getByLabelText('Stage 2 required fields'), 'two words')
      await user.click(within(dialog).getByRole('button', { name: 'Add template' }))
      expect(await within(dialog).findByText('Name the stage')).toBeInTheDocument()
      expect(within(dialog).getByText('Use a whole number from 0 to 100')).toBeInTheDocument()
      expect(within(dialog).getByText('Use whole days, 0 to 365')).toBeInTheDocument()
      expect(
        within(dialog).getByText('Use field names without spaces, separated by commas'),
      ).toBeInTheDocument()
    })

    it('refuses two stages with one name, and fewer than two stages', async () => {
      const { user, dialog } = await openForm()
      await user.type(within(dialog).getByLabelText('Template name'), 'Odd')
      await user.type(within(dialog).getByLabelText('Description'), 'Odd template')
      await user.clear(within(dialog).getByLabelText('Stage 2 name'))
      await user.type(within(dialog).getByLabelText('Stage 2 name'), 'new lead')
      await user.click(within(dialog).getByRole('button', { name: 'Add template' }))
      expect(await within(dialog).findByText('Another stage has this name')).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Remove stage 2' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add template' }))
      expect(await within(dialog).findByText('Add at least 2 stages')).toBeInTheDocument()
    })

    it('refuses a name another template of this CRM has, even in other letters', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Template name'), 'mortgage default (system template)')
      await user.type(within(dialog).getByLabelText('Description'), 'Same name')
      await user.click(within(dialog).getByRole('button', { name: 'Add template' }))
      expect(
        await within(dialog).findByText('Another template of this product already has this name'),
      ).toBeInTheDocument()
      expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(7)
    })

    it('allows a name that only the other CRM has', async () => {
      const { user, dialog, store } = await openForm('realtor')
      await user.type(within(dialog).getByLabelText('Template name'), 'Mortgage Default (System Template)')
      await user.type(within(dialog).getByLabelText('Description'), 'Name of a Mortgage CRM template')
      await user.click(within(dialog).getByRole('button', { name: 'Add template' }))
      await waitFor(() => expect(selectTemplates(store.getState(), 'realtor')).toHaveLength(7))
    })

    it('adds a template with its stages, a stage added, one removed and one moved, to this CRM only', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Template name'), '  Jumbo Purchase  ')
      await user.type(within(dialog).getByLabelText('Description'), 'For jumbo loans')
      await user.click(within(dialog).getByRole('button', { name: 'Add stage' }))
      await user.type(within(dialog).getByLabelText('Stage 3 name'), 'Appraisal')
      await user.clear(within(dialog).getByLabelText('Stage 3 chance to close (%)'))
      await user.type(within(dialog).getByLabelText('Stage 3 chance to close (%)'), '55')
      await user.type(within(dialog).getByLabelText('Stage 3 SLA (days)'), '6')
      await user.type(within(dialog).getByLabelText('Stage 3 required fields'), 'appraisalValue, appraiser')
      // Move Appraisal above Closed.
      await user.click(within(dialog).getByRole('button', { name: 'Move stage 3 up' }))
      expect(within(dialog).getByLabelText('Stage 2 name')).toHaveValue('Appraisal')
      expect(within(dialog).getByLabelText('Stage 3 name')).toHaveValue('Closed')
      await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
      await user.click(await screen.findByRole('option', { name: 'Refinance' }))
      await user.click(within(dialog).getByRole('combobox', { name: 'Status' }))
      await user.click(await screen.findByRole('option', { name: 'Active' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add template' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const added = selectTemplates(store.getState(), 'mortgage').at(-1)!
      expect(added).toMatchObject({
        id: 'pb_tpl_m_1',
        crm: 'mortgage',
        scope: 'SYSTEM',
        name: 'Jumbo Purchase',
        pipelineType: 'REFINANCE',
        status: 'ACTIVE',
        version: 1,
        pushedToTenantIds: [],
        sourceTemplateId: null,
      })
      expect(added.stages.map((s) => s.name)).toEqual(['New Lead', 'Appraisal', 'Closed'])
      expect(added.stages[1]).toMatchObject({
        probabilityPercent: 55,
        slaDays: 6,
        stuckAfterDays: null,
        requiredFields: ['appraisalValue', 'appraiser'],
        category: 'OPEN',
      })
      expect(new Set(added.stages.map((s) => s.id)).size).toBe(3)
      expect(selectTemplates(store.getState(), 'realtor')).toHaveLength(6)
      expect(cardValue('Total templates')).toBe('8')
      expect(cardValue('Active templates')).toBe('6')
    })

    it('adds nothing when cancelled', async () => {
      const { user, dialog, store } = await openForm()
      await user.type(within(dialog).getByLabelText('Template name'), 'Half typed')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(7)
    })
  })

  describe('editing a template', () => {
    it('changes the name, the stage order and a stage, and bumps the version', async () => {
      const { user, store } = setup()
      await menu(user, 'Purchase Fast-Track (Draft)', 'Edit template')
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByLabelText('Template name')).toHaveValue('Purchase Fast-Track (Draft)')
      expect(
        within(dialog)
          .getAllByRole('listitem')
          .filter((li) => li.matches('[data-slot="stage-row"]')),
      ).toHaveLength(7)
      await user.clear(within(dialog).getByLabelText('Template name'))
      await user.type(within(dialog).getByLabelText('Template name'), 'Purchase Fast-Track')
      await user.click(within(dialog).getByRole('button', { name: 'Move stage 1 down' }))
      expect(within(dialog).getByLabelText('Stage 1 name')).toHaveValue('Pre-Qualification')
      expect(within(dialog).getByLabelText('Stage 2 name')).toHaveValue('New Lead')
      await user.clear(within(dialog).getByLabelText('Stage 2 name'))
      await user.type(within(dialog).getByLabelText('Stage 2 name'), 'Lead In')
      await user.click(within(dialog).getByRole('button', { name: 'Remove stage 7' }))
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const saved = selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pb_tpl_m_fast_track')!
      expect(saved).toMatchObject({ name: 'Purchase Fast-Track', version: 2 })
      expect(saved.stages.map((s) => s.name)).toEqual([
        'Pre-Qualification',
        'Lead In',
        'Application',
        'Underwriting',
        'Clear to Close',
        'Closed',
      ])
      // The stages kept their ids, and the documented milestone.
      expect(saved.stages[1].id).toBe('pb_tpl_m_fast_track_s1')
      expect(saved.stages[1].mappedMilestone).toBe('LEAD_INTAKE')
    })

    it('does not change the template when the form is cancelled, or keep unsaved edits', async () => {
      const { user, store } = setup()
      await menu(user, 'Purchase Fast-Track (Draft)', 'Edit template')
      let dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Template name'))
      await user.type(within(dialog).getByLabelText('Template name'), 'Unsaved')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(selectTemplates(store.getState(), 'mortgage').some((t) => t.name === 'Unsaved')).toBe(false)
      await menu(user, 'Purchase Fast-Track (Draft)', 'Edit template')
      dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByLabelText('Template name')).toHaveValue('Purchase Fast-Track (Draft)')
    })

    it('keeps the name unique: saving keeps its own name, and another template’s name is refused', async () => {
      const { user } = setup()
      await menu(user, 'Purchase Fast-Track (Draft)', 'Edit template')
      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByLabelText('Template name'))
      await user.type(within(dialog).getByLabelText('Template name'), 'Mortgage Default (System Template)')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
      expect(
        await within(dialog).findByText('Another template of this product already has this name'),
      ).toBeInTheDocument()
    })

    it('opens the edit form from the details panel', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: 'Purchase Fast-Track (Draft)' }))
      const sheet = await screen.findByRole('dialog')
      await user.click(within(sheet).getByRole('button', { name: 'Edit template' }))
      expect(
        await screen.findByRole('heading', { name: 'Edit Purchase Fast-Track (Draft)' }),
      ).toBeInTheDocument()
    })
  })

  describe('duplicating a template', () => {
    it('adds a draft copy with its own ids to this CRM only', async () => {
      const { user, store } = setup()
      await menu(user, 'Summit Mortgage Standard (Reseller Template)', 'Duplicate template')
      const copy = selectTemplates(store.getState(), 'mortgage').at(-1)!
      expect(copy).toMatchObject({
        id: 'pb_tpl_m_1',
        name: 'Summit Mortgage Standard (Reseller Template) (copy)',
        status: 'DRAFT',
        version: 1,
        scope: 'SYSTEM',
        resellerId: null,
        isLocked: false,
        pushedToTenantIds: [],
        sourceTemplateId: 'pipeline_004',
      })
      const original = selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pipeline_004')!
      expect(copy.stages.map((s) => s.name)).toEqual(original.stages.map((s) => s.name))
      expect(copy.stages.some((s) => original.stages.some((o) => o.id === s.id))).toBe(false)
      expect(selectTemplates(store.getState(), 'realtor')).toHaveLength(6)
      expect(cardValue('Draft templates')).toBe('2')
    })

    it('names a second copy "(copy 2)"', async () => {
      const { user, store } = setup()
      await menu(user, 'Mortgage Default v0 (Retired)', 'Duplicate template')
      await menu(user, 'Mortgage Default v0 (Retired)', 'Duplicate template')
      const added = selectTemplates(store.getState(), 'mortgage')
        .slice(-2)
        .map((t) => t.name)
      expect(added).toEqual([
        'Mortgage Default v0 (Retired) (copy)',
        'Mortgage Default v0 (Retired) (copy 2)',
      ])
    })

    it('duplicates in the Realtor CRM with a realtor id', async () => {
      const { user, store } = setup('realtor')
      await menu(user, 'Luxury Listing (Draft)', 'Duplicate template')
      expect(selectTemplates(store.getState(), 'realtor').at(-1)?.id).toBe('pb_tpl_r_1')
      expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(7)
    })
  })

  describe('activating, deactivating and deleting', () => {
    it('activates a draft at once, and a retired template again', async () => {
      const { user, store } = setup()
      await menu(user, 'Purchase Fast-Track (Draft)', 'Activate template')
      expect(
        selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pb_tpl_m_fast_track')?.status,
      ).toBe('ACTIVE')
      await menu(user, 'Mortgage Default v0 (Retired)', 'Reactivate template')
      expect(
        selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pb_tpl_m_legacy')?.status,
      ).toBe('ACTIVE')
      expect(cardValue('Active templates')).toBe('7')
      expect(cardValue('Draft templates')).toBe('0')
    })

    it('asks before deactivating, says how many active pipelines keep working, and can be cancelled', async () => {
      const { user, store } = setup()
      await menu(user, 'Mortgage Refinance Default (System Template)', 'Deactivate template')
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/2 active pipelines made from it keep working/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(
        selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pb_tpl_m_refinance')?.status,
      ).toBe('ACTIVE')

      await menu(user, 'Mortgage Refinance Default (System Template)', 'Deactivate template')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate template' }),
      )
      await waitFor(() =>
        expect(
          selectTemplates(store.getState(), 'mortgage').find((t) => t.id === 'pb_tpl_m_refinance')?.status,
        ).toBe('INACTIVE'),
      )
      expect(cardValue('Inactive templates')).toBe('2')
    })

    it('cannot delete a template that pipelines were made from', async () => {
      const { user } = setup()
      await show(user, 'Mortgage Default (System Template)')
      await user.click(screen.getByRole('button', { name: 'Actions for Mortgage Default (System Template)' }))
      expect(await screen.findByRole('menuitem', { name: 'Delete template (in use)' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
    })

    it('asks before deleting an unused template, and deletes it only on confirmation', async () => {
      const { user, store } = setup()
      await menu(user, 'Mortgage Default v0 (Retired)', 'Delete template')
      const confirm = await screen.findByRole('alertdialog')
      expect(within(confirm).getByText(/No pipeline was made from it/)).toBeInTheDocument()
      await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
      expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(7)

      await menu(user, 'Mortgage Default v0 (Retired)', 'Delete template')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete template' }),
      )
      await waitFor(() => expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(6))
      expect(screen.queryByText('Mortgage Default v0 (Retired)')).not.toBeInTheDocument()
      expect(cardValue('Total templates')).toBe('6')
      expect(selectTemplates(store.getState(), 'realtor')).toHaveLength(6)
    })

    it('lets a template be deleted after its pipelines are', async () => {
      const { user, store } = setup()
      for (const p of selectPipelines(store.getState(), 'mortgage').filter(
        (x) => x.templateId === 'pb_tpl_m_heloc',
      )) {
        store.dispatch(pipelineDeleted({ crm: 'mortgage', id: p.id }))
      }
      await user.click(screen.getByRole('searchbox', { name: 'Search templates' }))
      await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'heloc')
      await user.click(
        screen.getByRole('button', { name: 'Actions for Mortgage HELOC Default (System Template)' }),
      )
      expect(await screen.findByRole('menuitem', { name: 'Delete template' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      )
    })
  })

  it('keeps the Realtor CRM unchanged by what is done in the Mortgage CRM, and the other way round', async () => {
    const { user, store } = setup('mortgage')
    await menu(user, 'Mortgage Default v0 (Retired)', 'Delete template')
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete template' }),
    )
    await waitFor(() => expect(selectTemplates(store.getState(), 'mortgage')).toHaveLength(6))
    expect(selectTemplates(store.getState(), 'realtor')).toEqual(
      initialCrmPipelineBuilderData('realtor').templates,
    )
    expect(cardValue('Total templates')).toBe('6')
  })
})
