'use client'

import {
  ArrowLeftIcon,
  HashIcon,
  MegaphoneIcon,
  MessagesSquareIcon,
  SearchIcon,
  SendIcon,
  SlidersHorizontalIcon,
  UserRoundIcon,
  UsersIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterSelect } from '@/components/admin/filter-bar'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import {
  dateKey,
  formatDate,
  formatDateTime,
  initials,
} from '@/features/super-admin/communication/shared/format'
import {
  TYPE_LABEL,
  channelRows,
  channelTitle,
  filterRows,
  writeBlock,
  type ChannelRow,
} from '@/features/team-admin/communications/chat-model'
import { dayLabel, listTime } from '@/features/team-admin/communications/email/email-folders'
import { fullName } from '@/features/team-admin/people/people-data'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { cn } from '@/lib/utils'
import { teamChatChannels } from '@/mocks/modules/hr-team-communication'
import { communicationNow, communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  MAX_CHAT_LENGTH,
  chatMessageSent,
  selectTeamComms,
  type ChatMessage,
} from '@/redux/team-admin/team-comms-slice'

const TYPE_ICON: Record<string, typeof HashIcon> = {
  GROUP: HashIcon,
  DIRECT: UserRoundIcon,
  ANNOUNCEMENT: MegaphoneIcon,
}

const TYPE_FILTERS = [
  { value: 'GROUP', label: 'Group chats' },
  { value: 'DIRECT', label: 'Direct chats' },
  { value: 'ANNOUNCEMENT', label: 'Announcements' },
]

/**
 * The team chat of an organization in one CRM, as a chat window: the channels on the left (a search, a filter, and each
 * with its last message under a heading for the day), and the open channel on the right with its messages as bubbles
 * (mine on the right, the others on the left) and a box to write and send a message. A person writes only in the chats they
 * are a member of; a channel of announcements takes no chat. Nothing leaves the tab.
 */
export function TeamChat({ people }: { people: TenantPeople }) {
  const dispatch = useAppDispatch()
  const { chatMessages } = useAppSelector(selectTeamComms)
  const nameOf = (id: string) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Former member'
  }
  const teamName = (id: string | null) => people.teams.find((t) => t.id === id)?.name ?? null
  const rows = useMemo(
    () =>
      channelRows(teamChatChannels, chatMessages, people.tenantId, new Set(people.teams.map((t) => t.id))),
    [chatMessages, people.tenantId, people.teams],
  )
  const [query, setQuery] = useState('')
  const [type, setType] = useState('ALL')
  const [showFilter, setShowFilter] = useState(false)
  const [pickedId, setPickedId] = useState<string | null | undefined>(undefined)
  const [draft, setDraft] = useState('')
  const [membersOpen, setMembersOpen] = useState(false)
  const titleOf = (row: ChannelRow) => channelTitle(row.channel, people.actorId, nameOf)
  const shown = filterRows(rows, { query, type }, titleOf)
  const now = communicationNow()
  // Nothing is chosen at first, so the newest chat with a message in it opens; on a small screen the list shows until one is chosen.
  const first = rows.find((r) => r.messages.length > 0) ?? rows[0]
  const selected =
    pickedId === null ? null : (rows.find((r) => r.channel.id === (pickedId ?? first?.channel.id)) ?? null)
  const block = selected ? writeBlock(selected.channel, people.actorId) : null
  const end = useRef<HTMLLIElement | null>(null)
  const count = selected?.messages.length ?? 0

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' })
  }, [selected?.channel.id, count])

  const groups = useMemo(() => {
    const out: Array<{ label: string; rows: ChannelRow[] }> = []
    for (const row of shown) {
      const label = dayLabel(row.lastAt, now)
      const last = out.at(-1)
      if (last && last.label === label) last.rows.push(row)
      else out.push({ label, rows: [row] })
    }
    return out
  }, [shown, now])

  const days = useMemo(() => {
    const out: Array<{ key: string; at: string; items: ChatMessage[] }> = []
    for (const m of selected?.messages ?? []) {
      const key = dateKey(m.sentAt)
      const last = out.at(-1)
      if (last && last.key === key) last.items.push(m)
      else out.push({ key, at: m.sentAt, items: [m] })
    }
    return out
  }, [selected?.messages])

  const send = () => {
    if (!selected || block || draft.trim() === '') return
    dispatch(
      chatMessageSent({
        tenantId: people.tenantId,
        channelId: selected.channel.id,
        senderUserId: people.actorId,
        body: draft,
        at: communicationNowIso(),
      }),
    )
    setDraft('')
  }

  if (rows.length === 0) {
    return (
      <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
        <h1 className="sr-only">Team chat</h1>
        <EmptyResults
          icon={MessagesSquareIcon}
          title="No team chat yet"
          description="Chats of your teams in this CRM appear here."
        />
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col" data-crm={people.crm}>
      <h1 className="sr-only">Team chat</h1>
      <div
        className="bg-card grid h-[calc(100dvh-8rem)] min-h-[30rem] grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]"
        data-slot="team-chat"
      >
        <div
          className={cn(
            'min-h-0 min-w-0 flex-col border-b lg:flex lg:border-r lg:border-b-0',
            selected ? 'hidden' : 'flex',
          )}
        >
          <div className="flex items-center gap-2 border-b p-3">
            <InputGroup className="h-9 flex-1 rounded-lg">
              <InputGroupAddon>
                <SearchIcon aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search chats"
                placeholder="Search"
              />
            </InputGroup>
            <Button
              variant={showFilter || type !== 'ALL' ? 'secondary' : 'outline'}
              className="h-9"
              aria-expanded={showFilter}
              onClick={() => setShowFilter((v) => !v)}
            >
              <SlidersHorizontalIcon data-icon="inline-start" aria-hidden />
              Filter
            </Button>
          </div>
          {showFilter && (
            <div className="bg-muted/40 flex flex-col gap-2 border-b p-3" role="group" aria-label="Filters">
              <FilterSelect
                label="Kind of chat"
                value={type}
                onValueChange={setType}
                allLabel="All chats"
                options={TYPE_FILTERS}
              />
            </div>
          )}

          {shown.length === 0 ? (
            <div className="p-4">
              <EmptyResults
                icon={MessagesSquareIcon}
                title="No chats match"
                description="Nothing matches the search and filter."
                onReset={() => {
                  setQuery('')
                  setType('ALL')
                }}
              />
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              {groups.map((group) => (
                <section key={group.label} aria-label={group.label}>
                  <h2 className="text-muted-foreground bg-muted/40 border-y px-4 py-1.5 text-xs font-medium first:border-t-0">
                    {group.label}
                  </h2>
                  <ul className="divide-y" aria-label={`Chats ${group.label}`}>
                    {group.rows.map((row) => (
                      <ChannelItem
                        key={row.channel.id}
                        row={row}
                        title={titleOf(row)}
                        selected={row.channel.id === selected?.channel.id}
                        now={now}
                        nameOf={nameOf}
                        onOpen={() => setPickedId(row.channel.id)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        <div className={cn('min-h-0 min-w-0 flex-col', selected ? 'flex' : 'hidden lg:flex')}>
          {selected ? (
            <section className="flex min-h-0 flex-1 flex-col" aria-label={`Chat ${titleOf(selected)}`}>
              <header className="flex items-center gap-3 border-b px-5 py-3.5">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="lg:hidden"
                  onClick={() => setPickedId(null)}
                  aria-label="Back to the chats"
                >
                  <ArrowLeftIcon aria-hidden />
                </Button>
                <ChannelAvatar type={selected.channel.channelType} title={titleOf(selected)} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <h2 className="font-heading truncate text-lg leading-tight">{titleOf(selected)}</h2>
                  <p className="text-muted-foreground truncate text-sm">
                    {TYPE_LABEL[selected.channel.channelType] ?? selected.channel.channelType}
                    {teamName(selected.channel.teamId) ? ` · ${teamName(selected.channel.teamId)}` : ''}
                    {selected.last ? ` · Last message ${formatDateTime(selected.last.sentAt)}` : ''}
                  </p>
                </div>
                <Button variant="outline" onClick={() => setMembersOpen(true)}>
                  <UsersIcon data-icon="inline-start" aria-hidden />
                  Members ({selected.channel.memberUserIds.length})
                </Button>
              </header>

              <ol
                className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5"
                aria-label="Messages"
              >
                {selected.messages.length === 0 && (
                  <li className="text-muted-foreground text-sm">
                    {block === 'ANNOUNCEMENT'
                      ? 'Nothing has been announced here yet.'
                      : 'No messages in this chat yet.'}
                  </li>
                )}
                {days.map((day) => (
                  <li key={day.key} className="flex flex-col gap-5" aria-label={formatDate(day.at)}>
                    <p className="text-muted-foreground flex items-center gap-3 text-xs">
                      <span className="bg-border h-px flex-1" aria-hidden />
                      {formatDate(day.at)}
                      <span className="bg-border h-px flex-1" aria-hidden />
                    </p>
                    <ol className="flex flex-col gap-4">
                      {day.items.map((m) => (
                        <Bubble
                          key={m.id}
                          message={m}
                          mine={m.senderUserId === people.actorId}
                          sender={nameOf(m.senderUserId)}
                          group={selected.channel.channelType !== 'DIRECT'}
                        />
                      ))}
                    </ol>
                  </li>
                ))}
                <li ref={end} aria-hidden className="h-0" />
              </ol>

              <div className="border-t px-5 py-4">
                {block ? (
                  <p className="text-muted-foreground text-sm" role="note">
                    {block === 'ANNOUNCEMENT'
                      ? 'Announcements are one-way. Post one from Announcements & Meetings.'
                      : 'You are not a member of this chat, so you can read it but not write in it.'}
                  </p>
                ) : (
                  <form
                    className="flex items-end gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      send()
                    }}
                  >
                    <Textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHAT_LENGTH))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          send()
                        }
                      }}
                      aria-label="Message"
                      placeholder={`Message ${titleOf(selected)}`}
                      rows={1}
                      className="max-h-32 min-h-10 resize-none rounded-xl"
                    />
                    <Button
                      type="submit"
                      size="icon"
                      className="size-10 shrink-0 rounded-full"
                      disabled={draft.trim() === ''}
                      aria-label="Send message"
                    >
                      <SendIcon aria-hidden />
                    </Button>
                  </form>
                )}
              </div>

              <Sheet open={membersOpen} onOpenChange={setMembersOpen}>
                <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-sm">
                  <SheetHeader>
                    <SheetTitle>Members of {titleOf(selected)}</SheetTitle>
                    <SheetDescription>
                      Created {formatDateTime(selected.channel.createdAt)} by{' '}
                      {nameOf(selected.channel.createdByUserId)}.
                    </SheetDescription>
                  </SheetHeader>
                  <ul className="flex flex-col gap-3 px-4 pb-4" aria-label="Members">
                    {selected.channel.memberUserIds.map((id) => (
                      <li key={id} className="flex items-center gap-3">
                        <Avatar>
                          <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                            {initials(nameOf(id))}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium">{nameOf(id)}</span>
                      </li>
                    ))}
                  </ul>
                </SheetContent>
              </Sheet>
            </section>
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="flex max-w-xs flex-col items-center gap-3">
                <span className="bg-primary/10 text-primary grid size-16 place-items-center rounded-2xl">
                  <MessagesSquareIcon aria-hidden className="size-8" />
                </span>
                <p className="font-heading text-lg">Choose a chat</p>
                <p className="text-muted-foreground text-sm">
                  Pick one from the list to read it and write in it.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ChannelAvatar({ type, title }: { type: string; title: string }) {
  const Icon = TYPE_ICON[type]
  return (
    <Avatar size="lg">
      <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
        {type === 'DIRECT' ? initials(title) : <Icon aria-hidden className="size-4" />}
      </AvatarFallback>
    </Avatar>
  )
}

function ChannelItem({
  row,
  title,
  selected,
  now,
  nameOf,
  onOpen,
}: {
  row: ChannelRow
  title: string
  selected: boolean
  now: number
  nameOf: (id: string) => string
  onOpen: () => void
}) {
  const { channel, last } = row
  return (
    <li
      className={cn(
        'border-l-4',
        selected ? 'bg-primary/10 border-l-primary' : 'hover:bg-muted/50 border-l-transparent',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? 'true' : undefined}
        className="focus-visible:ring-ring flex w-full items-start gap-3 p-3 text-left outline-none focus-visible:ring-2"
      >
        <ChannelAvatar type={channel.channelType} title={title} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold">{title}</span>
            <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
              {last ? listTime(row.lastAt, now) : ''}
            </span>
          </span>
          <span className="text-muted-foreground line-clamp-2 text-xs">
            {last ? `${nameOf(last.senderUserId)}: ${last.body}` : 'No messages yet'}
          </span>
        </span>
      </button>
    </li>
  )
}

function Bubble({
  message,
  mine,
  sender,
  group,
}: {
  message: ChatMessage
  mine: boolean
  sender: string
  group: boolean
}) {
  return (
    <li
      className={cn('flex items-end gap-2.5', mine ? 'flex-row-reverse' : 'flex-row')}
      data-slot="chat-bubble"
      data-mine={mine || undefined}
    >
      <Avatar size="sm">
        <AvatarFallback
          className={cn(
            'text-xs font-semibold',
            mine ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          {initials(sender)}
        </AvatarFallback>
      </Avatar>
      <div className={cn('flex max-w-[78%] flex-col gap-1', mine ? 'items-end' : 'items-start')}>
        {!mine && group && <span className="text-muted-foreground text-xs font-medium">{sender}</span>}
        <p
          className={cn(
            'rounded-2xl px-4 py-2.5 text-sm break-words whitespace-pre-wrap shadow-xs',
            mine
              ? 'bg-primary text-primary-foreground rounded-br-md'
              : 'bg-muted text-foreground rounded-bl-md',
          )}
        >
          {message.body}
        </p>
        <time dateTime={message.sentAt} className="text-muted-foreground text-xs">
          {mine ? 'You · ' : ''}
          {new Date(message.sentAt).toISOString().slice(11, 16)}
        </time>
      </div>
    </li>
  )
}
