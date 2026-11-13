import { ROLE_LABEL, type AppRole } from '@/lib/auth/roles'

/**
 * Mock accounts for trying each role's login (src/mocks/27-authentication). Every mock account shares
 * this fictional demo password. Remove this file when the real login replaces the mock one.
 */
export const DEMO_PASSWORD = 'Demo@CRM2026!'

export interface DemoAccount {
  role: AppRole
  label: string
  email: string
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    role: 'super-admin',
    label: ROLE_LABEL['super-admin'],
    email: 'avery.lindqvist@crm-platform.example.com',
  },
  {
    role: 'white-label-admin',
    label: ROLE_LABEL['white-label-admin'],
    email: 'priya.raman@reseller001.example.com',
  },
  // Two Team Admin accounts, one per CRM: BluePeak is a Mortgage-only organization, Keystone a Realtor-only one.
  { role: 'team-admin', label: 'Team Admin Mortgage', email: 'emily.carter@bluepeak.example.com' },
  { role: 'team-admin', label: 'Team Admin Realtor', email: 'rachel.donovan@keystonerealty.example.com' },
]
