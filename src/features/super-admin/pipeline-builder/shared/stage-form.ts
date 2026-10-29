import { z } from 'zod'
import { STAGE_CATEGORIES, type PipelineStage } from '@/mocks/pipeline-builder/types'

export const MIN_STAGES = 2
export const MAX_STAGES = 20

/** A whole number of days, or nothing: a stage may have no limit. */
const optionalDays = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || (/^\d+$/.test(value) && Number(value) <= 365),
    'Use whole days, 0 to 365',
  )

/** Field names such as loanAmount, separated by commas. */
const FIELD_LIST = /^$|^[A-Za-z][A-Za-z0-9]*(\s*,\s*[A-Za-z][A-Za-z0-9]*)*$/

export const stageFormSchema = z.object({
  /** Empty for a stage that was just added: it gets its id when the pipeline is saved. */
  stageId: z.string(),
  name: z.string().trim().min(1, 'Name the stage').max(40, 'Use 40 characters or fewer'),
  probabilityPercent: z
    .string()
    .trim()
    .refine((value) => /^\d+$/.test(value) && Number(value) <= 100, 'Use a whole number from 0 to 100'),
  category: z.enum(STAGE_CATEGORIES),
  slaDays: optionalDays,
  stuckAfterDays: optionalDays,
  requiredFields: z
    .string()
    .trim()
    .max(200, 'Use 200 characters or fewer')
    .regex(FIELD_LIST, 'Use field names without spaces, separated by commas'),
  /** Kept as it was: the form does not edit the milestone a stage maps to. */
  mappedMilestone: z.string(),
})

export type StageFormValues = z.infer<typeof stageFormSchema>

/** The stages of a pipeline or template, with the rules that hold for all of them. */
export const stagesSchema = z
  .array(stageFormSchema)
  .min(MIN_STAGES, `Add at least ${MIN_STAGES} stages`)
  .max(MAX_STAGES, `Use ${MAX_STAGES} stages or fewer`)
  .superRefine((stages, ctx) => {
    const seen = new Map<string, number>()
    stages.forEach((stage, index) => {
      const key = stage.name.trim().toLowerCase()
      if (!key) return
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: [index, 'name'], message: 'Another stage has this name' })
      } else {
        seen.set(key, index)
      }
    })
  })

export const stageToForm = (stage: PipelineStage): StageFormValues => ({
  stageId: stage.id,
  name: stage.name,
  probabilityPercent: String(stage.probabilityPercent),
  category: stage.category,
  slaDays: stage.slaDays === null ? '' : String(stage.slaDays),
  stuckAfterDays: stage.stuckAfterDays === null ? '' : String(stage.stuckAfterDays),
  requiredFields: stage.requiredFields.join(', '),
  mappedMilestone: stage.mappedMilestone ?? '',
})

/** A new, empty stage at the end of the list. */
export const newStageForm = (): StageFormValues => ({
  stageId: '',
  name: '',
  probabilityPercent: '50',
  category: 'OPEN',
  slaDays: '',
  stuckAfterDays: '',
  requiredFields: '',
  mappedMilestone: '',
})

const toDays = (value: string) => (value.trim() === '' ? null : Number(value))

/**
 * The stages a valid form makes, in the order of the form. A stage keeps the id it had; a new one gets
 * `<recordId>_s<n>` with the smallest n that no stage of the record uses.
 */
export function formToStages(values: readonly StageFormValues[], recordId: string): PipelineStage[] {
  const used = new Set(values.map((v) => v.stageId).filter(Boolean))
  let counter = 0
  const nextId = () => {
    let id: string
    do {
      counter += 1
      id = `${recordId}_s${counter}`
    } while (used.has(id))
    used.add(id)
    return id
  }
  return values.map((v) => ({
    id: v.stageId || nextId(),
    name: v.name.trim(),
    probabilityPercent: Number(v.probabilityPercent),
    category: v.category,
    slaDays: toDays(v.slaDays),
    stuckAfterDays: toDays(v.stuckAfterDays),
    requiredFields: v.requiredFields
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean),
    mappedMilestone: v.mappedMilestone || null,
  }))
}

/** Copies stages under ids of a new record, so the copy shares no stage id with the original. */
export const copyStages = (stages: readonly PipelineStage[], recordId: string): PipelineStage[] =>
  stages.map((s, index) => ({ ...s, id: `${recordId}_s${index + 1}`, requiredFields: [...s.requiredFields] }))
