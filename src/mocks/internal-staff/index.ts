/**
 * The internal staff of the Super Admin organisation: the departments (teams) and the people who work in them.
 * This is the platform company's own staff, not the CRM users (Loan Officers, Realtors, Team Admins, White Label
 * Admins), who belong to tenants and are managed elsewhere. The data is common to both CRMs. It is sample data.
 */

export const DEPARTMENTS = [
  'EXECUTIVE',
  'SALES',
  'MARKETING',
  'ACCOUNTING',
  'DEVELOPMENT',
  'SUPPORT',
] as const
export type Department = (typeof DEPARTMENTS)[number]

export const DEPARTMENT_LABEL: Record<Department, string> = {
  EXECUTIVE: 'Executive',
  SALES: 'Sales',
  MARKETING: 'Marketing',
  ACCOUNTING: 'Accounting',
  DEVELOPMENT: 'Development',
  SUPPORT: 'Support',
}

export type RoleLevel = 'EXECUTIVE' | 'MANAGER' | 'LEAD' | 'STAFF'
export const ROLE_LEVEL_LABEL: Record<RoleLevel, string> = {
  EXECUTIVE: 'Executive',
  MANAGER: 'Manager',
  LEAD: 'Team lead',
  STAFF: 'Team member',
}

/** A job role of the internal staff. Each belongs to one department: a person with it belongs to a team of that department. */
export interface StaffRole {
  id: string
  name: string
  department: Department
  level: RoleLevel
  responsibilities: string
}

export const staffRoles: readonly StaffRole[] = [
  {
    id: 'staff_role_super_admin',
    name: 'Super Admin',
    department: 'EXECUTIVE',
    level: 'EXECUTIVE',
    responsibilities: 'Runs the platform: every tenant, CRM product, module, billing and compliance setting.',
  },
  {
    id: 'staff_role_sales_manager',
    name: 'Sales Manager',
    department: 'SALES',
    level: 'MANAGER',
    responsibilities: 'Owns the sales plan, pricing conversations and the sales team.',
  },
  {
    id: 'staff_role_sales_lead',
    name: 'Sales Team Lead',
    department: 'SALES',
    level: 'LEAD',
    responsibilities: 'Coaches sales executives and reviews the pipeline of new tenants.',
  },
  {
    id: 'staff_role_sales_executive',
    name: 'Sales Executive',
    department: 'SALES',
    level: 'STAFF',
    responsibilities: 'Demos the product and signs up new tenants and partners.',
  },
  {
    id: 'staff_role_marketing_manager',
    name: 'Marketing Manager',
    department: 'MARKETING',
    level: 'MANAGER',
    responsibilities: 'Owns campaigns, the website and lead generation for the platform.',
  },
  {
    id: 'staff_role_marketing_executive',
    name: 'Marketing Executive',
    department: 'MARKETING',
    level: 'STAFF',
    responsibilities: 'Runs campaigns, content and events.',
  },
  {
    id: 'staff_role_accounting_manager',
    name: 'Accounting Manager',
    department: 'ACCOUNTING',
    level: 'MANAGER',
    responsibilities: 'Owns invoicing, payouts, revenue reporting and the books.',
  },
  {
    id: 'staff_role_accountant',
    name: 'Accountant',
    department: 'ACCOUNTING',
    level: 'STAFF',
    responsibilities: 'Reconciles payments, prepares invoices and tracks costs.',
  },
  {
    id: 'staff_role_dev_lead',
    name: 'Development Team Lead',
    department: 'DEVELOPMENT',
    level: 'LEAD',
    responsibilities: 'Leads engineering, reviews code and plans releases.',
  },
  {
    id: 'staff_role_developer',
    name: 'Software Developer',
    department: 'DEVELOPMENT',
    level: 'STAFF',
    responsibilities: 'Builds and fixes the platform.',
  },
  {
    id: 'staff_role_support_specialist',
    name: 'Customer Support Specialist',
    department: 'SUPPORT',
    level: 'STAFF',
    responsibilities: 'Answers support tickets from tenants and resellers.',
  },
]

export type StaffTeamStatus = 'ACTIVE' | 'INACTIVE'

export interface StaffTeam {
  id: string
  name: string
  department: Department
  description: string
  /** The team's head: a member of the team, or null until one is chosen. */
  headUserId: string | null
  status: StaffTeamStatus
  createdAt: string
}

export const staffTeams: readonly StaffTeam[] = [
  {
    id: 'staff_team_executive',
    name: 'Executive Office',
    department: 'EXECUTIVE',
    description: 'The platform owners and operations leadership.',
    headUserId: 'user_001',
    status: 'ACTIVE',
    createdAt: '2025-10-01T15:00:00Z',
  },
  {
    id: 'staff_team_sales',
    name: 'Sales Team',
    department: 'SALES',
    description: 'Signs up new tenants, resellers and partners.',
    headUserId: 'staff_user_sales_manager',
    status: 'ACTIVE',
    createdAt: '2025-10-12T15:00:00Z',
  },
  {
    id: 'staff_team_marketing',
    name: 'Marketing Team',
    department: 'MARKETING',
    description: 'Campaigns, content and lead generation for the platform.',
    headUserId: 'staff_user_marketing_manager',
    status: 'ACTIVE',
    createdAt: '2025-10-12T15:00:00Z',
  },
  {
    id: 'staff_team_accounting',
    name: 'Accounting Team',
    department: 'ACCOUNTING',
    description: 'Invoicing, payouts, revenue and cost tracking.',
    headUserId: 'staff_user_accounting_manager',
    status: 'ACTIVE',
    createdAt: '2025-10-13T15:00:00Z',
  },
  {
    id: 'staff_team_development',
    name: 'Development Team',
    department: 'DEVELOPMENT',
    description: 'Builds, tests and releases the platform.',
    headUserId: 'staff_user_dev_lead',
    status: 'ACTIVE',
    createdAt: '2025-10-14T15:00:00Z',
  },
  {
    id: 'staff_team_support',
    name: 'Support Team',
    department: 'SUPPORT',
    description: 'Handles tickets and escalations from tenants and resellers.',
    headUserId: 'user_007',
    status: 'ACTIVE',
    createdAt: '2025-10-19T15:00:00Z',
  },
  {
    id: 'staff_team_partnerships',
    name: 'Partnerships Sales Team',
    department: 'SALES',
    description: 'Not staffed yet: planned team for reseller partnerships.',
    headUserId: null,
    status: 'INACTIVE',
    createdAt: '2026-09-02T15:00:00Z',
  },
]

export const STAFF_USER_STATUSES = ['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED'] as const
export type StaffUserStatus = (typeof STAFF_USER_STATUSES)[number]

export interface StaffUser {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  jobTitle: string
  roleId: string
  teamId: string
  status: StaffUserStatus
  mfaEnabled: boolean
  timezone: string
  lastLoginAt: string | null
  createdAt: string
}

const person = (
  id: string,
  firstName: string,
  lastName: string,
  phone: string,
  jobTitle: string,
  roleId: string,
  teamId: string,
  status: StaffUserStatus,
  created: string,
  lastLoginAt: string | null,
  mfaEnabled = true,
): StaffUser => ({
  id,
  firstName,
  lastName,
  email: `${firstName}.${lastName}@crm-platform.example.com`.toLowerCase(),
  phone,
  jobTitle,
  roleId,
  teamId,
  status,
  mfaEnabled,
  timezone: 'America/New_York',
  lastLoginAt,
  createdAt: created,
})

const SA = 'staff_role_super_admin'
export const staffUsers: readonly StaffUser[] = [
  // The platform staff of the generated data keep their ids, so the other pages (support assignees, audit actors) agree.
  {
    ...person(
      'user_001',
      'Avery',
      'Lindqvist',
      '+1-303-555-0103',
      'Platform Owner',
      SA,
      'staff_team_executive',
      'ACTIVE',
      '2025-10-01T15:00:00Z',
      '2026-10-20T12:58:00Z',
    ),
  },
  {
    ...person(
      'user_002',
      'Marcus',
      'Osei',
      '+1-303-555-0104',
      'Platform Operations Lead',
      SA,
      'staff_team_executive',
      'ACTIVE',
      '2025-10-07T15:00:00Z',
      '2026-10-19T13:29:30Z',
    ),
  },
  person(
    'staff_user_sales_manager',
    'Jordan',
    'Reyes',
    '+1-303-555-0121',
    'Head of Sales',
    'staff_role_sales_manager',
    'staff_team_sales',
    'ACTIVE',
    '2025-10-14T15:00:00Z',
    '2026-10-20T11:02:00Z',
  ),
  person(
    'staff_user_sales_lead',
    'Priya',
    'Shah',
    '+1-303-555-0122',
    'Senior Sales Lead',
    'staff_role_sales_lead',
    'staff_team_sales',
    'ACTIVE',
    '2025-11-03T15:00:00Z',
    '2026-10-20T10:15:00Z',
  ),
  person(
    'staff_user_sales_exec_1',
    'Liam',
    'Foster',
    '+1-303-555-0123',
    'Account Executive',
    'staff_role_sales_executive',
    'staff_team_sales',
    'ACTIVE',
    '2026-01-12T15:00:00Z',
    '2026-10-19T16:40:00Z',
  ),
  person(
    'staff_user_sales_exec_2',
    'Maya',
    'Chen',
    '+1-303-555-0124',
    'Account Executive',
    'staff_role_sales_executive',
    'staff_team_sales',
    'INVITED',
    '2026-10-15T15:00:00Z',
    null,
    false,
  ),
  person(
    'staff_user_marketing_manager',
    'Sofia',
    'Marin',
    '+1-303-555-0131',
    'Head of Marketing',
    'staff_role_marketing_manager',
    'staff_team_marketing',
    'ACTIVE',
    '2025-10-20T15:00:00Z',
    '2026-10-20T09:30:00Z',
  ),
  person(
    'staff_user_marketing_exec_1',
    'Noah',
    'Patel',
    '+1-303-555-0132',
    'Content Marketer',
    'staff_role_marketing_executive',
    'staff_team_marketing',
    'ACTIVE',
    '2026-02-02T15:00:00Z',
    '2026-10-19T14:05:00Z',
  ),
  person(
    'staff_user_marketing_exec_2',
    'Isla',
    'Brooks',
    '+1-303-555-0133',
    'Events Marketer',
    'staff_role_marketing_executive',
    'staff_team_marketing',
    'SUSPENDED',
    '2026-03-16T15:00:00Z',
    '2026-09-30T13:00:00Z',
  ),
  person(
    'staff_user_accounting_manager',
    'Henry',
    'Walsh',
    '+1-303-555-0141',
    'Finance Manager',
    'staff_role_accounting_manager',
    'staff_team_accounting',
    'ACTIVE',
    '2025-10-13T15:00:00Z',
    '2026-10-20T08:55:00Z',
  ),
  {
    ...person(
      'user_003',
      'Dana',
      'Whitfield',
      '+1-303-555-0105',
      'Accounting Specialist',
      'staff_role_accountant',
      'staff_team_accounting',
      'ACTIVE',
      '2025-10-13T15:00:00Z',
      '2026-10-18T15:10:00Z',
    ),
  },
  person(
    'staff_user_accountant_2',
    'Zoe',
    'Park',
    '+1-303-555-0142',
    'Billing Accountant',
    'staff_role_accountant',
    'staff_team_accounting',
    'ACTIVE',
    '2026-04-06T15:00:00Z',
    '2026-10-17T12:20:00Z',
  ),
  person(
    'staff_user_dev_lead',
    'Ethan',
    'Calloway',
    '+1-303-555-0151',
    'Engineering Lead',
    'staff_role_dev_lead',
    'staff_team_development',
    'ACTIVE',
    '2025-10-14T15:00:00Z',
    '2026-10-20T13:10:00Z',
  ),
  person(
    'staff_user_dev_1',
    'Aisha',
    'Rahman',
    '+1-303-555-0152',
    'Backend Developer',
    'staff_role_developer',
    'staff_team_development',
    'ACTIVE',
    '2025-12-01T15:00:00Z',
    '2026-10-20T12:30:00Z',
  ),
  person(
    'staff_user_dev_2',
    'Lucas',
    'Reyes',
    '+1-303-555-0153',
    'Frontend Developer',
    'staff_role_developer',
    'staff_team_development',
    'ACTIVE',
    '2026-02-23T15:00:00Z',
    '2026-10-20T12:45:00Z',
  ),
  person(
    'staff_user_dev_3',
    'Grace',
    'Kim',
    '+1-303-555-0154',
    'QA Engineer',
    'staff_role_developer',
    'staff_team_development',
    'DEACTIVATED',
    '2026-05-04T15:00:00Z',
    '2026-08-28T10:00:00Z',
  ),
  {
    ...person(
      'user_007',
      'Kenji',
      'Morales',
      '+1-303-555-0106',
      'Customer Support Specialist',
      'staff_role_support_specialist',
      'staff_team_support',
      'ACTIVE',
      '2025-10-19T15:00:00Z',
      '2026-10-17T12:25:00Z',
    ),
  },
]
