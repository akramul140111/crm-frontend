'use client'

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import {
  useFieldArray,
  useFormState,
  useWatch,
  type Control,
  type FieldValues,
  type UseFieldArrayReturn,
} from 'react-hook-form'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { Button } from '@/components/ui/button'
import {
  MAX_STEPS,
  newStep,
  templateChoices,
  type StepInput,
} from '@/features/super-admin/communication/shared/steps'
import type { MessageChannel, Template } from '@/mocks/communication/types'

type StepsHolder = { steps: StepInput[] }

/**
 * The steps of a sequence or campaign as a form: add, edit, remove and reorder them. The delay of a step is the
 * hours since the start, so steps run in time order. A sequence chooses a channel per step; a campaign has one
 * channel and can add a condition to a step.
 */
export function StepsEditor<T extends FieldValues>({
  control,
  templates,
  mode,
  channel,
}: {
  control: Control<T>
  templates: readonly Template[]
  mode: 'sequence' | 'campaign'
  /** The fixed channel of a campaign. */
  channel?: MessageChannel
}) {
  const typed = control as unknown as Control<StepsHolder>
  const array = useFieldArray({ control: typed, name: 'steps' })
  const { errors } = useFormState({ control: typed, name: 'steps' })
  const listError = errors.steps?.message ?? errors.steps?.root?.message

  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">
        Steps <span className="text-muted-foreground font-normal">({array.fields.length})</span>
      </legend>
      <p className="text-muted-foreground text-sm">
        Each step is sent a number of hours after the start. A step cannot come before the one above it.
      </p>
      <ol className="grid gap-3" aria-label="Steps">
        {array.fields.map((field, index) => (
          <StepRow
            key={field.id}
            index={index}
            count={array.fields.length}
            control={typed}
            array={array}
            templates={templates}
            mode={mode}
            fixedChannel={channel}
          />
        ))}
      </ol>
      {listError && (
        <p role="alert" className="text-destructive text-sm">
          {listError}
        </p>
      )}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={array.fields.length >= MAX_STEPS}
          onClick={() => array.append(newStep(mode === 'campaign' ? (channel ?? 'EMAIL') : 'SMS'))}
        >
          <PlusIcon data-icon="inline-start" aria-hidden />
          Add step
        </Button>
        {array.fields.length >= MAX_STEPS && (
          <span className="text-muted-foreground ml-2 text-xs">The most steps is {MAX_STEPS}.</span>
        )}
      </div>
    </fieldset>
  )
}

function StepRow({
  index,
  count,
  control,
  array,
  templates,
  mode,
  fixedChannel,
}: {
  index: number
  count: number
  control: Control<StepsHolder>
  array: UseFieldArrayReturn<StepsHolder, 'steps'>
  templates: readonly Template[]
  mode: 'sequence' | 'campaign'
  fixedChannel?: MessageChannel
}) {
  const rowChannel = useWatch({ control, name: `steps.${index}.channel` })
  const current = useWatch({ control, name: `steps.${index}.templateId` })
  const effective = mode === 'campaign' ? (fixedChannel ?? 'EMAIL') : rowChannel
  const isCall = effective === 'CALL'
  return (
    <li className="grid gap-3 rounded-lg border p-3" data-slot="step-row">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Step {index + 1}</p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            onClick={() => array.move(index, index - 1)}
            aria-label={`Move step ${index + 1} up`}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === count - 1}
            onClick={() => array.move(index, index + 1)}
            aria-label={`Move step ${index + 1} down`}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => array.remove(index)}
            aria-label={`Remove step ${index + 1}`}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {mode === 'sequence' && (
          <SelectField
            control={control}
            name={`steps.${index}.channel`}
            label="Channel"
            options={[
              { value: 'SMS', label: 'Text' },
              { value: 'EMAIL', label: 'Email' },
              { value: 'CALL', label: 'Call task' },
            ]}
          />
        )}
        <TextField
          control={control}
          name={`steps.${index}.delayHours`}
          label="Hours after start"
          inputMode="numeric"
        />
        {isCall ? (
          <p className="text-muted-foreground self-end pb-2 text-sm">
            A call step creates a task for the assignee.
          </p>
        ) : (
          <SelectField
            control={control}
            name={`steps.${index}.templateId`}
            label="Template"
            placeholder="Choose a template"
            options={templateChoices(templates, effective as MessageChannel, current || undefined)}
          />
        )}
      </div>
      {mode === 'campaign' && (
        <TextField
          control={control}
          name={`steps.${index}.condition`}
          label="Only if (optional)"
          description="For example: Opened the previous email"
        />
      )}
    </li>
  )
}
