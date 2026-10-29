import { Badge } from '@/components/ui/badge'
import { STAGE_CATEGORY_LABEL } from '@/features/super-admin/pipeline-builder/shared/labels'
import { cn } from '@/lib/utils'
import type { PipelineStage, StageCategory } from '@/mocks/pipeline-builder/types'

/** The dot of a stage in the flow: open stages are plain, a won stage is green, a post-close stage is muted. */
const DOT: Record<StageCategory, string> = {
  OPEN: 'bg-primary text-primary-foreground',
  WON: 'bg-success text-success-foreground',
  POST_CLOSE: 'bg-muted text-muted-foreground',
}

const days = (value: number | null, none: string) =>
  value === null ? none : `${value} ${value === 1 ? 'day' : 'days'}`

/**
 * The stages of a pipeline or template as a flow from the first stage down to the last: each with its place,
 * kind, chance to close, SLA, stuck limit and required fields.
 */
export function StageFlow({
  stages,
  label = 'Stages',
}: {
  stages: readonly PipelineStage[]
  label?: string
}) {
  if (stages.length === 0) {
    return <p className="text-muted-foreground text-sm">This has no stages yet.</p>
  }
  return (
    <ol className="flex flex-col" aria-label={label} data-slot="stage-flow">
      {stages.map((stage, index) => {
        const last = index === stages.length - 1
        return (
          <li key={stage.id} className="relative flex gap-3 pb-4 last:pb-0" data-slot="stage-flow-item">
            {!last && <span aria-hidden className="bg-border absolute top-7 bottom-0 left-3 w-px" />}
            <span
              aria-hidden
              className={cn(
                'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium',
                DOT[stage.category],
              )}
            >
              {index + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{stage.name}</span>
                <Badge variant="outline">{STAGE_CATEGORY_LABEL[stage.category]}</Badge>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {stage.probabilityPercent}% to close
                </span>
              </div>
              <p className="text-muted-foreground text-xs">
                SLA: {days(stage.slaDays, 'no limit')} · Stuck after: {days(stage.stuckAfterDays, 'never')}
              </p>
              {stage.requiredFields.length > 0 && (
                <ul className="flex flex-wrap gap-1" aria-label={`Required fields of ${stage.name}`}>
                  {stage.requiredFields.map((field) => (
                    <li key={field}>
                      <Badge variant="secondary" className="font-mono text-xs font-normal">
                        {field}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
