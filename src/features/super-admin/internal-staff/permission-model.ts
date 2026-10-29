import { SUPER_ADMIN_NAV } from '@/features/super-admin/navigation/nav-config'
import { staffRoles, type Department, type StaffRole } from '@/mocks/internal-staff'

/**
 * What a job role can do on a page, one switch each. Read opens the page and shows it. Write creates new records. Edit
 * changes or deactivates records that exist. Write and Edit need Read, since a page that cannot be opened cannot be
 * changed.
 */
export type Capability = 'READ' | 'WRITE' | 'EDIT'
export const CAPABILITIES: readonly Capability[] = ['READ', 'WRITE', 'EDIT']
export const CAPABILITY_LABEL: Record<Capability, string> = { READ: 'Read', WRITE: 'Write', EDIT: 'Edit' }
export const CAPABILITY_HELP: Record<Capability, string> = {
  READ: 'Can open the page and read it.',
  WRITE: 'Can create new records.',
  EDIT: 'Can change or deactivate existing records.',
}

/**
 * The summary of the switches of a page: none, read only, full (all three), or partial (read with write or edit, not
 * both). The levels a person can pick as a shortcut are none, read only and full.
 */
export type AccessLevel = 'NONE' | 'VIEW' | 'PARTIAL' | 'MANAGE'

/** The levels that can be chosen as a shortcut for a whole page or section. */
export const ACCESS_LEVELS: readonly AccessLevel[] = ['NONE', 'VIEW', 'MANAGE']

export const ACCESS_LABEL: Record<AccessLevel, string> = {
  NONE: 'No access',
  VIEW: 'Read only',
  PARTIAL: 'Partial access',
  MANAGE: 'Full access',
}

/** What each level means on a page, for the legend. */
export const ACCESS_HELP: Record<AccessLevel, string> = {
  NONE: 'The page is hidden from the sidebar and cannot be opened.',
  VIEW: 'Can open the page and read it, but not change anything.',
  PARTIAL: 'Can read the page and do some of write and edit.',
  MANAGE: 'Can read, write and edit: create, change and deactivate.',
}

/** One sidebar page of the Super Admin panel: the unit a permission is given for. */
export interface PermissionFeature {
  /** The page path without the CRM, for example `/super-admin/users`. Unique. */
  id: string
  label: string
  sectionId: string
  sectionLabel: string
}

export interface PermissionSection {
  id: string
  label: string
  features: readonly PermissionFeature[]
}

/** Every page of the sidebar, in sidebar order. A page that exists in one CRM only is named so. */
export const permissionSections: readonly PermissionSection[] = SUPER_ADMIN_NAV.map((group) => ({
  id: group.id,
  label: group.label,
  features: group.items.map((item) => ({
    id: item.href,
    label:
      item.visibility === 'MORTGAGE_ONLY'
        ? `${item.label} (Mortgage CRM)`
        : item.visibility === 'REALTOR_ONLY'
          ? `${item.label} (Realtor CRM)`
          : item.label,
    sectionId: group.id,
    sectionLabel: group.label,
  })),
}))

export const permissionFeatures: readonly PermissionFeature[] = permissionSections.flatMap((s) => s.features)

/** Access of one job role: the switches that are on for each page. A page with none on is left out. */
export type AccessMap = Readonly<Record<string, readonly Capability[]>>

/** The switches that are on for a page, in the order Read, Write, Edit. */
export const capabilitiesOf = (access: AccessMap | undefined, featureId: string): readonly Capability[] =>
  access?.[featureId] ?? []

export function levelOfCapabilities(caps: readonly Capability[]): AccessLevel {
  if (!caps.includes('READ')) return 'NONE'
  if (caps.length === CAPABILITIES.length) return 'MANAGE'
  return caps.length === 1 ? 'VIEW' : 'PARTIAL'
}

/** The switches of a level: none, read only, or all three. */
export const capabilitiesOfLevel = (level: AccessLevel): readonly Capability[] =>
  level === 'MANAGE' ? CAPABILITIES : level === 'VIEW' ? ['READ'] : []

/** What a page's switches add up to, in words for a matrix cell: "None", "Read", "Read + Write", "Full". */
export function accessText(caps: readonly Capability[]): string {
  const level = levelOfCapabilities(caps)
  if (level === 'NONE') return 'None'
  if (level === 'MANAGE') return 'Full'
  return caps.map((c) => CAPABILITY_LABEL[c]).join(' + ')
}

/** The permission record of one job role. It shares the id of its role. */
export interface StaffPermission {
  id: string
  access: AccessMap
}

export const SUPER_ADMIN_ROLE_ID = 'staff_role_super_admin'

/** The Super Admin always has full access: it is the only way to keep the platform manageable. */
export const roleIsLocked = (roleId: string) => roleId === SUPER_ADMIN_ROLE_ID

export const accessOf = (access: AccessMap | undefined, featureId: string): AccessLevel =>
  levelOfCapabilities(capabilitiesOf(access, featureId))

const everything = (level: AccessLevel): Record<string, readonly Capability[]> =>
  Object.fromEntries(permissionFeatures.map((f) => [f.id, capabilitiesOfLevel(level)]))

/** The pages a department works in. `staffManage` are the sections where a team member, not only a lead, can change things. */
interface DepartmentScope {
  manage: readonly string[]
  view: readonly string[]
  staffManage: readonly string[]
}

const DEPARTMENT_SCOPE: Record<Department, DepartmentScope> = {
  EXECUTIVE: { manage: [], view: [], staffManage: [] },
  SALES: {
    manage: ['tenants', 'white-label'],
    view: ['commercial', 'pipeline-builder', 'communication', 'addons', 'support'],
    staffManage: ['tenants'],
  },
  MARKETING: {
    manage: ['communication'],
    view: ['tenants', 'white-label', 'addons'],
    staffManage: ['communication'],
  },
  ACCOUNTING: {
    manage: ['commercial'],
    view: ['tenants', 'white-label', 'compliance'],
    staffManage: ['commercial'],
  },
  DEVELOPMENT: {
    manage: ['infrastructure', 'ai', 'addons'],
    view: ['support', 'compliance', 'pipeline-builder'],
    staffManage: ['infrastructure'],
  },
  SUPPORT: {
    manage: ['support'],
    view: ['tenants', 'communication'],
    staffManage: ['support'],
  },
}

/** Everyone in the organisation can read the platform Overview. */
const OVERVIEW = '/super-admin/dashboard'

/**
 * The access a role starts with, from its department and level. A manager or team lead manages the department's
 * sections and views the related ones; a team member views them and only manages the sections of their daily work. The
 * Executive level has everything. Identity and role pages (Users and Team Management, Global Role and Permissions) and
 * the other platform pages are for the Executive level only. It is a starting point: a person who sets up a role can
 * change every page.
 */
export function suggestedAccess(role: Pick<StaffRole, 'department' | 'level'>): AccessMap {
  if (role.level === 'EXECUTIVE') return everything('MANAGE')
  const scope = DEPARTMENT_SCOPE[role.department]
  const access: Record<string, readonly Capability[]> = {}
  const give = (sectionIds: readonly string[], level: AccessLevel) => {
    for (const section of permissionSections)
      if (sectionIds.includes(section.id))
        for (const f of section.features) access[f.id] = capabilitiesOfLevel(level)
  }
  give(scope.view, 'VIEW')
  give(scope.manage, role.level === 'STAFF' ? 'VIEW' : 'MANAGE')
  if (role.level === 'STAFF') give(scope.staffManage, 'MANAGE')
  if (permissionFeatures.some((f) => f.id === OVERVIEW)) access[OVERVIEW] = capabilitiesOfLevel('VIEW')
  return access
}

export const permissionFor = (role: StaffRole): StaffPermission => ({
  id: role.id,
  access: roleIsLocked(role.id) ? everything('MANAGE') : suggestedAccess(role),
})

/** The sample permission of every sample role. A stable list, as the data layer needs. */
export const staffPermissions: readonly StaffPermission[] = staffRoles.map(permissionFor)

export interface AccessCounts {
  /** Pages with all three switches on. */
  manage: number
  /** Pages that can only be read. */
  view: number
  /** Pages that can be read and also written or edited, but not both. */
  partial: number
  none: number
}

/** How many pages a role has full, read-only, partial and no access to. Pages that no longer exist are not counted. */
export function countAccess(access: AccessMap | undefined): AccessCounts {
  const counts = { manage: 0, view: 0, partial: 0, none: 0 }
  for (const f of permissionFeatures) {
    const level = accessOf(access, f.id)
    if (level === 'MANAGE') counts.manage += 1
    else if (level === 'VIEW') counts.view += 1
    else if (level === 'PARTIAL') counts.partial += 1
    else counts.none += 1
  }
  return counts
}

/** The same access with the switches of one page replaced. A page with none on is dropped from the map. */
export function withCapabilities(
  access: AccessMap,
  featureId: string,
  caps: readonly Capability[],
): AccessMap {
  const next = { ...access }
  // Write and Edit need Read.
  const kept = caps.includes('READ') ? CAPABILITIES.filter((c) => caps.includes(c)) : []
  if (kept.length === 0) delete next[featureId]
  else next[featureId] = kept
  return next
}

/**
 * The same access with one switch of one page turned on or off. Turning Read off turns Write and Edit off; turning
 * Write or Edit on turns Read on.
 */
export function withCapability(
  access: AccessMap,
  featureId: string,
  capability: Capability,
  on: boolean,
): AccessMap {
  const current = capabilitiesOf(access, featureId)
  const next: readonly Capability[] = on
    ? [...new Set<Capability>([...current, capability, 'READ'])]
    : capability === 'READ'
      ? []
      : current.filter((c) => c !== capability)
  return withCapabilities(access, featureId, next)
}

/** The same access with every page of a section having one switch turned on or off. */
export function withSectionCapability(
  access: AccessMap,
  sectionId: string,
  capability: Capability,
  on: boolean,
): AccessMap {
  const section = permissionSections.find((x) => x.id === sectionId)
  return (section?.features ?? []).reduce((acc, f) => withCapability(acc, f.id, capability, on), access)
}

/** The same access with one page set to a level: none, read only, or full. */
export function withAccess(access: AccessMap, featureId: string, level: AccessLevel): AccessMap {
  return withCapabilities(access, featureId, capabilitiesOfLevel(level))
}

/** The same access with every page of a section set to one level. */
export function withSectionAccess(access: AccessMap, sectionId: string, level: AccessLevel): AccessMap {
  const section = permissionSections.find((x) => x.id === sectionId)
  return (section?.features ?? []).reduce((acc, f) => withAccess(acc, f.id, level), access)
}

/** Whether two access maps have the same switches on for every page. */
export const sameAccess = (a: AccessMap, b: AccessMap) =>
  permissionFeatures.every((f) => capabilitiesOf(a, f.id).join() === capabilitiesOf(b, f.id).join())
