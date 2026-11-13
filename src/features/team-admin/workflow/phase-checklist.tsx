'use client'

import { CheckCircle2Icon, CircleDashedIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import type { CriterionResult } from '@/features/team-admin/workflow/evaluate'
import { cn } from '@/lib/utils'

const SOURCE_LABEL = { records: 'From the records', confirmed: 'Confirmed by the team', pending: '' } as const

/**
 * The exit criteria of a phase, each met or not, with why. A criterion a person can confirm (it cannot be read from the
 * records, or the records cannot show a conversation) has a checkbox when `onConfirm` is given; otherwise the list only reads.
 */
export function CriteriaList({
  results,
  onConfirm,
  label,
}: {
  results: readonly CriterionResult[]
  /** Called when a person ticks or unticks a criterion. Leave out for a list that only reads. */
  onConfirm?: (criterionId: string, confirmed: boolean) => void
  label: string
}) {
  if (results.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">This is the last phase: there is nothing to exit to.</p>
    )
  }
  return (
    <ul className="flex flex-col divide-y rounded-xl border" aria-label={label}>
      {results.map((r) => {
        const { criterion } = r
        // A person can tick a criterion that is theirs to confirm, unless the records already show it is met.
        const canTick =
          Boolean(onConfirm) &&
          (criterion.kind === 'manual' || criterion.attestable) &&
          !(r.met && r.source === 'records')
        const Icon = r.met ? CheckCircle2Icon : CircleDashedIcon
        return (
          <li key={criterion.id} className="flex items-start gap-3 px-3 py-2.5" data-met={r.met}>
            {canTick ? (
              <Checkbox
                className="mt-0.5"
                aria-label={criterion.label}
                checked={r.met}
                onCheckedChange={(next) => onConfirm?.(criterion.id, Boolean(next))}
              />
            ) : (
              <Icon
                aria-hidden
                className={cn('mt-0.5 size-4 shrink-0', r.met ? 'text-success' : 'text-muted-foreground')}
              />
            )}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium">
                {criterion.label}
                {!canTick && <span className="sr-only"> ({r.met ? 'met' : 'not met'})</span>}
              </span>
              <span className="text-muted-foreground text-xs">{r.detail}</span>
            </span>
            {r.met && r.source !== 'pending' && (
              <Badge variant="outline" className="shrink-0 text-[0.65rem]">
                {SOURCE_LABEL[r.source]}
              </Badge>
            )}
            {!r.met && criterion.kind === 'manual' && (
              <Badge variant="outline" className="shrink-0 text-[0.65rem]">
                Needs a person
              </Badge>
            )}
          </li>
        )
      })}
    </ul>
  )
}
