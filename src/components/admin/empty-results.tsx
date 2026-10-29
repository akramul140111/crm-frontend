import { SearchXIcon, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'

/** What a table shows when nothing matches the search and filters, or when there is nothing yet. */
export function EmptyResults({
  title,
  description,
  icon: Icon = SearchXIcon,
  onReset,
  resetLabel = 'Reset filters',
  action,
}: {
  title: string
  description: string
  icon?: LucideIcon
  /** Shown as a button when filters are set. */
  onReset?: () => void
  resetLabel?: string
  action?: React.ReactNode
}) {
  return (
    <Empty className="border border-dashed" data-slot="empty-results">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {(onReset || action) && (
        <EmptyContent>
          {onReset && (
            <Button variant="outline" size="sm" onClick={onReset}>
              {resetLabel}
            </Button>
          )}
          {action}
        </EmptyContent>
      )}
    </Empty>
  )
}
