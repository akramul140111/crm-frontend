import { describe, expect, it } from 'vitest'
import {
  NO_COPY,
  codeTaken,
  emptyRoleForm,
  formToRole,
  nameTaken,
  roleSchema,
  suggestCode,
} from '@/features/super-admin/platform-control/rules-permissions/role-form'
import { rbacRoles } from '@/mocks/platform-control/rbac-matrix'

describe('suggestCode', () => {
  it('takes the initials of several words, in capitals', () => {
    expect(suggestCode('Senior Underwriter')).toBe('SU')
    expect(suggestCode('loan officer assistant')).toBe('LOA')
  })

  it('takes the start of a single word', () => {
    expect(suggestCode('Auditor')).toBe('AUDI')
    expect(suggestCode('QA')).toBe('QA')
  })

  it('ignores punctuation and extra spaces', () => {
    expect(suggestCode('  Co-Applicant  ')).toBe('CA')
    expect(suggestCode('HR / Admin')).toBe('HA')
  })

  it('is empty for an empty or symbol-only name', () => {
    expect(suggestCode('')).toBe('')
    expect(suggestCode('   ')).toBe('')
    expect(suggestCode('---')).toBe('')
  })

  it('is at most eight characters', () => {
    expect(suggestCode('A B C D E F G H I J K')).toHaveLength(8)
  })
})

describe('codeTaken and nameTaken', () => {
  it('compare without regard to case or surrounding spaces', () => {
    expect(codeTaken(rbacRoles, ' lo ')).toBe(true)
    expect(nameTaken(rbacRoles, 'LOAN OFFICER')).toBe(true)
  })

  it('are false for a new value', () => {
    expect(codeTaken(rbacRoles, 'SU')).toBe(false)
    expect(nameTaken(rbacRoles, 'Senior Underwriter')).toBe(false)
  })
})

describe('roleSchema', () => {
  const valid = { ...emptyRoleForm, name: 'Senior Underwriter', code: 'SU' }

  it('accepts a complete role', () => {
    expect(roleSchema.safeParse(valid).success).toBe(true)
  })

  it('starts as an internal role with no copied permissions', () => {
    expect(emptyRoleForm).toMatchObject({ roleClass: 'Internal', copyFrom: NO_COPY })
  })

  it.each([
    ['an empty name', { name: '' }],
    ['a name of only spaces', { name: '   ' }],
    ['a name over 40 characters', { name: 'x'.repeat(41) }],
    ['an empty code', { code: '' }],
    ['a code over 8 characters', { code: 'ABCDEFGHI' }],
    ['a code starting with a digit', { code: '1AB' }],
    ['a code with a space', { code: 'A B' }],
    ['a Platform role', { roleClass: 'Platform' }],
    ['a description over 200 characters', { description: 'x'.repeat(201) }],
  ])('rejects %s', (_label, change) => {
    expect(roleSchema.safeParse({ ...valid, ...change }).success).toBe(false)
  })
})

describe('formToRole', () => {
  it('makes a custom role with a trimmed name and a capital code', () => {
    expect(formToRole({ ...emptyRoleForm, name: '  Senior Underwriter ', code: 'su' })).toEqual({
      code: 'SU',
      name: 'Senior Underwriter',
      roleClass: 'Internal',
      custom: true,
    })
  })

  it('keeps a description when there is one', () => {
    expect(formToRole({ ...emptyRoleForm, name: 'A', code: 'A', description: 'Checks files' })).toMatchObject(
      {
        description: 'Checks files',
      },
    )
  })
})
