import { describe, expect, it } from 'vitest'
import { initialCrmPipelineBuilderData } from '@/mocks/pipeline-builder/by-crm'
import {
  makeInitialPipelineBuilderState,
  pipelineAdded,
  pipelineBuilderReducer,
  pipelineDeleted,
  pipelineStatusChanged,
  pipelineUpdated,
  selectPipelines,
  selectTemplates,
  templateAdded,
  templateDeleted,
  templateStatusChanged,
  templateUpdated,
} from '@/redux/pipeline-builder/pipeline-builder-slice'

const AT = '2026-10-20T16:00:00Z'
const state = () => makeInitialPipelineBuilderState()
const wrap = (pipelineBuilder: ReturnType<typeof state>) => ({ pipelineBuilder })

describe('the pipeline builder slice', () => {
  it('starts with each CRM’s own templates and pipelines, as copies', () => {
    const s = state()
    expect(selectTemplates(wrap(s), 'mortgage').every((t) => t.crm === 'mortgage')).toBe(true)
    expect(selectTemplates(wrap(s), 'realtor').every((t) => t.crm === 'realtor')).toBe(true)
    expect(selectPipelines(wrap(s), 'mortgage').every((p) => p.crm === 'mortgage')).toBe(true)
    expect(selectPipelines(wrap(s), 'realtor').every((p) => p.crm === 'realtor')).toBe(true)
    expect(selectTemplates(wrap(s), 'mortgage')).not.toBe(selectTemplates(wrap(state()), 'mortgage'))
  })

  describe('templates', () => {
    it('adds a template to one CRM only, and ignores a template with an id that exists', () => {
      const before = state()
      const template = { ...before.byCrm.mortgage.templates[0], id: 'pb_tpl_m_new', name: 'New' }
      let s = pipelineBuilderReducer(before, templateAdded(template))
      expect(s.byCrm.mortgage.templates.at(-1)?.id).toBe('pb_tpl_m_new')
      expect(s.byCrm.realtor.templates).toEqual(before.byCrm.realtor.templates)
      s = pipelineBuilderReducer(s, templateAdded(template))
      expect(s.byCrm.mortgage.templates.filter((t) => t.id === 'pb_tpl_m_new')).toHaveLength(1)
    })

    it('edits a template, bumps its version, and does not touch the other CRM', () => {
      const before = state()
      const id = 'pipeline_001'
      const version = before.byCrm.mortgage.templates.find((t) => t.id === id)!.version
      const s = pipelineBuilderReducer(
        before,
        templateUpdated({ crm: 'mortgage', id, changes: { name: 'Renamed' }, at: AT }),
      )
      expect(s.byCrm.mortgage.templates.find((t) => t.id === id)).toMatchObject({
        name: 'Renamed',
        version: version + 1,
        updatedAt: AT,
      })
      expect(s.byCrm.realtor.templates).toEqual(before.byCrm.realtor.templates)
    })

    it('does not edit a template through the other CRM', () => {
      const before = state()
      const s = pipelineBuilderReducer(
        before,
        templateUpdated({ crm: 'realtor', id: 'pipeline_001', changes: { name: 'Hijack' }, at: AT }),
      )
      expect(s).toEqual(before)
    })

    it('switches the status without bumping the version', () => {
      const before = state()
      const version = before.byCrm.realtor.templates[0].version
      const id = before.byCrm.realtor.templates[0].id
      const s = pipelineBuilderReducer(
        before,
        templateStatusChanged({ crm: 'realtor', id, status: 'INACTIVE', at: AT }),
      )
      expect(s.byCrm.realtor.templates[0]).toMatchObject({ status: 'INACTIVE', version, updatedAt: AT })
    })

    it('deletes a template that no pipeline was made from', () => {
      const before = state()
      const s = pipelineBuilderReducer(before, templateDeleted({ crm: 'mortgage', id: 'pb_tpl_m_legacy' }))
      expect(s.byCrm.mortgage.templates.some((t) => t.id === 'pb_tpl_m_legacy')).toBe(false)
      expect(s.byCrm.mortgage.templates).toHaveLength(before.byCrm.mortgage.templates.length - 1)
      expect(s.byCrm.realtor).toEqual(before.byCrm.realtor)
    })

    it('refuses to delete a template a pipeline was made from', () => {
      const before = state()
      const s = pipelineBuilderReducer(before, templateDeleted({ crm: 'mortgage', id: 'pipeline_001' }))
      expect(s.byCrm.mortgage.templates).toHaveLength(before.byCrm.mortgage.templates.length)
    })
  })

  describe('pipelines', () => {
    const make = (crm: 'mortgage' | 'realtor', templateId: string) => {
      const base = initialCrmPipelineBuilderData(crm).pipelines[0]
      return { ...base, id: `pb_pipe_${crm[0]}_9`, name: 'Added', templateId }
    }

    it('adds a pipeline made from a template of the same CRM, to that CRM only', () => {
      const before = state()
      const s = pipelineBuilderReducer(before, pipelineAdded(make('realtor', 'pipeline_002')))
      expect(s.byCrm.realtor.pipelines.at(-1)?.id).toBe('pb_pipe_r_9')
      expect(s.byCrm.mortgage.pipelines).toEqual(before.byCrm.mortgage.pipelines)
    })

    it('refuses a pipeline that points at a template of the other CRM', () => {
      const before = state()
      // A Mortgage CRM template id on a Realtor CRM pipeline, and the other way round.
      const s1 = pipelineBuilderReducer(before, pipelineAdded(make('realtor', 'pipeline_001')))
      expect(s1).toEqual(before)
      const s2 = pipelineBuilderReducer(before, pipelineAdded(make('mortgage', 'pipeline_002')))
      expect(s2).toEqual(before)
    })

    it('refuses a pipeline that points at a template that does not exist, or has an id that exists', () => {
      const before = state()
      expect(pipelineBuilderReducer(before, pipelineAdded(make('mortgage', 'nope')))).toEqual(before)
      const existing = { ...before.byCrm.mortgage.pipelines[0] }
      expect(pipelineBuilderReducer(before, pipelineAdded(existing))).toEqual(before)
    })

    it('edits a pipeline and bumps its version, in its own CRM only', () => {
      const before = state()
      const { id, version } = before.byCrm.mortgage.pipelines[0]
      const s = pipelineBuilderReducer(
        before,
        pipelineUpdated({ crm: 'mortgage', id, changes: { name: 'Renamed', status: 'INACTIVE' }, at: AT }),
      )
      expect(s.byCrm.mortgage.pipelines[0]).toMatchObject({
        name: 'Renamed',
        status: 'INACTIVE',
        version: version + 1,
      })
      const wrong = pipelineBuilderReducer(
        before,
        pipelineUpdated({ crm: 'realtor', id, changes: { name: 'Hijack' }, at: AT }),
      )
      expect(wrong).toEqual(before)
    })

    it('switches the status, and deletes a pipeline in its own CRM only', () => {
      const before = state()
      const { id } = before.byCrm.realtor.pipelines[0]
      let s = pipelineBuilderReducer(
        before,
        pipelineStatusChanged({ crm: 'realtor', id, status: 'DRAFT', at: AT }),
      )
      expect(s.byCrm.realtor.pipelines[0].status).toBe('DRAFT')
      s = pipelineBuilderReducer(s, pipelineDeleted({ crm: 'mortgage', id }))
      expect(s.byCrm.realtor.pipelines).toHaveLength(before.byCrm.realtor.pipelines.length)
      s = pipelineBuilderReducer(s, pipelineDeleted({ crm: 'realtor', id }))
      expect(s.byCrm.realtor.pipelines.some((p) => p.id === id)).toBe(false)
      expect(s.byCrm.mortgage.pipelines).toEqual(before.byCrm.mortgage.pipelines)
    })

    it('lets a template be deleted once its last pipeline is deleted', () => {
      let s = state()
      const pipelinesOf = s.byCrm.mortgage.pipelines.filter((p) => p.templateId === 'pb_tpl_m_heloc')
      expect(pipelinesOf.length).toBeGreaterThan(0)
      for (const p of pipelinesOf)
        s = pipelineBuilderReducer(s, pipelineDeleted({ crm: 'mortgage', id: p.id }))
      s = pipelineBuilderReducer(s, templateDeleted({ crm: 'mortgage', id: 'pb_tpl_m_heloc' }))
      expect(s.byCrm.mortgage.templates.some((t) => t.id === 'pb_tpl_m_heloc')).toBe(false)
    })
  })
})
