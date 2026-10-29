import { z } from 'zod'
import type { RbacRole, RbacRoleClass } from '@/mocks/platform-control/rbac-matrix'

/** The types a new role can have. A custom role is never a Platform role. */
export const CUSTOM_ROLE_CLASSES = [
  'Internal',
  'External partner',
  'Customer',
] as const satisfies readonly RbacRoleClass[]

export const NO_COPY = 'none'

export const roleSchema = z.object({
  name: z.string().trim().min(1, 'Enter a role name').max(40, 'Use 40 characters or fewer'),
  code: z
    .string()
    .trim()
    .min(1, 'Enter a short code')
    .max(8, 'Use 8 characters or fewer')
    .regex(/^[A-Za-z][A-Za-z0-9]*$/, 'Use letters and numbers, starting with a letter'),
  roleClass: z.enum(CUSTOM_ROLE_CLASSES),
  copyFrom: z.string(),
  description: z.string().trim().max(200, 'Use 200 characters or fewer'),
})

export type RoleFormValues = z.infer<typeof roleSchema>

export const emptyRoleForm: RoleFormValues = {
  name: '',
  code: '',
  roleClass: 'Internal',
  copyFrom: NO_COPY,
  description: '',
}

/** A short code from a name: the initials of its words, or the start of a single word, in capitals. */
export function suggestCode(name: string): string {
  const words = name
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
  if (words.length === 0) return ''
  const code = words.length === 1 ? words[0].slice(0, 4) : words.map((word) => word[0]).join('')
  return code.slice(0, 8).toUpperCase()
}

export const codeTaken = (roles: readonly Pick<RbacRole, 'code'>[], code: string) =>
  roles.some((role) => role.code.toLowerCase() === code.trim().toLowerCase())

export const nameTaken = (roles: readonly Pick<RbacRole, 'name'>[], name: string) =>
  roles.some((role) => role.name.toLowerCase() === name.trim().toLowerCase())

export function formToRole(values: RoleFormValues): RbacRole {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    roleClass: values.roleClass,
    custom: true,
    ...(values.description ? { description: values.description } : {}),
  }
}
