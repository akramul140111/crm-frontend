'use client'

import { UserMinusIcon, UserPlusIcon } from 'lucide-react'
import { useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { ALL } from '@/components/admin/table-state'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { DISPOSITIONS, dispositionLabel, type WorkflowCrm } from '@/features/team-admin/workflow/phases'
import { useAppDispatch } from '@/redux/hooks'
import {
  collaboratorAdded,
  collaboratorRemoved,
  followUpScheduled,
  leadDispositioned,
  leadNoteAdded,
} from '@/redux/team-admin/leads-slice'

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: TenantLeads
  lead: LeadRecord
}

/** The agents on a lead: the primary agent who owns it, and the collaborators who help. Add or remove collaborators here. */
export function ManageAgentsDialog({ open, onOpenChange, scope, lead }: DialogProps) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const [addWho, setAddWho] = useState(ALL)
  const nameOf = (id: string | null) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Unassigned'
  }
  const collaborators = scope.collaborators.filter((c) => c.leadId === lead.id && c.role === 'COLLABORATOR')
  const candidates = people.users.filter(
    (u) =>
      u.status === 'ACTIVE' &&
      u.id !== lead.primaryAgentUserId &&
      !collaborators.some((c) => c.userId === u.id),
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage agents</DialogTitle>
          <DialogDescription>
            The primary agent owns {lead.contactName}. Collaborators help work the lead. Sample data: changes
            stay in this browser tab.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground text-xs tracking-wide uppercase">Primary agent</span>
          <span className="font-medium">{nameOf(lead.primaryAgentUserId)}</span>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-muted-foreground text-xs tracking-wide uppercase">Collaborators</span>
          {collaborators.length === 0 ? (
            <p className="text-muted-foreground text-sm">The primary agent works this lead alone.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {collaborators.map((c) => (
                <li key={c.userId} className="flex items-center justify-between py-2 text-sm">
                  <span>{nameOf(c.userId)}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${nameOf(c.userId)} as a collaborator`}
                    onClick={() => dispatch(collaboratorRemoved({ leadId: lead.id, userId: c.userId }))}
                  >
                    <UserMinusIcon aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Add a collaborator"
            value={addWho}
            onValueChange={setAddWho}
            allLabel="Choose a person"
            options={candidates.map((u) => ({ value: u.id, label: fullName(u) }))}
          />
          <Button
            size="sm"
            disabled={addWho === ALL}
            onClick={() => {
              dispatch(
                collaboratorAdded({
                  leadId: lead.id,
                  userId: addWho,
                  byUserId: people.actorId,
                  name: nameOf(addWho),
                }),
              )
              notify.success('Agent added', `${nameOf(addWho)} can now work ${lead.contactName}.`)
              setAddWho(ALL)
            }}
          >
            <UserPlusIcon data-icon="inline-start" aria-hidden />
            Add agent
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Picks when the lead is to be called or followed up next. */
export function FollowUpDialog({ open, onOpenChange, scope, lead }: DialogProps) {
  const dispatch = useAppDispatch()
  const [when, setWhen] = useState('')
  const valid = when !== '' && !Number.isNaN(Date.parse(`${when}:00Z`))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Schedule a follow-up call</DialogTitle>
          <DialogDescription>
            Choose when to follow up with {lead.contactName}. Times are in UTC. Sample data: nothing is booked
            in a calendar.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="follow-up-at">Date and time</FieldLabel>
          <Input
            id="follow-up-at"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              dispatch(
                followUpScheduled({ leadId: lead.id, at: `${when}:00Z`, byUserId: scope.people.actorId }),
              )
              notify.success('Follow-up scheduled', `${lead.contactName} is due a follow-up.`)
              setWhen('')
              onOpenChange(false)
            }}
          >
            Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export const ENTRY_KINDS = [
  { value: 'NOTE', label: 'Note' },
  { value: 'CALL', label: 'Call' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'SMS', label: 'Text message' },
  { value: 'APPOINTMENT', label: 'Meeting' },
] as const

/** Writes an entry on the lead's timeline: a note, or a call, email, text or meeting the team had. */
export function TimelineEntryDialog({ open, onOpenChange, scope, lead }: DialogProps) {
  const dispatch = useAppDispatch()
  const [kind, setKind] = useState<string>('NOTE')
  const [text, setText] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a timeline entry</DialogTitle>
          <DialogDescription>
            Record what happened with {lead.contactName}. Sample data: the entry stays in this browser tab.
          </DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Entry type"
          value={kind}
          onValueChange={setKind}
          options={ENTRY_KINDS.map((k) => ({ value: k.value, label: k.label }))}
        />
        <Field>
          <FieldLabel htmlFor="timeline-text">What happened</FieldLabel>
          <Textarea id="timeline-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={text.trim() === ''}
            onClick={() => {
              dispatch(leadNoteAdded({ leadId: lead.id, kind, text, byUserId: scope.people.actorId }))
              notify.success('Entry added', 'It is on the timeline.')
              setText('')
              setKind('NOTE')
              onOpenChange(false)
            }}
          >
            Add entry
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Takes the lead out of the line with a reason from the workflow documents. */
export function ArchiveLeadDialog({ open, onOpenChange, scope, lead }: DialogProps) {
  const dispatch = useAppDispatch()
  const [reason, setReason] = useState(ALL)
  const crm: WorkflowCrm = lead.vertical === 'MORTGAGE' ? 'MORTGAGE' : 'REALTOR'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Discard or archive {lead.contactName}</DialogTitle>
          <DialogDescription>
            The lead leaves the line with the reason you choose. A lost reason ends the lead; nurture keeps it
            for long-term follow-up. You can reopen it later.
          </DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Reason"
          value={reason}
          onValueChange={setReason}
          allLabel="Choose a reason"
          options={DISPOSITIONS[crm].map((d) => ({ value: d.id, label: d.label }))}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={reason === ALL}
            onClick={() => {
              dispatch(
                leadDispositioned({ leadId: lead.id, disposition: reason, byUserId: scope.people.actorId }),
              )
              notify.success('Lead updated', `${lead.contactName}: ${dispositionLabel(crm, reason)}.`)
              setReason(ALL)
              onOpenChange(false)
            }}
          >
            Discard lead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
