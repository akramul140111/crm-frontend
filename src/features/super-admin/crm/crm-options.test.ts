import { describe, expect, it } from 'vitest'
import { CRM_OPTIONS, crmOption, isSelectable, moduleStatus } from '@/features/super-admin/crm/crm-options'

describe('CRM options', () => {
  it('offers Mortgage CRM and Realtor CRM', () => {
    expect(CRM_OPTIONS.map((o) => o.label)).toEqual(['Mortgage CRM', 'Realtor CRM'])
  })

  it('always uses the full names, never "Mortgage" or "Realtor" alone', () => {
    for (const option of CRM_OPTIONS) expect(option.label).toMatch(/ CRM$/)
  })

  it('looks an option up by value', () => {
    expect(crmOption('realtor').label).toBe('Realtor CRM')
    expect(crmOption('mortgage').label).toBe('Mortgage CRM')
  })
})

describe('moduleStatus', () => {
  it('reads the global status from the module catalog', () => {
    expect(moduleStatus('module_mortgage_crm')).toBe('ACTIVE')
    expect(moduleStatus('module_realtor_crm')).toBe('ACTIVE')
    expect(moduleStatus('module_ai_voice')).toBe('TRIAL')
  })

  it('treats an unknown module as suspended', () => {
    expect(moduleStatus('module_does_not_exist')).toBe('SUSPENDED')
    expect(moduleStatus('')).toBe('SUSPENDED')
  })
})

describe('isSelectable', () => {
  it('allows active CRMs and blocks unknown or suspended ones', () => {
    expect(isSelectable(CRM_OPTIONS[0])).toBe(true)
    expect(isSelectable({ ...CRM_OPTIONS[0], moduleId: 'module_does_not_exist' })).toBe(false)
  })
})
