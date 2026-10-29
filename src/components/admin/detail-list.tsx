import { cn } from '@/lib/utils'

/** Label and value pairs for a details panel: a definition list that reads well on narrow screens. */
export function DetailList({
  items,
  className,
}: {
  items: ReadonlyArray<{ label: string; value: React.ReactNode }>
  className?: string
}) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2', className)} data-slot="detail-list">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground text-xs">{item.label}</dt>
          <dd className="break-words">{item.value ?? <span className="text-muted-foreground">None</span>}</dd>
        </div>
      ))}
    </dl>
  )
}
