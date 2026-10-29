import { describe, expect, it } from 'vitest'
import {
  COST_DATE_MAX,
  COST_DATE_MIN,
  COST_ENTRY_CATEGORIES,
  NO_TENANT,
  costSchema,
  costTenantOptions,
  emptyCostForm,
  formToCost,
  nextCostId,
  providerAfterCategory,
  type CostFormInput,
} from '@/features/super-admin/commercial/costs/cost-form'
import type { CostRecord } from '@/mocks/commercial/types'

const valid: CostFormInput = {
  category: 'AWS',
  description: 'EC2 instances for the API',
  provider: 'Amazon Web Services (AWS)',
  amount: '120.505',
  incurredOn: '2026-10-19',
  status: 'POSTED',
  tenantId: NO_TENANT,
  notes: '',
}
const errorsOf = (input: Partial<Record<keyof CostFormInput, unknown>>) => {
  const result = costSchema.safeParse({ ...valid, ...input })
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]))
}

describe('costSchema', () => {
  it('accepts a complete cost, and turns the typed amount into a number', () => {
    const result = costSchema.safeParse(valid)
    expect(result.success).toBe(true)
    expect(result.success && result.data.amount).toBe(120.505)
  })

  it('starts with the AWS category and its provider, today’s date and no amount', () => {
    expect(emptyCostForm).toMatchObject({
      category: 'AWS',
      provider: 'Amazon Web Services (AWS)',
      amount: '',
    })
    expect(emptyCostForm.incurredOn).toBe(COST_DATE_MAX)
    expect(costSchema.safeParse(emptyCostForm).success).toBe(false)
  })

  it.each([
    ['an empty description', { description: '   ' }, 'description', 'Describe the cost'],
    ['a long description', { description: 'x'.repeat(121) }, 'description', 'Use 120 characters or fewer'],
    ['an empty provider', { provider: '' }, 'provider', 'Enter the provider'],
    ['a long provider', { provider: 'x'.repeat(61) }, 'provider', 'Use 60 characters or fewer'],
    ['no amount', { amount: '' }, 'amount', 'Enter an amount greater than 0'],
    ['a zero amount', { amount: '0' }, 'amount', 'Enter an amount greater than 0'],
    ['a negative amount', { amount: '-5' }, 'amount', 'Enter an amount greater than 0'],
    ['an amount that is not a number', { amount: 'abc' }, 'amount', 'Enter the amount as a number'],
    ['a huge amount', { amount: '1000001' }, 'amount', 'Use 1,000,000 or less'],
    ['no date', { incurredOn: '' }, 'incurredOn', 'Enter the cost date'],
    ['a date written the wrong way', { incurredOn: '19/10/2026' }, 'incurredOn', 'Enter the cost date'],
    [
      'a date in the future',
      { incurredOn: '2026-10-21' },
      'incurredOn',
      'The cost date cannot be in the future',
    ],
    [
      'a date before the sample starts',
      { incurredOn: '2025-10-31' },
      'incurredOn',
      `Use a date from ${COST_DATE_MIN}: earlier days are not covered`,
    ],
    [
      'payment processing as the category',
      { category: 'PAYMENT_PROCESSING' },
      'category',
      'Choose a category',
    ],
    ['an unknown status', { status: 'PAID' }, 'status', ''],
    ['long notes', { notes: 'x'.repeat(201) }, 'notes', 'Use 200 characters or fewer'],
  ])('rejects %s', (_name, change, field, message) => {
    const errors = errorsOf(change)
    expect(errors).toHaveProperty(field)
    if (message) expect(errors[field as keyof typeof errors]).toBe(message)
  })

  it('accepts the first and the last day that are allowed, and an amount at the limit', () => {
    expect(errorsOf({ incurredOn: COST_DATE_MIN })).toEqual({})
    expect(errorsOf({ incurredOn: COST_DATE_MAX })).toEqual({})
    expect(errorsOf({ amount: '1000000' })).toEqual({})
    expect(errorsOf({ amount: '0.01' })).toEqual({})
  })

  it('has every category but payment processing, AWS and third-party integration among them', () => {
    expect(COST_ENTRY_CATEGORIES).not.toContain('PAYMENT_PROCESSING')
    expect(COST_ENTRY_CATEGORIES).toEqual(expect.arrayContaining(['AWS', 'THIRD_PARTY']))
  })
})

describe('formToCost', () => {
  const parse = (input: CostFormInput) => {
    const result = costSchema.parse(input)
    return formToCost('mortgage', result, 'cost_m_added_1', '2026-10-20T09:00:00Z')
  }

  it('makes a US dollar record for the CRM, on the day, rounded to the cent', () => {
    expect(parse(valid)).toEqual({
      id: 'cost_m_added_1',
      crm: 'mortgage',
      category: 'AWS',
      description: 'EC2 instances for the API',
      provider: 'Amazon Web Services (AWS)',
      amount: 120.51,
      currency: 'USD',
      period: '2026-10',
      incurredOn: '2026-10-19',
      status: 'POSTED',
      recordedAt: '2026-10-20T09:00:00Z',
      tenantId: null,
    })
  })

  it('trims the text, keeps a customer and keeps notes only when there are some', () => {
    const cost = parse({ ...valid, description: '  EC2  ', tenantId: 'tenant_001', notes: '  reserved  ' })
    expect(cost).toMatchObject({ description: 'EC2', tenantId: 'tenant_001', notes: 'reserved' })
    expect(parse(valid)).not.toHaveProperty('notes')
  })

  it('takes the billing period from the date, across a month and a year', () => {
    expect(parse({ ...valid, incurredOn: '2025-11-01' }).period).toBe('2025-11')
    expect(parse({ ...valid, incurredOn: '2026-01-31' }).period).toBe('2026-01')
  })
})

describe('nextCostId', () => {
  const cost = (id: string) => ({ id }) as CostRecord

  it('starts at 1, and counts on from the highest added cost of the product', () => {
    expect(nextCostId('mortgage', [])).toBe('cost_m_added_1')
    expect(
      nextCostId('mortgage', [cost('cost_m_2026-10_x'), cost('cost_m_added_1'), cost('cost_m_added_4')]),
    ).toBe('cost_m_added_5')
  })

  it('has its own count for each CRM, and ignores a broken id', () => {
    expect(nextCostId('realtor', [cost('cost_m_added_9')])).toBe('cost_r_added_1')
    expect(nextCostId('mortgage', [cost('cost_m_added_x')])).toBe('cost_m_added_1')
  })
})

describe('providerAfterCategory', () => {
  it('suggests AWS for the AWS category, and clears a suggestion that no longer fits', () => {
    expect(providerAfterCategory('AWS', '')).toBe('Amazon Web Services (AWS)')
    expect(providerAfterCategory('THIRD_PARTY', 'Amazon Web Services (AWS)')).toBe('')
  })

  it('keeps what the person typed', () => {
    expect(providerAfterCategory('AWS', 'My own provider')).toBe('My own provider')
    expect(providerAfterCategory('THIRD_PARTY', 'Mock E-sign Service')).toBe('Mock E-sign Service')
  })
})

describe('costTenantOptions', () => {
  it('lists customers of the product only, by name', () => {
    const mortgage = costTenantOptions('mortgage')
    const realtor = costTenantOptions('realtor')
    expect(mortgage.length).toBeGreaterThan(0)
    expect(realtor.length).toBeGreaterThan(0)
    expect(mortgage.map((o) => o.label)).toEqual(
      [...mortgage.map((o) => o.label)].sort((a, b) => a.localeCompare(b)),
    )
    expect(mortgage.map((o) => o.label)).toContain('BluePeak Mortgage Group')
    expect(realtor.map((o) => o.label)).not.toContain('BluePeak Mortgage Group')
  })
})
