'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  BellRingIcon,
  CheckCheckIcon,
  MegaphoneIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyResults } from '@/components/admin/empty-results'
import { SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { Progress } from '@/components/ui/progress'
import { formatAgo, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { acknowledgement, channelsOf } from '@/features/team-admin/tasks/team-comms-model'
import type { TenantTasks } from '@/features/team-admin/tasks/use-tenant-tasks'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  announcementAcknowledged,
  announcementDeleted,
  announcementEdited,
  announcementPosted,
  selectTeamComms,
  type Announcement,
} from '@/redux/team-admin/team-comms-slice'

const schema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(100, 'Keep the title to 100 characters or fewer'),
  body: z.string().trim().min(1, 'Write the announcement').max(1000, 'Keep it to 1,000 characters or fewer'),
  channelId: z.string(),
})
type Input = z.input<typeof schema>
type Values = z.output<typeof schema>
const EVERYONE = ''

function AnnouncementDialog({
  scope,
  announcement,
  open,
  onOpenChange,
}: {
  scope: TenantTasks
  announcement: Announcement | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const channels = channelsOf(people.tenantId)
  const form = useForm<Input, unknown, Values>({
    resolver: zodResolver(schema),
    values: announcement
      ? { title: announcement.title, body: announcement.body, channelId: announcement.channelId ?? EVERYONE }
      : { title: '', body: '', channelId: EVERYONE },
  })
  const submit = (v: Values) => {
    if (announcement) {
      dispatch(
        announcementEdited({ id: announcement.id, title: v.title, body: v.body, at: communicationNowIso() }),
      )
      notify.success('Announcement updated', 'People are asked to acknowledge the new words.')
    } else {
      dispatch(
        announcementPosted({
          tenantId: people.tenantId,
          channelId: v.channelId || null,
          title: v.title,
          body: v.body,
          byUserId: people.actorId,
          at: communicationNowIso(),
        }),
      )
      notify.success('Announcement posted', 'Nothing is sent: it shows here in this session.')
    }
    form.reset({ title: '', body: '', channelId: EVERYONE })
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{announcement ? 'Edit announcement' : 'New announcement'}</DialogTitle>
          <DialogDescription>
            {announcement
              ? 'Changing the words asks everyone to acknowledge it again.'
              : 'Post a notice to your team and see who has read it.'}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4"
          aria-label="Announcement"
        >
          <FieldGroup>
            <TextField control={form.control} name="title" label="Title" />
            <TextareaField control={form.control} name="body" label="Message" rows={4} />
            {!announcement && (
              <SelectField
                control={form.control}
                name="channelId"
                label="Who it is for"
                options={[
                  { value: EVERYONE, label: 'Everyone in the organization' },
                  ...channels.map((c) => ({
                    value: c.id,
                    label: `${c.name} (${c.memberUserIds.length} members)`,
                  })),
                ]}
              />
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{announcement ? 'Save announcement' : 'Post announcement'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The announcements of the organization, newest first, with who has acknowledged each and who has not. Anyone can
 * acknowledge one meant for them; posting, rewording and removing need permission to manage the team.
 */
export function AnnouncementsView({ scope }: { scope: TenantTasks }) {
  const dispatch = useAppDispatch()
  const { people, nameOf, now } = scope
  const state = useAppSelector(selectTeamComms)
  const canPost = people.can('team:update')
  const [form, setForm] = useState<{ announcement: Announcement | null } | null>(null)
  const [toDelete, setToDelete] = useState<Announcement | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const active = people.users.filter((u) => u.status === 'ACTIVE').map((u) => u.id)
  const items = state.announcements
    .filter((a) => a.tenantId === people.tenantId)
    .sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt))
  const rows = items.map((a) => ({ a, ack: acknowledgement(a, active) }))
  const waiting = rows.filter(
    ({ a, ack }) => ack.pending.includes(people.actorId) && a.postedByUserId !== people.actorId,
  ).length
  const complete = rows.filter(({ ack }) => ack.recipients.length > 0 && ack.pending.length === 0).length
  const channelName = (id: string | null) =>
    id ? (channelsOf(people.tenantId).find((c) => c.id === id)?.name ?? 'A chat channel') : 'Everyone'

  return (
    <div className="flex flex-col gap-6">
      <StatGrid>
        <StatCard
          label="Announcements"
          value={items.length}
          hint="Posted to your team"
          icon={MegaphoneIcon}
        />
        <StatCard
          label="Waiting for you"
          value={waiting}
          hint="Meant for you, not acknowledged yet"
          icon={BellRingIcon}
          valueClassName={waiting > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Read by everyone"
          value={complete}
          hint="Every recipient acknowledged"
          icon={CheckCheckIcon}
        />
      </StatGrid>

      {canPost && (
        <div>
          <Button onClick={() => setForm({ announcement: null })}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New announcement
          </Button>
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyResults
          icon={MegaphoneIcon}
          title="No announcements yet"
          description="Notices you post to your team appear here."
        />
      ) : (
        <ul className="flex flex-col gap-4" aria-label="Announcements">
          {rows.map(({ a, ack }) => {
            const mine = ack.recipients.includes(people.actorId)
            const done = a.acknowledgedByUserIds.includes(people.actorId)
            return (
              <li key={a.id}>
                <Card>
                  <CardContent className="flex flex-col gap-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-1">
                        <h2 className="text-base">{a.title}</h2>
                        <p className="text-muted-foreground text-xs">
                          {nameOf(a.postedByUserId)} · {formatDateTime(a.postedAt)}
                          {a.editedAt ? ` · edited ${formatAgo(a.editedAt, now)}` : ''}
                        </p>
                      </div>
                      <Badge variant="secondary" className="gap-1">
                        <UsersIcon className="size-3" aria-hidden />
                        {channelName(a.channelId)}
                      </Badge>
                    </div>
                    <p className="text-sm break-words whitespace-pre-wrap">{a.body}</p>
                    <div className="flex flex-col gap-2">
                      {ack.percent === null ? (
                        <p className="text-muted-foreground text-sm">Nobody else has to acknowledge this.</p>
                      ) : (
                        <>
                          <div className="flex items-center gap-3 text-sm">
                            <Progress
                              value={ack.percent}
                              aria-label={`${a.title}: ${ack.percent}% acknowledged`}
                              className="w-40 shrink-0"
                            />
                            <span className="tabular-nums">
                              {ack.acknowledged.length} of {ack.recipients.length} acknowledged
                            </span>
                          </div>
                          <button
                            type="button"
                            className="text-primary w-fit text-xs underline-offset-4 hover:underline"
                            aria-expanded={expanded === a.id}
                            onClick={() => setExpanded(expanded === a.id ? null : a.id)}
                          >
                            {expanded === a.id ? 'Hide who' : 'Show who'}
                          </button>
                          {expanded === a.id && (
                            <dl className="grid gap-3 text-sm sm:grid-cols-2">
                              <div>
                                <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                                  Acknowledged
                                </dt>
                                <dd>{ack.acknowledged.map(nameOf).join(', ') || 'Nobody yet'}</dd>
                              </div>
                              <div>
                                <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                                  Not yet
                                </dt>
                                <dd>{ack.pending.map(nameOf).join(', ') || 'Everyone has'}</dd>
                              </div>
                            </dl>
                          )}
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mine && !done && (
                        <Button
                          size="sm"
                          onClick={() => {
                            dispatch(announcementAcknowledged({ id: a.id, userId: people.actorId }))
                            notify.success('Acknowledged', 'Your team can see you have read it.')
                          }}
                        >
                          <CheckCheckIcon data-icon="inline-start" aria-hidden />
                          Acknowledge
                        </Button>
                      )}
                      {mine && done && <Badge variant="outline">You acknowledged this</Badge>}
                      {canPost && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setForm({ announcement: a })}>
                            <PencilIcon data-icon="inline-start" aria-hidden />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setToDelete(a)}
                          >
                            <Trash2Icon data-icon="inline-start" aria-hidden />
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <AnnouncementDialog
        scope={scope}
        announcement={form?.announcement ?? null}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this announcement?"
        description="It is removed for everyone in this session."
        confirmLabel="Delete announcement"
        destructive
        onConfirm={() => toDelete && dispatch(announcementDeleted({ id: toDelete.id }))}
      />
    </div>
  )
}
