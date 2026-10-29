'use client'

import { BellIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { notificationsFor, shortDate } from '@/features/notifications/notifications'
import { cn } from '@/lib/utils'
import { useGetSessionQuery } from '@/redux/auth/auth-api'

/** Bell with an unread dot and a list of the latest in-app notifications for the signed-in user. */
export function NotificationsMenu({ className }: { className?: string }) {
  const { data } = useGetSessionQuery()
  const { items, unread } = notificationsFor(data?.user.id)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="icon" className={cn('relative', className)} />}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <BellIcon />
        {unread > 0 && (
          <span
            aria-hidden
            className="bg-destructive ring-muted absolute top-2 right-2 size-2 rounded-full ring-2"
          />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-foreground flex items-center justify-between font-medium">
            Notifications
            {unread > 0 && <span className="text-muted-foreground font-normal">{unread} unread</span>}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">You&apos;re all caught up.</p>
        ) : (
          <ul className="flex max-h-80 flex-col overflow-y-auto">
            {items.map((item) => (
              <li key={item.id} className="hover:bg-muted flex gap-3 rounded-md px-2 py-2">
                <span
                  aria-hidden
                  className={cn(
                    'mt-1.5 size-2 shrink-0 rounded-full',
                    item.unread ? 'bg-primary' : 'bg-transparent',
                  )}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={cn('text-sm', item.unread && 'font-medium')}>{item.title}</span>
                  <span className="text-muted-foreground truncate text-xs">{item.body}</span>
                </div>
                <time dateTime={item.createdAt} className="text-muted-foreground shrink-0 text-xs">
                  {shortDate(item.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
