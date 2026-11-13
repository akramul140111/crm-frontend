'use client'

import { MailIcon, PlusIcon } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { notify } from '@/components/admin/notify'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ComposeDialog } from '@/features/super-admin/communication/inbox/compose-dialog'
import type { ConversationRow } from '@/features/super-admin/communication/inbox/inbox-model'
import { useInbox } from '@/features/super-admin/communication/inbox/use-inbox'
import { EmailList } from '@/features/team-admin/communications/email/email-list'
import { EmailReader } from '@/features/team-admin/communications/email/email-reader'
import {
  FOLDERS,
  folderCounts,
  inFolder,
  type Folder,
} from '@/features/team-admin/communications/email/email-folders'
import type { CrmModule } from '@/lib/crm-module'
import type { ConversationChannel } from '@/mocks/communication/types'
import { conversationStarToggled } from '@/redux/communication/communication-slice'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { cn } from '@/lib/utils'

const CHANNELS: readonly ConversationChannel[] = ['EMAIL']

/**
 * The Email page as a mail client: the folders on the left (Inbox, Starred, Sent items, Deleted items, with how many
 * emails each holds), the emails of the folder in the middle under a heading for each day, and the open thread on the
 * right with the actions on it. It reads the same email conversations and does the same things as the two-pane inbox of
 * the other pages; only the way it looks differs. Below a large screen the folders become a row and the list and the
 * thread take turns.
 */
export function EmailClient({ crm }: { crm: CrmModule }) {
  const [folder, setFolder] = useState<Folder>('INBOX')
  const rowFilter = useCallback((row: ConversationRow) => inFolder(row, folder), [folder])
  const inbox = useInbox({ crm, channels: CHANNELS, teamOnly: false, pageSize: 30, rowFilter })
  const { dispatch } = useCommunication(crm)
  const { canWork, allRows, selected, setPicked } = inbox
  const [composeOpen, setComposeOpen] = useState(false)
  const counts = useMemo(() => folderCounts(allRows), [allRows])
  const current = FOLDERS.find((f) => f.id === folder) ?? FOLDERS[0]

  const toggleStar = (row: ConversationRow) => {
    dispatch(conversationStarToggled({ crm, id: row.conversation.id }))
    notify.success(row.conversation.starred ? 'Star removed' : 'Starred', 'Changed in this session only.')
  }

  return (
    <div className="flex w-full flex-col gap-4" data-crm={crm}>
      <h1 className="sr-only">Email</h1>

      <Card
        className="flex h-[46rem] max-h-[calc(100dvh-7rem)] min-h-[34rem] flex-col gap-0 overflow-hidden rounded-2xl py-0 xl:grid xl:grid-cols-[13rem_minmax(20rem,24rem)_minmax(0,1fr)]"
        data-slot="email-client"
      >
        <nav
          aria-label="Email folders"
          className={cn(
            'relative flex shrink-0 flex-row items-center gap-1 overflow-x-auto border-b p-3 xl:flex-col xl:items-stretch xl:border-r xl:border-b-0',
            selected && 'hidden lg:flex',
          )}
        >
          {canWork && (
            <Button className="hidden h-10 w-full xl:mb-3 xl:flex" onClick={() => setComposeOpen(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New Message
            </Button>
          )}
          {FOLDERS.map((f) => {
            const active = f.id === folder
            const count = counts[f.id]
            return (
              <button
                key={f.id}
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => {
                  setFolder(f.id)
                  setPicked(null)
                }}
                className={cn(
                  'focus-visible:ring-ring flex shrink-0 items-center gap-3 rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-2 xl:w-full',
                  active
                    ? 'bg-primary/10 text-primary border-primary/30 font-semibold'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground border-transparent',
                )}
              >
                <f.icon aria-hidden className="size-4 shrink-0" />
                <span className="flex-1 text-left">{f.label}</span>
                <span className="text-xs tabular-nums">
                  {count.unread > 0 && f.id !== 'DELETED' ? (
                    <Badge variant={active ? 'default' : 'secondary'}>
                      {count.unread}
                      <span className="sr-only"> unread of {count.total}</span>
                    </Badge>
                  ) : (
                    <>
                      {count.total}
                      <span className="sr-only"> emails</span>
                    </>
                  )}
                </span>
              </button>
            )
          })}
        </nav>

        <div className="flex min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)] xl:contents">
          <div
            className={cn(
              'min-h-0 min-w-0 flex-1 flex-col lg:flex lg:flex-none lg:border-r',
              selected ? 'hidden' : 'flex',
            )}
          >
            <EmailList inbox={inbox} folder={current} onToggleStar={toggleStar} />
          </div>

          <div className={cn('min-h-0 min-w-0 flex-1 flex-col', selected ? 'flex' : 'hidden lg:flex')}>
            {selected ? (
              <EmailReader
                key={selected.conversation.id}
                crm={crm}
                row={selected}
                onBack={() => setPicked(null)}
                onToggleStar={() => toggleStar(selected)}
              />
            ) : (
              <div className="grid flex-1 place-items-center p-8 text-center">
                <div className="flex max-w-xs flex-col items-center gap-3">
                  <span className="bg-primary/10 text-primary grid size-16 place-items-center rounded-2xl">
                    <MailIcon aria-hidden className="size-8" />
                  </span>
                  <p className="font-heading text-lg">Select an email to read</p>
                  <p className="text-muted-foreground text-sm">
                    Pick one from the list to read the thread, assign it, add a note or reply.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {canWork && (
        <>
          <Button className="w-full xl:hidden" onClick={() => setComposeOpen(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            New Message
          </Button>
          <ComposeDialog
            crm={crm}
            channels={['EMAIL']}
            open={composeOpen}
            onOpenChange={setComposeOpen}
            onStarted={(id) => setPicked(id)}
          />
        </>
      )}
    </div>
  )
}
