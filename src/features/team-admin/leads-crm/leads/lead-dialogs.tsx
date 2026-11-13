'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FilterSelect } from '@/components/admin/filter-bar'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { ALL } from '@/components/admin/table-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import {
  INTENTS,
  LEAD_TYPES,
  VERTICAL,
  bulkStageProblem,
  defaultPipelineFor,
  intentLabel,
  nextId,
  nowIso,
  phoneKey,
  planLeadImport,
} from '@/features/team-admin/leads-crm/leads-data'
import { moveLeadsToStage } from '@/features/team-admin/leads-crm/leads/move-leads'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  leadsAdded,
  leadsAssigned,
  leadsTagged,
  selectLeadsState,
  tagCreated,
} from '@/redux/team-admin/leads-slice'

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: TenantLeads
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Gives the chosen leads to one person, who becomes their primary agent. */
export function AssignLeadsDialog({
  open,
  onOpenChange,
  scope,
  leadIds,
}: DialogProps & { leadIds: string[] }) {
  const dispatch = useAppDispatch()
  const [who, setWho] = useState(ALL)
  const people = scope.people.users.filter((u) => u.status === 'ACTIVE')
  const target = people.find((u) => u.id === who)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Assign {plural(leadIds.length, 'lead', 'leads')}</DialogTitle>
          <DialogDescription>
            The person you choose becomes the primary agent. Sample data: changes stay in this browser tab.
          </DialogDescription>
        </DialogHeader>
        <FilterSelect
          label="Assign to"
          value={who}
          onValueChange={setWho}
          allLabel="Choose a person"
          options={people.map((u) => ({ value: u.id, label: fullName(u) }))}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!target}
            onClick={() => {
              if (!target) return
              dispatch(
                leadsAssigned({
                  leadIds,
                  toUserId: target.id,
                  toName: fullName(target),
                  byUserId: scope.people.actorId,
                }),
              )
              notify.success(
                'Leads assigned',
                `${plural(leadIds.length, 'lead', 'leads')} now with ${fullName(target)}.`,
              )
              setWho(ALL)
              onOpenChange(false)
            }}
          >
            Assign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Adds a tag to the chosen leads or takes it off, or makes a new tag of the organization's own. */
export function TagLeadsDialog({ open, onOpenChange, scope, leadIds }: DialogProps & { leadIds: string[] }) {
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectLeadsState)
  const [tagId, setTagId] = useState(ALL)
  const [mode, setMode] = useState('add')
  const [newName, setNewName] = useState('')
  const trimmed = newName.trim()
  const clash = scope.tags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())

  const submit = () => {
    let id = tagId
    if (trimmed) {
      if (clash) return
      id = nextId('tag', everyone.tags)
      dispatch(
        tagCreated({
          id,
          tenantId: scope.people.tenantId,
          name: trimmed,
          category: 'CUSTOM',
          color: '#2563EB',
        }),
      )
    }
    if (id === ALL) return
    dispatch(leadsTagged({ leadIds, tagId: id, apply: trimmed ? true : mode === 'add' }))
    const name = trimmed || scope.tags.find((t) => t.id === id)?.name
    notify.success(
      mode === 'add' || trimmed ? 'Tag added' : 'Tag removed',
      `${name}: ${plural(leadIds.length, 'lead', 'leads')}.`,
    )
    setTagId(ALL)
    setNewName('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tag {plural(leadIds.length, 'lead', 'leads')}</DialogTitle>
          <DialogDescription>Tags group leads for lists, views and bulk actions.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <FilterSelect
            label="Action"
            value={mode}
            onValueChange={setMode}
            options={[
              { value: 'add', label: 'Add a tag' },
              { value: 'remove', label: 'Remove a tag' },
            ]}
          />
          <FilterSelect
            label="Tag"
            value={tagId}
            onValueChange={setTagId}
            allLabel="Choose a tag"
            options={scope.tags.map((t) => ({ value: t.id, label: t.name }))}
          />
          {mode === 'add' && (
            <Field data-invalid={clash || undefined}>
              <FieldLabel htmlFor="new-tag">Or make a new tag</FieldLabel>
              <Input
                id="new-tag"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="For example, Relocation"
                aria-invalid={clash}
              />
              <FieldDescription>
                {clash ? 'A tag with this name already exists.' : 'Optional.'}
              </FieldDescription>
            </Field>
          )}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={clash || (tagId === ALL && !trimmed)} onClick={submit}>
            {mode === 'add' || trimmed ? 'Add tag' : 'Remove tag'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Moves the chosen leads to a stage. They must share a pipeline, because a stage belongs to one. */
export function MoveStageDialog({
  open,
  onOpenChange,
  scope,
  leadIds,
  onBlocked,
}: DialogProps & {
  leadIds: string[]
  /** Called with the lead and stage when a single lead cannot move yet, so the page can show what is missing. */
  onBlocked: (lead: LeadRecord, stageId: string) => void
}) {
  const dispatch = useAppDispatch()
  const [stageId, setStageId] = useState(ALL)
  const selected = scope.leads.filter((l) => leadIds.includes(l.id))
  const problem = bulkStageProblem(selected)
  const stages = useMemo(
    () => (selected[0] ? scope.stages.stagesOf(selected[0].pipelineId) : []),
    [selected, scope.stages],
  )
  const stage = stages.find((s) => s.id === stageId)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move {plural(leadIds.length, 'lead', 'leads')} to a stage</DialogTitle>
          <DialogDescription>
            A lead that reaches a won stage becomes converted. Sample data: changes stay in this browser tab.
          </DialogDescription>
        </DialogHeader>
        {problem ? (
          <Alert variant="destructive">
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        ) : (
          <FilterSelect
            label="Move to stage"
            value={stageId}
            onValueChange={setStageId}
            allLabel="Choose a stage"
            options={stages.map((s) => ({ value: s.id, label: `${s.order}. ${s.name}` }))}
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={Boolean(problem) || !stage}
            onClick={() => {
              if (!stage) return
              const { moved, blocked } = moveLeadsToStage(dispatch, scope, selected, stage.id)
              setStageId(ALL)
              onOpenChange(false)
              if (selected.length === 1 && blocked.length === 1) {
                onBlocked(blocked[0], stage.id)
                return
              }
              if (moved.length > 0)
                notify.success(
                  'Stage changed',
                  `${plural(moved.length, 'lead', 'leads')} moved to ${stage.name}.`,
                )
              if (blocked.length > 0)
                notify.error(
                  'Some leads did not move',
                  `${plural(blocked.length, 'lead has', 'leads have')} unmet exit criteria. Open each lead to finish its phase.`,
                )
            }}
          >
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const NO_OWNER = 'none'

const leadSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80, 'Use 80 characters or fewer'),
  email: z.string().trim(),
  phone: z.string().trim(),
  leadType: z.string().min(1, 'Choose a lead type'),
  intent: z.string().min(1, 'Choose an intent'),
  sourceId: z.string().min(1, 'Choose a source'),
  ownerId: z.string(),
})
type LeadValues = z.infer<typeof leadSchema>

const digits = (value: string) => value.replace(/\D/g, '')

/** Adds one lead by hand. It starts in the first stage of the pipeline that fits it. */
export function AddLeadDialog({ open, onOpenChange, scope }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a lead</DialogTitle>
          <DialogDescription>
            The lead starts in the first stage of the pipeline that fits it. Sample data: it stays in this
            browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && <AddLeadForm scope={scope} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function AddLeadForm({ scope, onDone }: { scope: TenantLeads; onDone: () => void }) {
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectLeadsState)
  const vertical = VERTICAL[scope.people.crm]
  const sources = scope.sources.filter((s) => !scope.switchedOff.has(s.id))
  const { control, handleSubmit, setError } = useForm<LeadValues>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      leadType: LEAD_TYPES[vertical][0],
      intent: 'UNKNOWN',
      sourceId: '',
      ownerId: NO_OWNER,
    },
  })

  const onSubmit = (v: LeadValues) => {
    if (!v.email && !v.phone) return setError('email', { message: 'Enter an email or a phone number' })
    if (v.email && !z.email().safeParse(v.email).success)
      return setError('email', { message: 'Enter a valid email address' })
    if (v.phone && digits(v.phone).length < 10)
      return setError('phone', { message: 'Enter a phone number with 10 digits' })
    const taken = scope.leads.find(
      (l) =>
        (v.email && l.email?.toLowerCase() === v.email.toLowerCase()) ||
        (v.phone && l.phone && phoneKey(l.phone) === phoneKey(v.phone)),
    )
    if (taken) return setError('email', { message: `Already a lead: ${taken.contactName}` })
    const start = defaultPipelineFor(scope.people.tenantId, vertical, v.leadType, v.intent)
    if (!start) return setError('leadType', { message: 'This organization has no pipeline for this CRM yet' })
    const id = nextId('lead', everyone.leads)
    const lead: LeadRecord = {
      id,
      tenantId: scope.people.tenantId,
      vertical,
      contactId: `contact_${id}`,
      contactName: v.name.trim(),
      email: v.email || null,
      phone: v.phone || null,
      phoneValid: true,
      emailBounced: false,
      leadType: v.leadType,
      intent: v.intent,
      temperature: 'WARM',
      status: 'NEW',
      sourceId: v.sourceId,
      primaryAgentUserId: v.ownerId === NO_OWNER ? null : v.ownerId,
      teamId: null,
      pipelineId: start.pipelineId,
      stageId: start.stageId,
      daysInStage: 0,
      stageEnteredAt: nowIso(),
      priorityScore: 50,
      estimatedValue: null,
      estimatedRevenue: null,
      firstResponseMinutes: null,
      isStuck: false,
      lastContactedAt: null,
      nextFollowUpAt: null,
      mergedIntoLeadId: null,
      dispositionReason: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    dispatch(leadsAdded({ leads: [lead], byUserId: scope.people.actorId }))
    notify.success('Lead added', `${lead.contactName} was added in this session only.`)
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Name" autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="email" label="Email" type="email" autoComplete="off" />
          <TextField control={control} name="phone" label="Phone" type="tel" autoComplete="off" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name="leadType"
            label="Lead type"
            options={LEAD_TYPES[vertical].map((t) => ({ value: t, label: humanize(t) }))}
          />
          <SelectField
            control={control}
            name="intent"
            label="Intent"
            options={INTENTS[vertical].map((i) => ({ value: i, label: intentLabel(i) }))}
          />
        </div>
        <SelectField
          control={control}
          name="sourceId"
          label="Source"
          description="Where the lead came from."
          options={sources.map((s) => ({ value: s.id, label: s.name }))}
          placeholder="Choose a source"
        />
        <SelectField
          control={control}
          name="ownerId"
          label="Primary agent"
          options={[
            { value: NO_OWNER, label: 'Unassigned' },
            ...scope.people.users
              .filter((u) => u.status === 'ACTIVE')
              .map((u) => ({ value: u.id, label: fullName(u) })),
          ]}
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Add lead</Button>
      </DialogFooter>
    </form>
  )
}

const EXAMPLE_CSV = `name,email,phone,source,intent
Jordan Reyes,jordan.reyes@example.com,303-555-0199,Zillow,purchase
Priya Shah,priya.shah@example.com,,Website Form,refinance`

/** Imports leads from pasted CSV. Every row is checked; rows with a problem are listed and skipped, the rest go in. */
export function ImportLeadsDialog({ open, onOpenChange, scope }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import leads</DialogTitle>
          <DialogDescription>
            Paste CSV with a first line naming the columns: name, email, phone, and optionally source and
            intent. Imported leads start unassigned. Sample data: nothing is uploaded.
          </DialogDescription>
        </DialogHeader>
        {open && <ImportForm scope={scope} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function ImportForm({ scope, onDone }: { scope: TenantLeads; onDone: () => void }) {
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectLeadsState)
  const [text, setText] = useState('')
  const [checked, setChecked] = useState<ReturnType<typeof planLeadImport> | null>(null)
  const vertical = VERTICAL[scope.people.crm]
  // Duplicates are checked against every lead of the organization, in either CRM.
  const existing = everyone.leads.filter((l) => l.tenantId === scope.people.tenantId)

  const check = () => setChecked(planLeadImport(text, existing, scope.sources, vertical))

  const run = () => {
    if (!checked || checked.rows.length === 0) return
    const base = [...everyone.leads]
    const made: LeadRecord[] = checked.rows.map((row) => {
      const id = nextId('lead', base)
      const type = LEAD_TYPES[vertical][0]
      const start = defaultPipelineFor(scope.people.tenantId, vertical, type, row.intent)
      const lead: LeadRecord = {
        id,
        tenantId: scope.people.tenantId,
        vertical,
        contactId: `contact_${id}`,
        contactName: row.name,
        email: row.email,
        phone: row.phone,
        phoneValid: true,
        emailBounced: false,
        leadType: type,
        intent: row.intent,
        temperature: 'WARM',
        status: 'NEW',
        sourceId: row.sourceId,
        primaryAgentUserId: null,
        teamId: null,
        pipelineId: start?.pipelineId ?? '',
        stageId: start?.stageId ?? '',
        daysInStage: 0,
        stageEnteredAt: nowIso(),
        priorityScore: 50,
        estimatedValue: null,
        estimatedRevenue: null,
        firstResponseMinutes: null,
        isStuck: false,
        lastContactedAt: null,
        nextFollowUpAt: null,
        mergedIntoLeadId: null,
        dispositionReason: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      }
      base.push(lead)
      return lead
    })
    dispatch(leadsAdded({ leads: made, byUserId: scope.people.actorId }))
    notify.success(
      'Leads imported',
      `${plural(made.length, 'lead was', 'leads were')} imported in this session only.`,
    )
    onDone()
  }

  return (
    <div className="grid gap-4">
      <Field>
        <FieldLabel htmlFor="import-csv">CSV</FieldLabel>
        <Textarea
          id="import-csv"
          rows={7}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setChecked(null)
          }}
          placeholder={EXAMPLE_CSV}
          className="font-mono text-xs"
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => {
            setText(EXAMPLE_CSV)
            setChecked(null)
          }}
        >
          Use the example
        </Button>
      </Field>
      {checked && (
        <div className="flex flex-col gap-2" aria-live="polite">
          <p className="text-sm font-medium">
            {plural(checked.rows.length, 'lead is', 'leads are')} ready to import
            {checked.problems.length > 0
              ? `, ${plural(checked.problems.length, 'row has', 'rows have')} a problem`
              : ''}
            .
          </p>
          {checked.problems.length > 0 && (
            <ul className="text-destructive max-h-40 list-disc overflow-y-auto pl-5 text-sm">
              {checked.problems.map((p) => (
                <li key={`${p.line}-${p.message}`}>
                  Line {p.line}: {p.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="button" variant="outline" disabled={!text.trim()} onClick={check}>
          Check file
        </Button>
        <Button type="button" disabled={!checked || checked.rows.length === 0} onClick={run}>
          {checked ? `Import ${plural(checked.rows.length, 'lead', 'leads')}` : 'Import'}
        </Button>
      </DialogFooter>
    </div>
  )
}
