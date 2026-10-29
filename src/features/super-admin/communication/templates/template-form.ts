import { z } from 'zod'
import {
  hasBrokenBraces,
  unknownPlaceholders,
} from '@/features/super-admin/communication/shared/placeholders'
import type { CrmModule } from '@/lib/crm-module'
import type { Template } from '@/mocks/communication/types'

/** The categories of the generated templates that apply to each CRM. */
export const CATEGORIES: Record<CrmModule, readonly string[]> = {
  mortgage: ['CONSENT', 'SPEED_TO_LEAD', 'MILESTONE', 'CONDITION', 'RE_ENGAGEMENT', 'NURTURE'],
  realtor: [
    'CONSENT',
    'SPEED_TO_LEAD',
    'DEADLINE',
    'SHOWING',
    'OPEN_HOUSE',
    'NEWSLETTER',
    'RE_ENGAGEMENT',
    'NURTURE',
  ],
}

export const templateSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(80, 'Keep the name to 80 characters or fewer'),
    channel: z.enum(['SMS', 'EMAIL']),
    category: z.string().min(1, 'Choose a category'),
    subject: z.string(),
    body: z.string().trim().min(1, 'Write the message'),
    isSnippet: z.boolean(),
    approvedForAiUse: z.boolean(),
    status: z.enum(['ACTIVE', 'DRAFT', 'ARCHIVED']),
  })
  .superRefine((value, ctx) => {
    if (value.channel === 'EMAIL' && !value.subject.trim())
      ctx.addIssue({ code: 'custom', path: ['subject'], message: 'Add a subject' })
    for (const field of ['subject', 'body'] as const) {
      const text = value[field]
      if (hasBrokenBraces(text)) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Close every {{variable}} with two closing braces',
        })
        continue
      }
      const unknown = unknownPlaceholders(text)
      if (unknown.length > 0)
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `Unknown ${unknown.length === 1 ? 'variable' : 'variables'}: ${unknown.map((n) => `{{${n}}}`).join(', ')}. Use the variables in the list.`,
        })
    }
  })

export type TemplateValues = z.input<typeof templateSchema>

export const emptyTemplateForm = (channel: 'SMS' | 'EMAIL' = 'SMS'): TemplateValues => ({
  name: '',
  channel,
  category: '',
  subject: '',
  body: '',
  isSnippet: false,
  approvedForAiUse: false,
  status: 'DRAFT',
})

export const templateToForm = (t: Template): TemplateValues => ({
  name: t.name,
  channel: t.channel,
  category: t.category,
  subject: t.subject ?? '',
  body: t.body,
  isSnippet: t.isSnippet,
  approvedForAiUse: t.approvedForAiUse,
  status: t.status,
})

/** Whether another template of the same channel already uses this name. */
export const templateNameTaken = (
  templates: readonly Template[],
  name: string,
  channel: Template['channel'],
  ignoreId?: string,
) =>
  templates.some(
    (t) =>
      t.id !== ignoreId && t.channel === channel && t.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )

/** The template a valid form makes. */
export function formToTemplate(
  values: TemplateValues,
  base: Pick<Template, 'id' | 'crm'>,
  stamp: { at: string; byUserId: string },
): Template {
  return {
    id: base.id,
    crm: base.crm,
    channel: values.channel,
    category: values.category,
    name: values.name.trim(),
    subject: values.channel === 'EMAIL' ? values.subject.trim() : null,
    body: values.body.trim(),
    isSnippet: values.isSnippet,
    approvedForAiUse: values.approvedForAiUse,
    status: values.status,
    updatedAt: stamp.at,
    updatedByUserId: stamp.byUserId,
  }
}
