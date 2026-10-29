import type { Contact } from '@/mocks/communication/types'

/**
 * The variables a template can use, as the generated templates name them (`communication-templates.placeholders`).
 * The two billing variables, `amount` and `invoiceNumber`, belong to platform billing emails and are not offered here.
 */
export const PLACEHOLDERS = [
  { name: 'firstName', description: "The contact's first name" },
  { name: 'agentName', description: "The sender's name" },
  { name: 'agentPhone', description: "The sender's phone number" },
  { name: 'consentLink', description: 'Link to the consent page' },
  { name: 'milestone', description: 'The loan or transaction milestone' },
  { name: 'conditionTitle', description: 'The title of a loan condition' },
  { name: 'dueDate', description: 'A due date' },
  { name: 'propertyAddress', description: 'The property address' },
  { name: 'link', description: 'A link to follow' },
  { name: 'area', description: 'The neighborhood or market area' },
] as const

export type PlaceholderName = (typeof PLACEHOLDERS)[number]['name']

const KNOWN = new Set<string>(PLACEHOLDERS.map((p) => p.name))
const PATTERN = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g

/** Every variable named in a text, once each, in the order they first appear. */
export function placeholdersIn(text: string): string[] {
  return [...new Set([...text.matchAll(PATTERN)].map((m) => m[1]))]
}

/** The variables in a text that are not in the documented list. */
export const unknownPlaceholders = (text: string) => placeholdersIn(text).filter((name) => !KNOWN.has(name))

/** Whether the braces of a text are balanced, so `{{firstName}` is caught. */
export function hasBrokenBraces(text: string): boolean {
  const open = (text.match(/\{\{/g) ?? []).length
  const close = (text.match(/\}\}/g) ?? []).length
  const stray = text.replace(PATTERN, '').match(/[{}]/g)
  return open !== close || stray !== null
}

/** Sample values for a preview, or the real ones for a contact and sender. */
export function sampleValues(
  contact?: Pick<Contact, 'firstName' | 'record'>,
  agentName?: string,
): Record<string, string> {
  return {
    firstName: contact?.firstName ?? 'Alex',
    agentName: agentName ?? 'Sofia Martinez',
    agentPhone: '303-555-0105',
    consentLink: 'https://consent.example.com/mock/r/1',
    milestone: 'Appraisal received',
    conditionTitle: 'Verification of employment',
    dueDate: 'Friday, Oct 30',
    propertyAddress: contact?.record?.label.split('·')[1]?.trim() ?? '88 Larch Ave',
    link: 'https://example.com/mock/link',
    area: 'Denver metro',
  }
}

/** A text with each known variable replaced. A variable with no value is left as it is, so it stays visible. */
export function renderTemplate(text: string, values: Record<string, string>): string {
  return text.replace(PATTERN, (whole, name: string) => values[name] ?? whole)
}
