'use client'

import {
  ArchiveXIcon,
  Trash2Icon,
  CalendarClockIcon,
  FileTextIcon,
  MailIcon,
  PhoneIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SparklesIcon,
  TagsIcon,
  UserCheckIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { notify } from '@/components/admin/notify'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import type { LeadDetail, Recommendation } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'

import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { pipelineSlots, slotIndexOfStage } from '@/features/team-admin/workflow/evaluate'
import { dispositionLabel } from '@/features/team-admin/workflow/phases'
import { cn } from '@/lib/utils'
import { useAppDispatch } from '@/redux/hooks'
import { leadDispositioned, leadNoteAdded } from '@/redux/team-admin/leads-slice'

export type SidebarAction = 'assign' | 'agents' | 'move' | 'tag' | 'follow-up' | 'archive' | 'delete'

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-base">{children}</h2>
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  primary,
  destructive,
  disabled,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  primary?: boolean
  destructive?: boolean
  disabled?: boolean
}) {
  return (
    <Button
      variant={primary ? 'default' : 'outline'}
      disabled={disabled}
      onClick={onClick}
      className={cn('w-full justify-start', destructive && 'text-destructive hover:text-destructive')}
    >
      <Icon data-icon="inline-start" aria-hidden />
      {label}
    </Button>
  )
}

/**
 * The right-hand rail of the lead's page: what an admin can do to the lead, what the AI advises, and a box for a quick
 * note. Each action is offered only with the permission it needs.
 */
export function LeadDetailSidebar({
  lead,
  scope,
  detail,
  onAction,
  onRequestDocs,
  deleteBlocked,
}: {
  /** Why this lead cannot be deleted (it has records made from it), when it cannot. */
  deleteBlocked?: string | null
  lead: LeadRecord
  scope: TenantLeads
  detail: LeadDetail
  onAction: (action: SidebarAction) => void
  onRequestDocs: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const [note, setNote] = useState('')
  const canAssign = people.can('lead:assign')
  const canUpdate = people.can('lead:update')
  const canDelete = people.can('lead:delete')
  const crm = lead.vertical === 'MORTGAGE' ? 'MORTGAGE' : 'REALTOR'
  const slots = pipelineSlots(lead.pipelineId)
  const phase = slots?.[slotIndexOfStage(slots, lead.stageId)]?.phase
  const out = lead.dispositionReason !== null

  return (
    <div className="flex flex-col gap-4 lg:sticky lg:top-4">
      <Card data-slot="lead-actions">
        <CardContent className="flex flex-col gap-3 p-5">
          <Heading>Lead status actions</Heading>
          <div className="bg-muted/50 flex flex-col gap-1 rounded-lg p-3">
            <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Current pipeline stage
            </span>
            <span className="text-sm font-semibold">{scope.stages.stageName(lead.stageId)}</span>
            <span className="text-muted-foreground text-xs">
              {scope.stages.pipelineName(lead.pipelineId)}
              {phase && ` · Phase ${phase.number}: ${phase.name}`}
            </span>
          </div>
          {canAssign && (
            <ActionButton
              primary
              icon={UserCheckIcon}
              label="Change assigned agent"
              onClick={() => onAction('assign')}
            />
          )}
          {canUpdate && (
            <>
              <ActionButton icon={UsersIcon} label="Manage agents" onClick={() => onAction('agents')} />
              <ActionButton
                icon={RefreshCwIcon}
                label="Update pipeline stage"
                onClick={() => onAction('move')}
              />
              <ActionButton icon={TagsIcon} label="Tag lead" onClick={() => onAction('tag')} />
              <ActionButton
                icon={CalendarClockIcon}
                label="Schedule follow-up call"
                onClick={() => onAction('follow-up')}
              />
              {out ? (
                <>
                  <p className="text-muted-foreground text-xs">
                    Archived: {dispositionLabel(crm, lead.dispositionReason)}.
                  </p>
                  <ActionButton
                    icon={RotateCcwIcon}
                    label="Reopen lead"
                    onClick={() => {
                      dispatch(
                        leadDispositioned({ leadId: lead.id, disposition: null, byUserId: people.actorId }),
                      )
                      notify.success('Lead reopened', `${lead.contactName} is back in the line.`)
                    }}
                  />
                </>
              ) : (
                <ActionButton
                  destructive
                  icon={ArchiveXIcon}
                  label="Discard / archive lead"
                  onClick={() => onAction('archive')}
                />
              )}
            </>
          )}
          {canDelete && (
            <>
              <ActionButton
                destructive
                icon={Trash2Icon}
                label="Delete lead"
                disabled={Boolean(deleteBlocked)}
                onClick={() => onAction('delete')}
              />
              {deleteBlocked && <p className="text-muted-foreground text-xs">{deleteBlocked}</p>}
            </>
          )}
          {!canAssign && !canUpdate && !canDelete && (
            <p className="text-muted-foreground text-sm">Your role has no actions for this lead.</p>
          )}
        </CardContent>
      </Card>

      <Recommendations
        lead={lead}
        detail={detail}
        canUpdate={canUpdate}
        onFollowUp={() => onAction('follow-up')}
        onRequestDocs={onRequestDocs}
      />

      {canUpdate && (
        <Card data-slot="quick-note">
          <CardContent className="flex flex-col gap-3 p-5">
            <Heading>Quick agent note</Heading>
            <Textarea
              aria-label="Quick agent note"
              rows={4}
              placeholder="Type a note to save to the timeline..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              disabled={note.trim() === ''}
              onClick={() => {
                dispatch(
                  leadNoteAdded({ leadId: lead.id, kind: 'NOTE', text: note, byUserId: people.actorId }),
                )
                notify.success('Note saved', 'It is on the timeline.')
                setNote('')
              }}
            >
              Save note
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

const KIND_ICON: Record<Recommendation['kind'], LucideIcon> = {
  CALL: PhoneIcon,
  EMAIL: MailIcon,
  FOLLOW_UP: CalendarClockIcon,
  DOCS: FileTextIcon,
  OTHER: SparklesIcon,
}

/** What the AI advises, the chance the lead converts, and one-tap actions that respect who may be contacted. */
function Recommendations({
  lead,
  detail,
  canUpdate,
  onFollowUp,
  onRequestDocs,
}: {
  lead: LeadRecord
  detail: LeadDetail
  canUpdate: boolean
  onFollowUp: () => void
  onRequestDocs: () => void
}) {
  const { CALL, EMAIL } = detail.channels
  const p = detail.prediction
  return (
    <Card data-slot="ai-recommendation">
      <CardContent className="flex flex-col gap-3 p-5">
        <Heading>AI recommendation</Heading>
        {detail.recommendations.length === 0 ? (
          <p className="text-muted-foreground text-sm">No advice for this lead right now.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {detail.recommendations.map((r) => {
              const Icon = KIND_ICON[r.kind]
              return (
                <li key={r.id} className="bg-muted/50 flex gap-2 rounded-lg p-3 text-sm">
                  <Icon className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="break-words">{r.text}</span>
                    <span className="text-muted-foreground text-xs">{r.source}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {p && (
          <dl className="grid grid-cols-3 gap-2 text-center" aria-label="Chance of converting">
            {(
              [
                ['7 days', p.probability7Day],
                ['30 days', p.probability30Day],
                ['90 days', p.probability90Day],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="bg-muted/50 rounded-lg p-2">
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd className="text-sm font-semibold tabular-nums">{Math.round(value * 100)}%</dd>
              </div>
            ))}
          </dl>
        )}
        {p && p.topFactors.length > 0 && (
          <p className="text-muted-foreground text-xs">Why: {p.topFactors.join(', ')}.</p>
        )}
        {detail.score && (
          <p className="text-muted-foreground text-xs">
            Lead score {detail.score.score} ({humanize(detail.score.method)}).
          </p>
        )}
        <div className="flex flex-col gap-2">
          {CALL.allowed && lead.phone ? (
            <a
              href={`tel:${lead.phone}`}
              className={cn(buttonVariants({ variant: 'outline' }), 'w-full justify-start')}
            >
              <PhoneIcon data-icon="inline-start" aria-hidden />
              Call
            </a>
          ) : (
            <Button
              variant="outline"
              disabled
              className="w-full justify-start"
              title={CALL.reason ?? undefined}
            >
              <PhoneIcon data-icon="inline-start" aria-hidden />
              Call
            </Button>
          )}
          {EMAIL.allowed && lead.email ? (
            <a
              href={`mailto:${lead.email}`}
              className={cn(buttonVariants({ variant: 'outline' }), 'w-full justify-start')}
            >
              <MailIcon data-icon="inline-start" aria-hidden />
              Email
            </a>
          ) : (
            <Button
              variant="outline"
              disabled
              className="w-full justify-start"
              title={EMAIL.reason ?? undefined}
            >
              <MailIcon data-icon="inline-start" aria-hidden />
              Email
            </Button>
          )}
          {canUpdate && <ActionButton icon={CalendarClockIcon} label="Follow up" onClick={onFollowUp} />}
          {canUpdate && lead.vertical === 'MORTGAGE' && (
            <ActionButton icon={FileTextIcon} label="Request docs" onClick={onRequestDocs} />
          )}
        </div>
      </CardContent>
    </Card>
  )
}
