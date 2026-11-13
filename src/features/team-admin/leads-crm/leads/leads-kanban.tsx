'use client'

import { ArrowRightLeftIcon, ChevronRightIcon, GlobeIcon, UserRoundIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { notify } from '@/components/admin/notify'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { flagLabel } from '@/features/team-admin/leads-crm/leads/leads-ui'
import { TEMPERATURE_LABEL, slaState, type SlaState } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord, Temperature } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName, userInitials } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'
import { pipelineSlots, pipelineStagesInfo } from '@/features/team-admin/workflow/evaluate'
import { cn } from '@/lib/utils'

/** The theme's chart colours, one per column in turn, so the board is colourful without raw colours. */
const COLUMN_TONES = ['--chart-1', '--chart-4', '--chart-3', '--chart-2', '--chart-5'] as const
const tone = (index: number) => COLUMN_TONES[index % COLUMN_TONES.length]

const TEMPERATURE_STYLE: Record<Temperature, string> = {
  HOT: 'bg-destructive/10 text-destructive',
  WARM: 'bg-warning/15 text-warning',
  COLD: 'bg-info/15 text-info',
  DEAD: 'bg-muted text-muted-foreground',
}

const SLA_LABEL: Record<Exclude<SlaState, null>, string> = {
  STUCK: 'Stuck',
  PAST: 'Past SLA',
  APPROACHING: 'Approaching SLA',
}
const SLA_DOT: Record<Exclude<SlaState, null>, string> = {
  STUCK: 'bg-destructive',
  PAST: 'bg-warning',
  APPROACHING: 'bg-warning',
}

/** One column of the board: a phase of the workflow, or a plain stage for a pipeline the documents do not describe. */
export interface BoardColumn {
  key: string
  name: string
  /** The phase number from the documents ("1", "3A"), or null for a plain stage. */
  number: string | null
  stages: Array<{ id: string; name: string }>
  /** Where a lead dropped here goes: the first stage of the column. Null when the pipeline has no stage for the phase. */
  targetStageId: string | null
}

/**
 * The columns of a pipeline's board. A pipeline the documents describe has one column for each phase, in the documents'
 * order, holding the leads whose stage belongs to it (a phase with several stages shows the stage on each card). Any other
 * pipeline has one column for each stage.
 */
export function boardColumns(pipelineId: string): BoardColumn[] {
  const slots = pipelineSlots(pipelineId)
  if (slots) {
    return slots.map((slot) => ({
      key: slot.phase.id,
      name: slot.phase.name,
      number: slot.phase.number,
      stages: slot.stages.map((s) => ({ id: s.id, name: s.name })),
      targetStageId: slot.stages[0]?.id ?? null,
    }))
  }
  return pipelineStagesInfo(pipelineId).map((s) => ({
    key: s.id,
    name: s.name,
    number: null,
    stages: [{ id: s.id, name: s.name }],
    targetStageId: s.id,
  }))
}

/**
 * The leads of one pipeline as a board: a column for each phase, a card for each lead. Drag a card to another column to
 * ask to move the lead, or use the move menu on the card, which does the same without a mouse. Moving forward needs the
 * phase's exit criteria to be met, which the page checks. Without permission to change leads, cards cannot be dragged and
 * have no move menu.
 */
export function LeadsKanban({
  scope,
  pipelineId,
  leads,
  sourceName,
  onMove,
}: {
  scope: TenantLeads
  pipelineId: string
  /** The leads to show, already filtered; only those in the pipeline are placed. */
  leads: readonly LeadRecord[]
  sourceName: (id: string) => string
  /** Asks to move a lead to a stage; the page checks the exit criteria and does it. */
  onMove: (lead: LeadRecord, stageId: string) => void
}) {
  const { people } = scope
  const canMove = people.can('lead:update')
  const columns = useMemo(() => boardColumns(pipelineId), [pipelineId])
  const stageLimits = useMemo(
    () => new Map(scope.stages.stagesOf(pipelineId).map((s) => [s.id, s])),
    [pipelineId, scope.stages],
  )
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const inPipeline = leads.filter((l) => l.pipelineId === pipelineId)

  const agent = (id: string | null) => {
    const user = people.users.find((u) => u.id === id)
    return user ? { name: fullName(user), initials: userInitials(user) } : null
  }
  const flagOf = (leadId: string) => {
    const open = scope.flags.filter((f) => f.leadId === leadId && f.status === 'OPEN')
    if (open.length === 0) return null
    return open.length === 1
      ? flagLabel(open[0].flagType)
      : `${flagLabel(open[0].flagType)} +${open.length - 1}`
  }

  const drop = (leadId: string, column: BoardColumn) => {
    const lead = inPipeline.find((l) => l.id === leadId)
    if (!lead || !canMove) return
    if (column.stages.some((s) => s.id === lead.stageId)) return
    if (!column.targetStageId) {
      notify.error('No stage for this phase', `This pipeline has no stage for ${column.name}.`)
      return
    }
    onMove(lead, column.targetStageId)
  }

  if (columns.length === 0) {
    return (
      <EmptyResults
        title="This pipeline has no stages"
        description="Add stages to the pipeline to see its board."
      />
    )
  }

  return (
    <ol className="flex items-start gap-3 overflow-x-auto pb-3" aria-label="Lead pipeline board">
      {columns.map((column, index) => {
        const cards = inPipeline.filter((l) => column.stages.some((s) => s.id === l.stageId))
        const total = cards.reduce((sum, l) => sum + (l.estimatedValue ?? 0), 0)
        const css = tone(index)
        const unavailable = column.targetStageId === null
        return (
          <li
            key={column.key}
            aria-label={column.name}
            data-column={column.key}
            data-over={over === column.key || undefined}
            className={cn(
              'flex w-72 shrink-0 flex-col gap-3 rounded-xl p-0 transition-shadow',
              over === column.key && 'ring-primary ring-2',
              unavailable && 'opacity-60',
            )}
            onDragOver={(e) => {
              if (!canMove || !dragging) return
              e.preventDefault()
              setOver(column.key)
            }}
            onDragLeave={() => setOver((current) => (current === column.key ? null : current))}
            onDrop={(e) => {
              e.preventDefault()
              if (dragging) drop(dragging, column)
              setDragging(null)
              setOver(null)
            }}
          >
            <div
              className="flex items-center justify-between gap-2 rounded-lg border-2 px-3 py-2"
              style={{
                borderColor: `var(${css})`,
                backgroundColor: `color-mix(in oklab, var(${css}) 10%, transparent)`,
              }}
            >
              <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                {column.number && (
                  <span aria-hidden className="text-muted-foreground tabular-nums">
                    {column.number}
                  </span>
                )}
                <span className="truncate" title={column.name}>
                  {column.name}
                </span>
                <Badge variant="secondary" className="tabular-nums">
                  {cards.length}
                </Badge>
              </h3>
              <span className="text-muted-foreground text-xs tabular-nums">
                {total > 0 ? usd(total) : ''}
              </span>
            </div>

            <ul className="flex min-h-16 flex-col gap-3">
              {cards.length === 0 && (
                <li className="text-muted-foreground rounded-lg border border-dashed py-6 text-center text-xs">
                  {unavailable ? 'This pipeline has no stage for this phase' : 'No leads in this phase'}
                </li>
              )}
              {cards.map((lead) => {
                const who = agent(lead.primaryAgentUserId)
                const stage = stageLimits.get(lead.stageId)
                const sla = slaState(lead, stage)
                const flag = flagOf(lead.id)
                return (
                  <li key={lead.id}>
                    <article
                      draggable={canMove}
                      data-lead={lead.id}
                      data-dragging={dragging === lead.id || undefined}
                      aria-label={lead.contactName}
                      onDragStart={(e) => {
                        setDragging(lead.id)
                        e.dataTransfer?.setData('text/plain', lead.id)
                      }}
                      onDragEnd={() => {
                        setDragging(null)
                        setOver(null)
                      }}
                      className={cn(
                        'bg-card flex flex-col gap-2 rounded-xl border p-3 shadow-xs',
                        canMove && 'cursor-grab active:cursor-grabbing',
                        dragging === lead.id && 'opacity-50',
                      )}
                    >
                      {sla && (
                        <span className="text-muted-foreground flex items-center gap-1.5 self-end rounded-full border px-2 py-0.5 text-[0.7rem]">
                          <span aria-hidden className={cn('size-1.5 rounded-full', SLA_DOT[sla])} />
                          {SLA_LABEL[sla]}
                        </span>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
                          <GlobeIcon className="size-3.5 shrink-0" aria-hidden />
                          <span className="truncate">{sourceName(lead.sourceId)}</span>
                        </span>
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium',
                            TEMPERATURE_STYLE[lead.temperature],
                          )}
                        >
                          {TEMPERATURE_LABEL[lead.temperature]} lead
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <Link
                          href={leadHref(people.crm, lead.id)}
                          className="text-left font-semibold hover:underline"
                        >
                          {lead.contactName}
                        </Link>
                        {flag && (
                          <span className="text-muted-foreground shrink-0 text-xs font-medium">{flag}</span>
                        )}
                      </div>
                      {column.stages.length > 1 && stage && (
                        <span className="text-muted-foreground text-xs" data-slot="sub-stage">
                          {stage.name}
                        </span>
                      )}
                      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                        <dt className="text-muted-foreground">Assigned agent:</dt>
                        <dd className={cn('text-right font-medium', !who && 'text-destructive')}>
                          {who ? who.name : 'Unassigned'}
                        </dd>
                        <dt className="text-muted-foreground">Days in stage:</dt>
                        <dd className="text-right font-medium tabular-nums">
                          {lead.daysInStage} {lead.daysInStage === 1 ? 'day' : 'days'}
                        </dd>
                      </dl>
                      <div className="flex items-center gap-1 rounded-md border p-1">
                        <Link
                          href={leadHref(people.crm, lead.id)}
                          aria-label={`Open ${lead.contactName}`}
                          className="hover:bg-muted/60 focus-visible:ring-ring flex flex-1 items-center justify-between gap-2 rounded px-1 outline-none focus-visible:ring-2"
                        >
                          <Avatar size="sm">
                            <AvatarFallback className="bg-primary/10 text-primary text-[0.6rem] font-medium">
                              {who ? who.initials : <UserRoundIcon className="size-3" aria-hidden />}
                            </AvatarFallback>
                          </Avatar>
                          <ChevronRightIcon className="text-muted-foreground size-4" aria-hidden />
                        </Link>
                        {canMove && (
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Move ${lead.contactName} to another stage`}
                                />
                              }
                            >
                              <ArrowRightLeftIcon aria-hidden />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-52">
                              <DropdownMenuGroup>
                                {columns
                                  .filter(
                                    (c) => c.targetStageId && !c.stages.some((s) => s.id === lead.stageId),
                                  )
                                  .map((c) => (
                                    <DropdownMenuItem
                                      key={c.key}
                                      onClick={() => onMove(lead, c.targetStageId as string)}
                                    >
                                      Move to {c.name}
                                    </DropdownMenuItem>
                                  ))}
                                {column.stages
                                  .filter((s) => s.id !== lead.stageId)
                                  .map((s) => (
                                    <DropdownMenuItem key={s.id} onClick={() => onMove(lead, s.id)}>
                                      Move to {s.name} (same phase)
                                    </DropdownMenuItem>
                                  ))}
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </article>
                  </li>
                )
              })}
            </ul>
          </li>
        )
      })}
    </ol>
  )
}
