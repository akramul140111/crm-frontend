import { describe, expect, it } from 'vitest'
import { CRM_MODULES, isCrmModule } from '@/lib/crm-module'

describe('CRM modules', () => {
  it('are the Mortgage and Realtor CRMs, Mortgage first', () => {
    expect(CRM_MODULES).toEqual(['mortgage', 'realtor'])
  })

  it('accepts only a real CRM name', () => {
    expect(isCrmModule('mortgage')).toBe(true)
    expect(isCrmModule('realtor')).toBe(true)
  })

  it.each(['', 'Mortgage', 'realtors', 'dashboard', 'invoices', null, undefined, 1, {}, ['realtor']])(
    'rejects %s',
    (value) => {
      expect(isCrmModule(value)).toBe(false)
    },
  )
})
