import { z } from 'zod'
import type { OrgProfile, AiToggles, HitlRequired } from '@/redux/team-admin/organization-slice'

export const BUSINESS_TYPE_LABEL: Record<string, string> = {
  MORTGAGE_BROKER: 'Mortgage broker',
  REALTOR_BROKERAGE: 'Realtor brokerage',
  DIRECT_LENDER: 'Direct lender',
  HYBRID: 'Mortgage and realty',
}

export const TENANT_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Active',
  TRIAL: 'Trial',
  SUSPENDED: 'Suspended',
}

export const COUNTRIES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'US', label: 'United States' },
  { value: 'CA', label: 'Canada' },
  { value: 'GB', label: 'United Kingdom' },
  { value: 'AU', label: 'Australia' },
]

/** The time zones an organization can pick, by their IANA name. */
export const TIME_ZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'America/New_York', label: 'Eastern Time (New York)' },
  { value: 'America/Chicago', label: 'Central Time (Chicago)' },
  { value: 'America/Denver', label: 'Mountain Time (Denver)' },
  { value: 'America/Phoenix', label: 'Mountain Time, no daylight saving (Phoenix)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (Los Angeles)' },
  { value: 'America/Anchorage', label: 'Alaska Time (Anchorage)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time (Honolulu)' },
  { value: 'America/Toronto', label: 'Eastern Time (Toronto)' },
  { value: 'America/Vancouver', label: 'Pacific Time (Vancouver)' },
  { value: 'Europe/London', label: 'London' },
  { value: 'Australia/Sydney', label: 'Sydney' },
]

export const timeZoneLabel = (zone: string) => TIME_ZONES.find((z) => z.value === zone)?.label ?? zone
export const countryLabel = (code: string) => COUNTRIES.find((c) => c.value === code)?.label ?? code

/** "bluepeak.example.com" as typed: a web address with a protocol, a path or capitals is cleaned to the bare name. */
export function cleanDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '')
}

const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/

/** The form of the profile, checked before it is saved. The domain must not belong to another organization. */
export const profileSchema = (takenDomains: ReadonlySet<string>) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter the organization’s name.')
      .max(80, 'The name can have up to 80 characters.'),
    primaryDomain: z
      .string()
      .transform(cleanDomain)
      .refine((d) => DOMAIN.test(d), 'Enter a web address such as example.com.')
      .refine((d) => !takenDomains.has(d), 'Another organization already uses this domain.'),
    timezone: z.string().refine((z0) => TIME_ZONES.some((t) => t.value === z0), 'Choose a time zone.'),
    city: z.string().trim().min(2, 'Enter the city.').max(60, 'The city can have up to 60 characters.'),
    state: z.string().trim().min(2, 'Enter the state or region.').max(40, 'Up to 40 characters.'),
    country: z.string().refine((c) => COUNTRIES.some((x) => x.value === c), 'Choose a country.'),
  })

export type ProfileForm = z.input<ReturnType<typeof profileSchema>>
export type ProfileValues = z.output<ReturnType<typeof profileSchema>>

export const profileToForm = (p: OrgProfile): ProfileForm => ({
  name: p.name,
  primaryDomain: p.primaryDomain,
  timezone: p.timezone,
  city: p.city,
  state: p.state,
  country: p.country,
})

/** The first error of each field, or an empty object when the form is good. */
export function profileErrors(form: ProfileForm, takenDomains: ReadonlySet<string>): Record<string, string> {
  const result = profileSchema(takenDomains).safeParse(form)
  if (result.success) return {}
  const out: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form')
    if (!out[key]) out[key] = issue.message
  }
  return out
}

/** The fields that differ between two profiles, with the old and the new value, for the audit log. */
export function profileChanges(
  before: OrgProfile,
  after: Pick<OrgProfile, 'name' | 'primaryDomain' | 'timezone' | 'city' | 'state' | 'country'>,
) {
  const keys = ['name', 'primaryDomain', 'timezone', 'city', 'state', 'country'] as const
  return keys
    .filter((k) => before[k] !== after[k])
    .map((k) => ({ field: k, oldValue: before[k], newValue: after[k] }))
}

// --- AI preferences --------------------------------------------------------------------------------------------------

export type AiToggleKey = keyof AiToggles
export type HitlKey = keyof HitlRequired

export interface AiToggleInfo {
  key: AiToggleKey
  label: string
  description: string
  /** The module the feature needs, or null when it comes with every plan. */
  moduleId: string | null
  moduleName: string | null
}

export const AI_TOGGLES: readonly AiToggleInfo[] = [
  {
    key: 'drafting',
    label: 'AI drafting',
    description: 'Writes text messages, emails and voicemail scripts for your team to review and send.',
    moduleId: 'module_ai_drafting',
    moduleName: 'AI Drafting & Recommendations',
  },
  {
    key: 'recommendations',
    label: 'Recommendations',
    description: 'Suggests the next best action, tasks and lenders or vendors to try.',
    moduleId: 'module_ai_drafting',
    moduleName: 'AI Drafting & Recommendations',
  },
  {
    key: 'nurtureBot',
    label: 'Nurture bot',
    description:
      'Keeps cold leads warm with follow-up messages, inside the contact’s consent and call rules.',
    moduleId: 'module_ai_nurture_bot',
    moduleName: 'AI Nurture Bot',
  },
  {
    key: 'communicationSummarization',
    label: 'Call and message summaries',
    description: 'Summarizes calls and conversations so the next person sees what happened.',
    moduleId: null,
    moduleName: null,
  },
  {
    key: 'aiVoice',
    label: 'AI voice calls',
    description: 'Lets the AI place scheduled calls once a person has approved them.',
    moduleId: 'module_ai_voice',
    moduleName: 'AI Voice',
  },
]

export interface HitlInfo {
  key: HitlKey
  label: string
  description: string
}

export const HITL_ITEMS: readonly HitlInfo[] = [
  {
    key: 'smsDrafts',
    label: 'Text message drafts',
    description: 'A person approves each AI text before it is sent.',
  },
  {
    key: 'emailDrafts',
    label: 'Email drafts',
    description: 'A person approves each AI email before it is sent.',
  },
  {
    key: 'voicemailScripts',
    label: 'Voicemail scripts',
    description: 'A person approves each AI voicemail script before it is used.',
  },
]

/** The rules the platform always applies to AI, whatever the organization chooses. */
export const PLATFORM_GUARDRAILS: readonly string[] = [
  'The AI never quotes an interest rate.',
  'The AI never makes an underwriting decision.',
  'The AI never gives legal advice.',
]

/** Whether a module lets its AI feature be switched: it must be on (active or on trial). */
export const moduleAllows = (status: string | null) => status === 'ACTIVE' || status === 'TRIAL'

/** The switches that differ between two sets, written in words for the audit log. */
export function toggleChanges<T extends Record<string, boolean>>(before: T, after: T, group: string) {
  return (Object.keys(after) as Array<keyof T & string>)
    .filter((k) => before[k] !== after[k])
    .map((k) => ({ field: `${group}.${k}`, oldValue: before[k], newValue: after[k] }))
}
