'use client'

import { ActivityIcon, LogInIcon, MessagesSquareIcon, ScrollTextIcon, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterSelect } from '@/components/admin/filter-bar'
import { ALL } from '@/components/admin/table-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatAgo, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import type { ActivityEntry, ActivityKind } from '@/features/team-admin/people/users/user-profile-data'

const PAGE = 10

const KIND: Record<ActivityKind, { label: string; icon: LucideIcon }> = {
  SIGN_IN: { label: 'Sign-ins', icon: LogInIcon },
  AUDIT: { label: 'Account changes', icon: ScrollTextIcon },
  LEAD: { label: 'Lead activity', icon: MessagesSquareIcon },
}

/** A timeline of what the person has done lately: when they signed in, what they changed, and who they worked with. */
export function UserProfileActivity({ activity }: { activity: readonly ActivityEntry[] }) {
  const [kind, setKind] = useState(ALL)
  const [shown, setShown] = useState(PAGE)
  const filtered = kind === ALL ? activity : activity.filter((a) => a.kind === kind)
  const visible = filtered.slice(0, shown)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity log</CardTitle>
        <CardDescription>
          Sign-ins, changes made in the account and work on leads, newest first. {activity.length}{' '}
          {activity.length === 1 ? 'entry' : 'entries'} in all.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <FilterSelect
            label="Activity type"
            value={kind}
            onValueChange={(value) => {
              setKind(value)
              setShown(PAGE)
            }}
            allLabel="All activity"
            options={(Object.keys(KIND) as ActivityKind[]).map((value) => ({
              value,
              label: KIND[value].label,
            }))}
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyResults
            icon={ActivityIcon}
            title="No activity"
            description={
              activity.length === 0
                ? 'Nothing has been recorded for this person yet.'
                : 'No entries of this type. Choose another type.'
            }
            onReset={kind !== ALL ? () => setKind(ALL) : undefined}
            resetLabel="Show all activity"
          />
        ) : (
          <ol className="flex flex-col divide-y" aria-label="Activity log">
            {visible.map((entry) => {
              const Icon = KIND[entry.kind].icon
              return (
                <li key={entry.id} className="flex items-start gap-3 py-3">
                  <span
                    aria-hidden
                    className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-full"
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{entry.title}</span>
                    <span className="text-muted-foreground text-xs break-words">{entry.detail}</span>
                  </div>
                  <time
                    dateTime={entry.at}
                    title={formatDateTime(entry.at)}
                    className="text-muted-foreground shrink-0 text-xs whitespace-nowrap"
                  >
                    {formatAgo(entry.at)}
                  </time>
                </li>
              )
            })}
          </ol>
        )}
        {filtered.length > shown && (
          <Button variant="outline" className="self-center" onClick={() => setShown((n) => n + PAGE)}>
            Show more ({filtered.length - shown} left)
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
