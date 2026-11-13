import { z } from 'zod'
import { consentDisclosureVersions, consentRecords, type ConsentRecord } from '@/mocks/modules/compliance'

/** A consent disclosure version: the text a contact agrees to, the channels it covers and how long that consent holds. */
export interface Disclosure {
  id: string
  /** The organization that owns it, or null for a platform version, which is shared and is never changed by an organization. */
  tenantId: string | null
  version: string
  channels: string[]
  summary: string
  effectiveFrom: string
  effectiveTo: string | null
  status: string
  validityMonths: number
  publishedByUserId: string
}

/** Who may add a disclosure version, and who may change one. */
export const CREATE_DISCLOSURE_PERMISSION = 'consent_disclosure:create'
export const UPDATE_DISCLOSURE_PERMISSION = 'consent_disclosure:update'

/** The channels a consent can be for, as the Consent Vault records them. */
export const DISCLOSURE_CHANNELS = [
  'SMS',
  'CALL',
  'EMAIL',
  'RECORDING',
  'AI_VOICE',
  'DOC_SHARING',
  'SCREEN_CONTROL',
] as const
export const DISCLOSURE_STATUSES = ['ACTIVE', 'RETIRED'] as const
export const MAX_VALIDITY_MONTHS = 60

/** The words for each channel in the vault: a phone call and an AI call are told apart, as are a text and an email. */
export const VAULT_CHANNEL_LABEL: Record<string, string> = {
  EMAIL: 'Email',
  SMS: 'Text message',
  CALL: 'Phone call',
  RECORDING: 'Call recording',
  AI_VOICE: 'AI call',
  DOC_SHARING: 'Document sharing',
  SCREEN_CONTROL: 'Screen control',
}
export const vaultChannelLabel = (channel: string) => VAULT_CHANNEL_LABEL[channel] ?? channel

// --- What is kept in this tab ----------------------------------------------------------------------------------------------

/** The disclosure versions an organization added or changed in this browser tab, over the sample ones. */
export interface DisclosureState {
  added: Disclosure[]
  /** Fields changed on a version, by version id. They apply to a sample version of the organization as well as to an added one. */
  edits: Record<string, Partial<Disclosure>>
}
export const emptyDisclosures = (): DisclosureState => ({ added: [], edits: {} })

/** The sample versions and the added ones, with the changes put over them. */
export function mergeDisclosures(
  state: DisclosureState,
  sample: readonly Disclosure[] = consentDisclosureVersions,
): Disclosure[] {
  return [...sample, ...state.added].map((v) => {
    const changes = state.edits[v.id]
    return changes ? ({ ...v, ...changes } as Disclosure) : v
  })
}

/** The versions an organization can use: the platform's own and its own. */
export const versionsOfTenant = (all: readonly Disclosure[], tenantId: string) =>
  all
    .filter((v) => v.tenantId === null || v.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.effectiveFrom) - Date.parse(a.effectiveFrom))

/** A version is changed only by the organization that owns it: a platform version belongs to the platform. */
export const ownsVersion = (version: Pick<Disclosure, 'tenantId'>, tenantId: string) =>
  version.tenantId !== null && version.tenantId === tenantId

/** Whether the name is already used by a version this organization can see (the platform's or its own). Case does not matter. */
export function versionNameTaken(
  name: string,
  tenantId: string,
  all: readonly Disclosure[],
  exceptId?: string,
): boolean {
  const wanted = name.trim().toLowerCase()
  return all.some(
    (v) =>
      v.id !== exceptId &&
      (v.tenantId === null || v.tenantId === tenantId) &&
      v.version.trim().toLowerCase() === wanted,
  )
}

/** The id after the highest `consent_version_NNN` there is. */
export function nextDisclosureId(all: readonly Disclosure[]): string {
  const highest = all.reduce((n, v) => Math.max(n, Number(/^consent_version_(\d+)$/.exec(v.id)?.[1] ?? 0)), 0)
  return `consent_version_${String(highest + 1).padStart(3, '0')}`
}

// --- Where a version is used ----------------------------------------------------------------------------------------------

export interface DisclosureUsage {
  total: number
  granted: number
  revoked: number
  expired: number
}

/** The consent records that agreed to a version. Pass a tenant to count only that organization's records. */
export function usageOf(
  versionId: string,
  tenantId: string | null = null,
  records: readonly Pick<ConsentRecord, 'disclosureVersionId' | 'tenantId' | 'status'>[] = consentRecords,
): DisclosureUsage {
  const used = records.filter(
    (r) => r.disclosureVersionId === versionId && (tenantId === null || r.tenantId === tenantId),
  )
  return {
    total: used.length,
    granted: used.filter((r) => r.status === 'GRANTED').length,
    revoked: used.filter((r) => r.status === 'REVOKED').length,
    expired: used.filter((r) => r.status === 'EXPIRED').length,
  }
}

type Editable =
  'version' | 'summary' | 'channels' | 'validityMonths' | 'effectiveFrom' | 'effectiveTo' | 'status'

/**
 * The fields of a version that cannot change. Consent records are proof of what a contact agreed to, so once any record
 * points at a version its name, text, channels and how long it holds stay as they were: a new text is a new version. Its
 * start and end dates and its status can still change, which is how a version is retired.
 */
export function lockedFields(totalUses: number): readonly Editable[] {
  return totalUses > 0 ? ['version', 'summary', 'channels', 'validityMonths'] : []
}

// --- The form ---------------------------------------------------------------------------------------------------------------

const DATE = /^\d{4}-\d{2}-\d{2}$/
/** A date that is on the calendar: 2026-02-30 and 2026-13-01 are not. */
const realDate = (v: string) => {
  if (!DATE.test(v)) return false
  const time = Date.parse(`${v}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === v
}

export const disclosureSchema = z
  .object({
    version: z
      .string()
      .trim()
      .min(2, 'Enter a version name, such as v2026.2')
      .max(24, 'Use 24 characters or fewer')
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'Use letters, numbers, dots, dashes or underscores'),
    status: z.enum(DISCLOSURE_STATUSES, { message: 'Choose the status' }),
    summary: z
      .string()
      .trim()
      .min(20, 'Write at least 20 characters: this is what the contact agrees to')
      .max(500, 'Use 500 characters or fewer'),
    channels: z.array(z.enum(DISCLOSURE_CHANNELS)).min(1, 'Choose at least one channel'),
    validityMonths: z
      .string()
      .trim()
      .regex(/^\d{1,2}$/, 'Enter a whole number of months')
      .refine(
        (v) => Number(v) >= 1 && Number(v) <= MAX_VALIDITY_MONTHS,
        `Use 1 to ${MAX_VALIDITY_MONTHS} months`,
      ),
    effectiveFrom: z.string().refine(realDate, 'Enter the date it starts, such as 2026-12-01'),
    effectiveTo: z.string().refine((v) => v === '' || realDate(v), 'Use a date such as 2026-12-31'),
  })
  .superRefine((v, ctx) => {
    if (
      realDate(v.effectiveFrom) &&
      v.effectiveTo !== '' &&
      realDate(v.effectiveTo) &&
      v.effectiveTo < v.effectiveFrom
    )
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveTo'],
        message: 'The end date is before the start date',
      })
  })
export type DisclosureInput = z.input<typeof disclosureSchema>
export type DisclosureValues = z.output<typeof disclosureSchema>

const inOrder = (channels: readonly string[]) =>
  DISCLOSURE_CHANNELS.filter((c) => channels.includes(c)) as string[]

export const newDisclosureDefaults = (today: string): DisclosureInput => ({
  version: '',
  status: 'ACTIVE',
  summary: '',
  channels: [],
  validityMonths: '12',
  effectiveFrom: today,
  effectiveTo: '',
})

/** The form filled with what the version holds now. */
export function editDisclosureDefaults(v: Disclosure): DisclosureInput {
  return {
    version: v.version,
    status: v.status === 'RETIRED' ? 'RETIRED' : 'ACTIVE',
    summary: v.summary,
    channels: inOrder(v.channels) as DisclosureInput['channels'],
    validityMonths: String(v.validityMonths),
    effectiveFrom: v.effectiveFrom,
    effectiveTo: v.effectiveTo ?? '',
  }
}

/** A new version of an organization, from the form. */
export function buildDisclosure(args: {
  values: DisclosureValues
  id: string
  tenantId: string
  userId: string
}): Disclosure {
  const { values } = args
  return {
    id: args.id,
    tenantId: args.tenantId,
    version: values.version,
    channels: inOrder(values.channels),
    summary: values.summary,
    effectiveFrom: values.effectiveFrom,
    effectiveTo: values.effectiveTo === '' ? null : values.effectiveTo,
    status: values.status,
    validityMonths: Number(values.validityMonths),
    publishedByUserId: args.userId,
  } as Disclosure
}

export interface DisclosureChange {
  field: string
  oldValue: unknown
  newValue: unknown
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** What an edit changes on a version: only the fields that differ and are not locked, so saving the form untouched changes nothing. */
export function disclosureChanges(
  existing: Disclosure,
  values: DisclosureValues,
  locked: readonly string[],
): { changes: Partial<Disclosure>; list: DisclosureChange[] } {
  const next: Record<Editable, unknown> = {
    version: values.version,
    summary: values.summary,
    channels: inOrder(values.channels),
    validityMonths: Number(values.validityMonths),
    effectiveFrom: values.effectiveFrom,
    effectiveTo: values.effectiveTo === '' ? null : values.effectiveTo,
    status: values.status,
  }
  const current = existing as unknown as Record<string, unknown>
  const changes: Record<string, unknown> = {}
  const list: DisclosureChange[] = []
  for (const [field, value] of Object.entries(next)) {
    if (locked.includes(field) || same(current[field], value)) continue
    changes[field] = value
    list.push({ field, oldValue: current[field] ?? null, newValue: value })
  }
  return { changes: changes as Partial<Disclosure>, list }
}

/** Keeps only the fields of an edit that may change: never the id, the owner or the publisher, and never a locked field. */
export function allowedChanges(changes: Partial<Disclosure>, locked: readonly string[]): Partial<Disclosure> {
  const allowed: Editable[] = [
    'version',
    'summary',
    'channels',
    'validityMonths',
    'effectiveFrom',
    'effectiveTo',
    'status',
  ]
  return Object.fromEntries(
    Object.entries(changes).filter(
      ([field]) => (allowed as string[]).includes(field) && !locked.includes(field),
    ),
  ) as Partial<Disclosure>
}
