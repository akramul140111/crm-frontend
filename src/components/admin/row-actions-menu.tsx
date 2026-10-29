'use client'

import { MoreHorizontalIcon, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export interface RowAction {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
  /** Puts a divider above this action. */
  separated?: boolean
}

/**
 * The "…" menu at the end of a table row: a rounded square with a thin teal outline and three teal dots. The Action
 * column centres it.
 */
export function RowActionsMenu({ label, actions }: { label: string; actions: readonly RowAction[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            aria-label={`Actions for ${label}`}
            className="border-action/40 bg-card text-action hover:bg-action/10 hover:text-action aria-expanded:bg-action/10 aria-expanded:text-action size-9 rounded-xl shadow-xs"
          />
        }
        onClick={(event) => event.stopPropagation()}
      >
        <MoreHorizontalIcon aria-hidden className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuGroup>
          {actions.map((action) => (
            <div key={action.label} className="contents">
              {action.separated && <DropdownMenuSeparator />}
              <DropdownMenuItem
                variant={action.destructive ? 'destructive' : 'default'}
                disabled={action.disabled}
                onClick={action.onSelect}
              >
                {action.icon && <action.icon aria-hidden />}
                {action.label}
              </DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
