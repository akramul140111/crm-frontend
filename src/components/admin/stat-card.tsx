import type { LucideIcon } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** One headline number with a label, an optional line under it and an icon. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  className,
  valueClassName,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: LucideIcon
  className?: string
  /** Colours the number, for example red for a failure. */
  valueClassName?: string
}) {
  return (
    <Card className={cn('gap-0 py-0 transition-shadow hover:shadow-md', className)} data-slot="stat-card">
      <CardContent className="flex items-start justify-between gap-3 p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-muted-foreground text-sm">{label}</p>
          <p className={cn('text-2xl leading-none font-semibold tabular-nums', valueClassName)}>{value}</p>
          {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
        </div>
        {Icon && (
          <span
            aria-hidden
            data-slot="stat-icon"
            className="grid size-11 shrink-0 place-items-center rounded-xl"
          >
            <Icon className="size-5" />
          </span>
        )}
      </CardContent>
    </Card>
  )
}

/** A responsive row of stat cards. */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-4', className)} data-slot="stat-grid">
      {children}
    </div>
  )
}
