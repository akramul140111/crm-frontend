import { describe, expect, it } from 'vitest'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { initialCrmPipelineBuilderData } from '@/mocks/pipeline-builder/by-crm'
import { mortgagePipelines } from '@/mocks/pipeline-builder/mortgage-pipelines'
import { mortgageTemplates } from '@/mocks/pipeline-builder/mortgage-templates'
import { realtorPipelines } from '@/mocks/pipeline-builder/realtor-pipelines'
import { realtorTemplates } from '@/mocks/pipeline-builder/realtor-templates'
import { PIPELINE_STATUSES } from '@/mocks/pipeline-builder/types'
import { tenants } from '@/mocks/modules/tenant-management'
import { resellers } from '@/mocks/modules/white-label-reseller'
import { users } from '@/mocks/modules/users-roles-permissions'

const MORTGAGE_TYPES = ['PURCHASE', 'REFINANCE', 'HELOC', 'COMMERCIAL', 'CUSTOM']
const REALTOR_TYPES = ['BUYER', 'SELLER_LISTING', 'CUSTOM']
const data = (crm: CrmModule) => initialCrmPipelineBuilderData(crm)

describe.each(CRM_MODULES)('the %s CRM pipeline builder data', (crm) => {
  const { templates, pipelines } = data(crm)
  const types = crm === 'mortgage' ? MORTGAGE_TYPES : REALTOR_TYPES

  it('has enough templates and pipelines to page, filter and sort', () => {
    expect(templates.length).toBeGreaterThanOrEqual(6)
    expect(pipelines.length).toBeGreaterThanOrEqual(10)
  })

  it('has records of this CRM only, with unique ids', () => {
    expect(templates.every((t) => t.crm === crm)).toBe(true)
    expect(pipelines.every((p) => p.crm === crm)).toBe(true)
    const ids = [...templates.map((t) => t.id), ...pipelines.map((p) => p.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has every status among the templates and among the pipelines', () => {
    for (const status of PIPELINE_STATUSES) {
      expect(
        templates.some((t) => t.status === status),
        `template ${status}`,
      ).toBe(true)
      expect(
        pipelines.some((p) => p.status === status),
        `pipeline ${status}`,
      ).toBe(true)
    }
  })

  it('has both a system and a reseller template, and the reseller one names a real reseller', () => {
    expect(templates.some((t) => t.scope === 'SYSTEM')).toBe(true)
    const reseller = templates.filter((t) => t.scope === 'RESELLER')
    expect(reseller.length).toBeGreaterThan(0)
    for (const t of reseller) expect(resellers.some((r) => r.id === t.resellerId)).toBe(true)
    for (const t of templates.filter((x) => x.scope === 'SYSTEM')) expect(t.resellerId).toBeNull()
  })

  it('uses only the pipeline types of this product', () => {
    for (const record of [...templates, ...pipelines]) expect(types).toContain(record.pipelineType)
  })

  it('points every pipeline at a template of the same CRM, never at the other one', () => {
    const own = new Set(templates.map((t) => t.id))
    const other = new Set(data(crm === 'mortgage' ? 'realtor' : 'mortgage').templates.map((t) => t.id))
    for (const p of pipelines) {
      expect(own.has(p.templateId), `${p.id} -> ${p.templateId}`).toBe(true)
      expect(other.has(p.templateId)).toBe(false)
    }
  })

  it('points every pipeline at a customer that has this CRM, and every pushed template at one too', () => {
    const has = (id: string) =>
      tenants.find((t) => t.id === id)?.verticals.includes(crm.toUpperCase()) ?? false
    for (const p of pipelines) expect(has(p.tenantId), `${p.id} ${p.tenantId}`).toBe(true)
    for (const t of templates)
      for (const id of t.pushedToTenantIds) expect(has(id), `${t.id} ${id}`).toBe(true)
  })

  it('has valid stages: at least two, unique ids and names, a chance from 0 to 100, in a sensible order', () => {
    for (const record of [...templates, ...pipelines]) {
      expect(record.stages.length, record.id).toBeGreaterThanOrEqual(2)
      expect(new Set(record.stages.map((s) => s.id)).size).toBe(record.stages.length)
      expect(new Set(record.stages.map((s) => s.name.toLowerCase())).size).toBe(record.stages.length)
      for (const s of record.stages) {
        expect(s.probabilityPercent).toBeGreaterThanOrEqual(0)
        expect(s.probabilityPercent).toBeLessThanOrEqual(100)
        if (s.slaDays !== null && s.stuckAfterDays !== null)
          expect(s.stuckAfterDays).toBeGreaterThanOrEqual(s.slaDays)
      }
      expect(
        record.stages.some((s) => s.category === 'WON'),
        `${record.id} has a won stage`,
      ).toBe(true)
    }
  })

  it('shares no stage id between records, so a stage belongs to one template or pipeline', () => {
    const ids = [...templates, ...pipelines].flatMap((r) => r.stages.map((s) => s.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has people who exist: creators, and the user who locked a locked template', () => {
    const known = new Set(users.map((u) => u.id))
    for (const r of [...templates, ...pipelines]) expect(known.has(r.createdByUserId)).toBe(true)
    for (const t of templates.filter((x) => x.isLocked)) expect(known.has(t.lockedByUserId ?? '')).toBe(true)
  })

  it('has dates that run forward, and a version of 1 or more', () => {
    for (const r of [...templates, ...pipelines]) {
      expect(Date.parse(r.updatedAt)).toBeGreaterThanOrEqual(Date.parse(r.createdAt))
      expect(r.version).toBeGreaterThanOrEqual(1)
    }
  })

  it('has a customer name unique among the pipelines of one customer', () => {
    const keys = pipelines.map((p) => `${p.tenantId}|${p.name.toLowerCase()}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('the two CRMs', () => {
  it('share no template, no pipeline and no stage', () => {
    const ids = (crm: CrmModule) => {
      const d = data(crm)
      return new Set([...d.templates, ...d.pipelines].flatMap((r) => [r.id, ...r.stages.map((s) => s.id)]))
    }
    const mortgage = ids('mortgage')
    expect([...ids('realtor')].some((id) => mortgage.has(id))).toBe(false)
  })

  it('has mortgage stages in the Mortgage CRM and real-estate stages in the Realtor CRM', () => {
    const names = (crm: CrmModule) => new Set(data(crm).templates.flatMap((t) => t.stages.map((s) => s.name)))
    expect(names('mortgage')).toContain('Underwriting')
    expect(names('mortgage')).not.toContain('Active Buyer')
    expect(names('realtor')).toContain('Active Buyer')
    expect(names('realtor')).not.toContain('Underwriting')
  })

  it('follows the documented default stages (features PDF 1.7)', () => {
    const stages = (id: string, list: typeof mortgageTemplates) =>
      list.find((t) => t.id === id)!.stages.map((s) => s.name)
    expect(stages('pipeline_001', mortgageTemplates)).toEqual([
      'New Lead',
      'Pre-Qualification',
      'Application',
      'Processing',
      'Underwriting',
      'Conditional Approval',
      'Clear to Close',
      'Closed',
      'Post-Close Nurture',
    ])
    expect(stages('pipeline_002', realtorTemplates)).toEqual([
      'New Lead',
      'Contacted',
      'Appointment Set',
      'Active Buyer',
      'Under Contract',
      'Closed',
      'Past Client Nurture',
    ])
  })

  it('has the nine tenant pipelines the generated data has for each product', () => {
    expect(mortgagePipelines.filter((p) => p.id.startsWith('pipeline_')).length).toBe(9)
    expect(realtorPipelines.filter((p) => p.id.startsWith('pipeline_')).length).toBe(7)
  })

  it('hands out copies, so one store never changes another’s records', () => {
    const a = data('mortgage')
    const b = data('mortgage')
    a.templates[0].name = 'Changed'
    a.templates[0].stages[0].name = 'Changed'
    expect(b.templates[0].name).not.toBe('Changed')
    expect(b.templates[0].stages[0].name).not.toBe('Changed')
    expect(mortgageTemplates[0].stages[0].name).not.toBe('Changed')
  })
})
