import { describe, expect, it } from 'vitest'
import { CRM_PIPELINE_TYPES, typeOptions } from '@/features/super-admin/pipeline-builder/shared/labels'
import {
  copyName,
  crmTenantOptions,
  nextRecordId,
  resellerName,
  sameName,
} from '@/features/super-admin/pipeline-builder/shared/records'
import {
  MAX_STAGES,
  copyStages,
  formToStages,
  newStageForm,
  stageToForm,
  stagesSchema,
  type StageFormValues,
} from '@/features/super-admin/pipeline-builder/shared/stage-form'
import { stagesOf } from '@/mocks/pipeline-builder/stages'

const stage = (changes: Partial<StageFormValues> = {}): StageFormValues => ({
  ...newStageForm(),
  name: 'Stage',
  ...changes,
})
const errorsOf = (stages: StageFormValues[]) => {
  const result = stagesSchema.safeParse(stages)
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
}

describe('stagesSchema', () => {
  it('accepts a list of two or more valid stages', () => {
    expect(errorsOf([stage({ name: 'A' }), stage({ name: 'B' })])).toEqual([])
  })

  it('wants at least two stages, and at most the limit', () => {
    expect(errorsOf([stage()])).toEqual(['stages: Add at least 2 stages'.replace('stages', '')])
    expect(errorsOf([])).toHaveLength(1)
    const many = Array.from({ length: MAX_STAGES + 1 }, (_, i) => stage({ name: `S${i}` }))
    expect(errorsOf(many)).toEqual([`: Use ${MAX_STAGES} stages or fewer`])
    expect(errorsOf(many.slice(0, MAX_STAGES))).toEqual([])
  })

  it.each([
    ['an empty name', { name: '  ' }, '0.name: Name the stage'],
    ['a long name', { name: 'x'.repeat(41) }, '0.name: Use 40 characters or fewer'],
    ['no chance', { probabilityPercent: '' }, '0.probabilityPercent: Use a whole number from 0 to 100'],
    [
      'a chance over 100',
      { probabilityPercent: '101' },
      '0.probabilityPercent: Use a whole number from 0 to 100',
    ],
    [
      'a negative chance',
      { probabilityPercent: '-1' },
      '0.probabilityPercent: Use a whole number from 0 to 100',
    ],
    [
      'a decimal chance',
      { probabilityPercent: '12.5' },
      '0.probabilityPercent: Use a whole number from 0 to 100',
    ],
    ['SLA days that are not a number', { slaDays: 'abc' }, '0.slaDays: Use whole days, 0 to 365'],
    ['SLA days over a year', { slaDays: '366' }, '0.slaDays: Use whole days, 0 to 365'],
    ['stuck days with a minus', { stuckAfterDays: '-2' }, '0.stuckAfterDays: Use whole days, 0 to 365'],
    [
      'required fields with a space in a name',
      { requiredFields: 'loan amount' },
      '0.requiredFields: Use field names without spaces, separated by commas',
    ],
    [
      'required fields with an empty item',
      { requiredFields: 'a,,b' },
      '0.requiredFields: Use field names without spaces, separated by commas',
    ],
  ])('rejects %s', (_name, change, message) => {
    expect(errorsOf([stage({ name: 'A', ...change }), stage({ name: 'B' })])).toContain(message)
  })

  it('accepts the edges: 0 and 100 percent, 0 and 365 days, no limits, and a list of fields', () => {
    expect(
      errorsOf([
        stage({ name: 'A', probabilityPercent: '0', slaDays: '0', stuckAfterDays: '365' }),
        stage({ name: 'B', probabilityPercent: '100', requiredFields: 'loanAmount, propertyValue' }),
      ]),
    ).toEqual([])
  })

  it('refuses two stages with the same name, ignoring case, on the second one', () => {
    expect(
      errorsOf([stage({ name: 'Closed' }), stage({ name: 'Other' }), stage({ name: ' closed ' })]),
    ).toEqual(['2.name: Another stage has this name'])
  })
})

describe('stage conversions', () => {
  it('round-trips the documented stages, keeping ids, milestones and the order', () => {
    const stages = stagesOf('pipeline_001')
    expect(formToStages(stages.map(stageToForm), 'x')).toEqual(stages)
  })

  it('turns text into numbers, empty days into no limit, and the field list into a list', () => {
    const [made] = formToStages(
      [
        stage({
          name: ' Review ',
          probabilityPercent: '40',
          slaDays: '',
          stuckAfterDays: '9',
          requiredFields: ' a , b,c ',
        }),
      ],
      'rec',
    )
    expect(made).toMatchObject({
      name: 'Review',
      probabilityPercent: 40,
      slaDays: null,
      stuckAfterDays: 9,
      requiredFields: ['a', 'b', 'c'],
      mappedMilestone: null,
    })
  })

  it('gives a new stage an id that no other stage of the record has', () => {
    const made = formToStages(
      [
        stage({ stageId: 'rec_s1' }),
        stage({ stageId: '' }),
        stage({ stageId: 'rec_s3' }),
        stage({ stageId: '' }),
      ],
      'rec',
    )
    expect(made.map((s) => s.id)).toEqual(['rec_s1', 'rec_s2', 'rec_s3', 'rec_s4'])
  })

  it('copies stages under the ids of a new record, without sharing the field lists', () => {
    const original = stagesOf('pipeline_001')
    const copy = copyStages(original, 'pb_tpl_m_9')
    expect(copy.map((s) => s.id)).toEqual(original.map((_, i) => `pb_tpl_m_9_s${i + 1}`))
    copy[2].requiredFields.push('x')
    expect(original[2].requiredFields).not.toContain('x')
  })
})

describe('records helpers', () => {
  it('counts record ids on per product and kind', () => {
    expect(nextRecordId('tpl', 'mortgage', ['pipeline_001'])).toBe('pb_tpl_m_1')
    expect(nextRecordId('tpl', 'mortgage', ['pb_tpl_m_1', 'pb_tpl_m_4', 'pb_tpl_r_9'])).toBe('pb_tpl_m_5')
    expect(nextRecordId('pipe', 'realtor', ['pb_tpl_r_9', 'pb_pipe_r_x'])).toBe('pb_pipe_r_1')
  })

  it('names a copy, and a copy of a copy', () => {
    expect(copyName('Purchase', [])).toBe('Purchase (copy)')
    expect(copyName('Purchase', ['Purchase (copy)'])).toBe('Purchase (copy 2)')
    expect(copyName('Purchase', ['purchase (COPY)', 'Purchase (copy 2)'])).toBe('Purchase (copy 3)')
  })

  it('compares names without case or surrounding space', () => {
    expect(sameName(' Buyer ', 'buyer')).toBe(true)
    expect(sameName('Buyer', 'Buyers')).toBe(false)
  })

  it('names resellers, and says None when there is none', () => {
    expect(resellerName('reseller_001')).toBe('Summit Lending Tech Partners')
    expect(resellerName(null)).toBe('None')
    expect(resellerName('reseller_999')).toBe('reseller_999')
  })

  it('lists the customers of one product only', () => {
    const mortgage = crmTenantOptions('mortgage').map((o) => o.label)
    const realtor = crmTenantOptions('realtor').map((o) => o.label)
    expect(mortgage).toContain('BluePeak Mortgage Group')
    expect(mortgage).not.toContain('Keystone Realty Partners')
    expect(realtor).toContain('Keystone Realty Partners')
    expect(realtor).not.toContain('BluePeak Mortgage Group')
    expect(mortgage).toContain('Lakeshore Homes & Loans')
    expect(realtor).toContain('Lakeshore Homes & Loans')
  })

  it('offers each product its own pipeline types, and never the other’s', () => {
    expect(typeOptions('mortgage').map((o) => o.label)).toEqual([
      'Purchase',
      'Refinance',
      'HELOC',
      'Commercial',
      'Custom',
    ])
    expect(typeOptions('realtor').map((o) => o.label)).toEqual(['Buyer', 'Seller / Listing', 'Custom'])
    expect(CRM_PIPELINE_TYPES.mortgage).not.toContain('BUYER')
    expect(CRM_PIPELINE_TYPES.realtor).not.toContain('PURCHASE')
  })
})
