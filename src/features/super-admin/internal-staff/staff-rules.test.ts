import { describe, expect, it } from 'vitest'
import {
  crmRoleName,
  emailTaken,
  roleNameTaken,
  fullName,
  membersOf,
  roleFitsTeam,
  teamDeactivationProblem,
  teamNameTaken,
  userChangeProblem,
} from '@/features/super-admin/internal-staff/staff-rules'
import { DEPARTMENTS, staffRoles, staffTeams, staffUsers } from '@/mocks/internal-staff'

const role = (id: string) => staffRoles.find((r) => r.id === id)
const team = (id: string) => staffTeams.find((t) => t.id === id)
const ACTING = 'user_001'

describe('internal staff sample data', () => {
  it('has unique ids and emails', () => {
    for (const rows of [staffRoles, staffTeams, staffUsers])
      expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
    expect(new Set(staffUsers.map((u) => u.email)).size).toBe(staffUsers.length)
  })

  it('has the internal departments and the example job roles', () => {
    expect(staffTeams.map((t) => t.name)).toEqual(
      expect.arrayContaining(['Sales Team', 'Marketing Team', 'Accounting Team', 'Development Team']),
    )
    expect(staffRoles.map((r) => r.name)).toEqual(
      expect.arrayContaining([
        'Super Admin',
        'Sales Manager',
        'Sales Team Lead',
        'Sales Executive',
        'Marketing Manager',
        'Marketing Executive',
        'Accounting Manager',
        'Accountant',
        'Development Team Lead',
        'Software Developer',
      ]),
    )
  })

  it('has no CRM role: those belong to the tenant and partner pages', () => {
    const text = [...staffRoles, ...staffTeams]
      .map((r) => `${r.name} ${r.id}`)
      .join(' ')
      .toLowerCase()
    for (const crmRole of ['loan officer', 'realtor', 'team admin', 'white label'])
      expect(text, crmRole).not.toContain(crmRole)
    for (const u of staffUsers) expect(u.email.endsWith('@crm-platform.example.com')).toBe(true)
  })

  it('puts every user in a real team with a role of the same department', () => {
    for (const u of staffUsers) {
      expect(team(u.teamId), u.id).toBeDefined()
      expect(role(u.roleId), u.id).toBeDefined()
      expect(roleFitsTeam(role(u.roleId), team(u.teamId)), `${fullName(u)} in ${u.teamId}`).toBe(true)
    }
  })

  it('gives every team a head who is an active member of it, except a team with nobody', () => {
    for (const t of staffTeams) {
      if (t.headUserId === null) {
        expect(membersOf(staffUsers, t.id), t.id).toEqual([])
        continue
      }
      const head = staffUsers.find((u) => u.id === t.headUserId)
      expect(head?.teamId, t.id).toBe(t.id)
      expect(head?.status, t.id).toBe('ACTIVE')
    }
  })

  it('keeps an active Super Admin, uses known departments and has no team that is inactive with live members', () => {
    expect(staffUsers.some((u) => u.roleId === 'staff_role_super_admin' && u.status === 'ACTIVE')).toBe(true)
    for (const x of [...staffRoles, ...staffTeams]) expect(DEPARTMENTS).toContain(x.department)
    for (const t of staffTeams.filter((x) => x.status === 'INACTIVE'))
      expect(teamDeactivationProblem(staffUsers, t.id)).toBeNull()
  })
})

describe('roleFitsTeam', () => {
  it('needs the same department', () => {
    expect(roleFitsTeam(role('staff_role_accountant'), team('staff_team_accounting'))).toBe(true)
    expect(roleFitsTeam(role('staff_role_accountant'), team('staff_team_sales'))).toBe(false)
  })
  it('is false when either side is missing', () => {
    expect(roleFitsTeam(undefined, team('staff_team_sales'))).toBe(false)
    expect(roleFitsTeam(role('staff_role_sales_manager'), undefined)).toBe(false)
  })
})

describe('emailTaken and teamNameTaken', () => {
  it('ignore case and spaces, and skip the record being edited', () => {
    const user = staffUsers[2]
    expect(emailTaken(staffUsers, `  ${user.email.toUpperCase()} `)).toBe(true)
    expect(emailTaken(staffUsers, user.email, user.id)).toBe(false)
    expect(emailTaken(staffUsers, 'nobody@crm-platform.example.com')).toBe(false)
    expect(teamNameTaken(staffTeams, ' sales team ')).toBe(true)
    expect(teamNameTaken(staffTeams, 'Sales Team', 'staff_team_sales')).toBe(false)
    expect(teamNameTaken(staffTeams, 'Legal Team')).toBe(false)
  })
})

describe('userChangeProblem', () => {
  it('refuses an unknown user', () => {
    expect(userChangeProblem(staffUsers, 'nope', { status: 'SUSPENDED' }, ACTING)).toMatch(/does not exist/)
  })

  it('refuses to suspend or deactivate yourself, but lets you edit your role to stay Super Admin', () => {
    expect(userChangeProblem(staffUsers, ACTING, { status: 'SUSPENDED' }, ACTING)).toMatch(/your own account/)
    expect(userChangeProblem(staffUsers, ACTING, { status: 'DEACTIVATED' }, ACTING)).toMatch(
      /your own account/,
    )
    expect(userChangeProblem(staffUsers, ACTING, { roleId: 'staff_role_super_admin' }, ACTING)).toBeNull()
  })

  it('lets another Super Admin go while a second remains', () => {
    expect(userChangeProblem(staffUsers, 'user_002', { status: 'SUSPENDED' }, ACTING)).toBeNull()
    expect(
      userChangeProblem(staffUsers, 'user_002', { roleId: 'staff_role_sales_manager' }, ACTING),
    ).toBeNull()
  })

  it('keeps one active Super Admin: not the last one by status or by role', () => {
    const onlyOne = staffUsers.map((u) => (u.id === 'user_002' ? { ...u, status: 'SUSPENDED' as const } : u))
    expect(userChangeProblem(onlyOne, ACTING, { roleId: 'staff_role_sales_manager' }, 'user_002')).toMatch(
      /At least one active Super Admin/,
    )
    expect(userChangeProblem(onlyOne, ACTING, { status: 'DEACTIVATED' }, 'user_002')).toMatch(/At least one/)
  })

  it('allows activating, and changes to people who are not Super Admins', () => {
    expect(userChangeProblem(staffUsers, 'staff_user_sales_exec_2', { status: 'ACTIVE' }, ACTING)).toBeNull()
    expect(userChangeProblem(staffUsers, 'staff_user_dev_1', { status: 'DEACTIVATED' }, ACTING)).toBeNull()
  })
})

describe('teamDeactivationProblem', () => {
  it('blocks a team with active or invited people and says how many', () => {
    expect(teamDeactivationProblem(staffUsers, 'staff_team_sales')).toMatch(
      /^4 active or invited people belong/,
    )
    const one = staffUsers.filter((u) => u.teamId !== 'staff_team_support' || u.id === 'user_007')
    expect(teamDeactivationProblem(one, 'staff_team_support')).toMatch(/^1 active or invited person belongs/)
  })

  it('does not count suspended or deactivated people, and allows an empty team', () => {
    const gone = staffUsers.map((u) =>
      u.teamId === 'staff_team_support' ? { ...u, status: 'DEACTIVATED' as const } : u,
    )
    expect(teamDeactivationProblem(gone, 'staff_team_support')).toBeNull()
    expect(teamDeactivationProblem(staffUsers, 'staff_team_partnerships')).toBeNull()
  })
})

describe('roleNameTaken and crmRoleName', () => {
  it('ignores case and spaces, and skips the role being edited', () => {
    expect(roleNameTaken(staffRoles, '  sales MANAGER ')).toBe(true)
    expect(roleNameTaken(staffRoles, 'Sales Manager', 'staff_role_sales_manager')).toBe(false)
    expect(roleNameTaken(staffRoles, 'Legal Counsel')).toBe(false)
  })

  it('recognises the CRM roles, which do not belong to the internal staff', () => {
    for (const name of ['Loan Officer', ' realtor ', 'TEAM ADMIN', 'White Label Admin'])
      expect(crmRoleName(name), name).toBe(true)
    expect(crmRoleName('Sales Manager')).toBe(false)
  })
})
