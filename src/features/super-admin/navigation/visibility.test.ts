import { describe, expect, it } from 'vitest'
import type { NavItem, NavVisibility } from '@/features/super-admin/navigation/types'
import { isItemInCrm, isScopedToCrm, isVisibleIn } from '@/features/super-admin/navigation/visibility'

const item = (visibility: NavVisibility): NavItem => ({
  label: 'Test',
  href: '/super-admin/test',
  icon: (() => null) as unknown as NavItem['icon'],
  description: 'A test item.',
  source: 'test',
  visibility,
})

describe('isVisibleIn', () => {
  it.each([
    ['COMMON', true, true],
    ['PRODUCT_SPECIFIC', true, true],
    ['MORTGAGE_ONLY', true, false],
    ['REALTOR_ONLY', false, true],
  ] as const)('%s: Mortgage CRM %s, Realtor CRM %s', (visibility, mortgage, realtor) => {
    expect(isVisibleIn(visibility, 'mortgage')).toBe(mortgage)
    expect(isVisibleIn(visibility, 'realtor')).toBe(realtor)
  })
})

describe('isItemInCrm', () => {
  it('follows the item’s visibility', () => {
    expect(isItemInCrm(item('MORTGAGE_ONLY'), 'realtor')).toBe(false)
    expect(isItemInCrm(item('REALTOR_ONLY'), 'mortgage')).toBe(false)
    expect(isItemInCrm(item('COMMON'), 'realtor')).toBe(true)
  })
})

describe('isScopedToCrm', () => {
  it('is false only for common pages, whose data belongs to the whole platform', () => {
    expect(isScopedToCrm(item('COMMON'))).toBe(false)
    expect(isScopedToCrm(item('PRODUCT_SPECIFIC'))).toBe(true)
    expect(isScopedToCrm(item('MORTGAGE_ONLY'))).toBe(true)
    expect(isScopedToCrm(item('REALTOR_ONLY'))).toBe(true)
  })
})
