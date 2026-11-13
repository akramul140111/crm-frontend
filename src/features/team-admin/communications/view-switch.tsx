'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface ViewOption {
  value: string
  label: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
}

/** The view a page is on, from `?view=`: the first option when it is missing or unknown. */
export function useView(views: readonly ViewOption[]): string {
  const asked = useSearchParams().get('view')
  return views.find((v) => v.value === asked)?.value ?? views[0].value
}

/**
 * A row of links that switch a page between its views (for example Conversations and Delivery). Each view is its own
 * address, `?view=<value>`, so a view can be linked to, and the first view is the page without a query.
 */
export function ViewSwitch({
  views,
  current,
  path,
  label,
}: {
  views: readonly ViewOption[]
  current: string
  /** The page's own path, without a query. */
  path: string
  label: string
}) {
  return (
    <nav
      aria-label={label}
      className="bg-muted/60 flex w-fit max-w-full flex-wrap gap-1 rounded-xl p-1"
      data-slot="view-switch"
    >
      {views.map((view, index) => {
        const active = view.value === current
        return (
          <Link
            key={view.value}
            href={index === 0 ? path : `${path}?view=${view.value}`}
            aria-current={active ? 'page' : undefined}
            className={cn(
              buttonVariants({ variant: active ? 'default' : 'ghost', size: 'sm' }),
              !active && 'text-muted-foreground',
            )}
          >
            <view.icon aria-hidden />
            {view.label}
          </Link>
        )
      })}
    </nav>
  )
}
