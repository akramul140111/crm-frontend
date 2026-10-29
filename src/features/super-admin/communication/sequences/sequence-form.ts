import { z } from 'zod'
import { MAX_STEPS, stepSchema, stepsOutOfOrder } from '@/features/super-admin/communication/shared/steps'
import type { CrmModule } from '@/lib/crm-module'
import type { Sequence } from '@/mocks/communication/types'

export const sequenceSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(80, 'Keep the name to 80 characters or fewer'),
    description: z.string().trim().max(200, 'Keep the description to 200 characters or fewer'),
    status: z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED']),
    exitOnReply: z.boolean(),
    respectsCallWindow: z.boolean(),
    steps: z
      .array(stepSchema)
      .min(1, 'Add at least one step')
      .max(MAX_STEPS, `Use ${MAX_STEPS} steps or fewer`),
  })
  .superRefine((value, ctx) => {
    value.steps.forEach((step, index) => {
      if (step.channel !== 'CALL' && !step.templateId)
        ctx.addIssue({ code: 'custom', path: ['steps', index, 'templateId'], message: 'Choose a template' })
    })
    const bad = stepsOutOfOrder(value.steps.map((s) => s.delayHours))
    if (bad >= 0)
      ctx.addIssue({
        code: 'custom',
        path: ['steps', bad, 'delayHours'],
        message: 'This step comes before the one above it. Use more hours, or move it up.',
      })
  })

export type SequenceInput = z.input<typeof sequenceSchema>
export type SequenceValues = z.output<typeof sequenceSchema>

export const emptySequenceForm = (): SequenceInput => ({
  name: '',
  description: '',
  status: 'DRAFT',
  exitOnReply: true,
  respectsCallWindow: true,
  steps: [{ channel: 'SMS', delayHours: 0, templateId: '', condition: '' }],
})

export const sequenceToForm = (s: Sequence): SequenceInput => ({
  name: s.name,
  description: s.description,
  status: s.status,
  exitOnReply: s.exitOnReply,
  respectsCallWindow: s.respectsCallWindow,
  steps: s.steps.map((x) => ({
    channel: x.channel,
    delayHours: x.delayHours,
    templateId: x.templateId ?? '',
    condition: '',
  })),
})

export const sequenceNameTaken = (sequences: readonly Sequence[], name: string, ignoreId?: string) =>
  sequences.some((s) => s.id !== ignoreId && s.name.trim().toLowerCase() === name.trim().toLowerCase())

/** The sequence a valid form makes. Enrolment numbers stay as they were; a new sequence starts with none. */
export function formToSequence(
  values: SequenceValues,
  base: { id: string; crm: CrmModule; existing?: Sequence },
  stamp: { at: string; byUserId: string },
): Sequence {
  return {
    id: base.id,
    crm: base.crm,
    name: values.name.trim(),
    description: values.description,
    status: values.status,
    exitOnReply: values.exitOnReply,
    respectsCallWindow: values.respectsCallWindow,
    steps: values.steps.map((s, i) => ({
      id: `${base.id}_s${i + 1}`,
      order: i + 1,
      channel: s.channel,
      delayHours: s.delayHours,
      templateId: s.channel === 'CALL' ? null : s.templateId,
      createsTask: s.channel === 'CALL',
    })),
    enrollments: base.existing?.enrollments ?? { active: 0, completed: 0, exited: 0 },
    createdByUserId: base.existing?.createdByUserId ?? stamp.byUserId,
    createdAt: base.existing?.createdAt ?? stamp.at,
    updatedAt: stamp.at,
  }
}
