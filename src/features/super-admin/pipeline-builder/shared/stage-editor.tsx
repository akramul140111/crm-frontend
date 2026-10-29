'use client'

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import {
  useFieldArray,
  useFormState,
  type Control,
  type FieldValues,
  type UseFieldArrayReturn,
} from 'react-hook-form'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { Button } from '@/components/ui/button'
import { STAGE_CATEGORY_LABEL } from '@/features/super-admin/pipeline-builder/shared/labels'
import {
  MAX_STAGES,
  newStageForm,
  type StageFormValues,
} from '@/features/super-admin/pipeline-builder/shared/stage-form'
import { STAGE_CATEGORIES } from '@/mocks/pipeline-builder/types'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'

type StagesHolder = { stages: StageFormValues[] }

/** An example of required fields, from the documented stages of each product. */
const FIELDS_EXAMPLE: Record<CrmModule, string> = {
  mortgage: 'loanAmount, propertyValue',
  realtor: 'contractDate, closingDate',
}

const CATEGORY_OPTIONS = STAGE_CATEGORIES.map((value) => ({ value, label: STAGE_CATEGORY_LABEL[value] }))

/**
 * The stages of a template or a pipeline as a form: add, edit, remove and reorder them. A stage is moved by
 * dragging its handle (with the pointer, or with the keyboard: Space, then the arrow keys) or with its Move up
 * and Move down buttons.
 */
export function StageEditor<T extends FieldValues>({
  control,
  crm,
}: {
  control: Control<T>
  /** The product the stages belong to: only its own field names are suggested. */
  crm: CrmModule
}) {
  const typed = control as unknown as Control<StagesHolder>
  const array = useFieldArray({ control: typed, name: 'stages' })
  const { errors } = useFormState({ control: typed, name: 'stages' })
  const { fields, move, append } = array
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = fields.findIndex((f) => f.id === active.id)
    const to = fields.findIndex((f) => f.id === over.id)
    if (from >= 0 && to >= 0) move(from, to)
  }
  const listError = errors.stages?.message ?? errors.stages?.root?.message

  return (
    <fieldset className="grid gap-3">
      <legend className="flex w-full items-center justify-between gap-2 text-sm font-medium">
        <span>
          Stages <span className="text-muted-foreground font-normal">({fields.length})</span>
        </span>
      </legend>
      <p className="text-muted-foreground text-sm">
        The stages run from top to bottom. Drag a handle, or use Move up and Move down, to change the order.
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          <ol className="grid gap-3" aria-label="Stages">
            {fields.map((field, index) => (
              <StageRow
                key={field.id}
                sortableId={field.id}
                index={index}
                count={fields.length}
                control={typed}
                array={array}
                crm={crm}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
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
          disabled={fields.length >= MAX_STAGES}
          onClick={() => append(newStageForm())}
        >
          <PlusIcon data-icon="inline-start" aria-hidden />
          Add stage
        </Button>
        {fields.length >= MAX_STAGES && (
          <span className="text-muted-foreground ml-2 text-xs">The most stages is {MAX_STAGES}.</span>
        )}
      </div>
    </fieldset>
  )
}

function StageRow({
  sortableId,
  index,
  count,
  control,
  array,
  crm,
}: {
  sortableId: string
  index: number
  count: number
  control: Control<StagesHolder>
  array: UseFieldArrayReturn<StagesHolder, 'stages'>
  crm: CrmModule
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: sortableId })
  const n = index + 1
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'bg-card grid gap-3 rounded-lg border p-3',
        isDragging && 'ring-ring relative z-10 ring-2',
      )}
      data-slot="stage-row"
    >
      <div className="flex items-center gap-1">
        <Button
          ref={setActivatorNodeRef}
          type="button"
          variant="ghost"
          size="icon-sm"
          className="cursor-grab touch-none"
          aria-label={`Drag stage ${n} to reorder`}
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon aria-hidden />
        </Button>
        <span className="text-sm font-medium">Stage {n}</span>
        <span className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move stage ${n} up`}
            disabled={index === 0}
            onClick={() => array.move(index, index - 1)}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move stage ${n} down`}
            disabled={index === count - 1}
            onClick={() => array.move(index, index + 1)}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove stage ${n}`}
            onClick={() => array.remove(index)}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-3">
          <TextField
            control={control}
            name={`stages.${index}.name`}
            label={`Stage ${n} name`}
            autoComplete="off"
          />
        </div>
        <div className="sm:col-span-1">
          <TextField
            control={control}
            name={`stages.${index}.probabilityPercent`}
            label={`Stage ${n} chance to close (%)`}
            inputMode="numeric"
          />
        </div>
        <div className="sm:col-span-2">
          <SelectField
            control={control}
            name={`stages.${index}.category`}
            label={`Stage ${n} kind`}
            options={CATEGORY_OPTIONS}
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-2">
          <TextField
            control={control}
            name={`stages.${index}.slaDays`}
            label={`Stage ${n} SLA (days)`}
            inputMode="numeric"
            placeholder="No limit"
          />
        </div>
        <div className="sm:col-span-2">
          <TextField
            control={control}
            name={`stages.${index}.stuckAfterDays`}
            label={`Stage ${n} stuck after (days)`}
            inputMode="numeric"
            placeholder="Never"
          />
        </div>
        <div className="sm:col-span-2">
          <TextField
            control={control}
            name={`stages.${index}.requiredFields`}
            label={`Stage ${n} required fields`}
            autoComplete="off"
            placeholder={FIELDS_EXAMPLE[crm]}
          />
        </div>
      </div>
    </li>
  )
}
