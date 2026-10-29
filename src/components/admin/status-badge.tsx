import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

/** The coloured dot in front of a status. Colours come from the theme tokens. */
const DOT: Record<StatusTone, string> = {
  success: 'bg-chart-5',
  warning: 'bg-sidebar-primary',
  danger: 'bg-destructive',
  info: 'bg-primary',
  neutral: 'bg-muted-foreground',
}

/** A status as a small outlined badge with a coloured dot, so it is not told apart by colour alone. */
export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: StatusTone
  children: React.ReactNode
  className?: string
}) {
  return (
    <Badge variant="outline" className={cn('gap-1.5 font-normal', className)} data-tone={tone}>
      <span aria-hidden className={cn('size-1.5 rounded-full', DOT[tone])} />
      {children}
    </Badge>
  )
}
