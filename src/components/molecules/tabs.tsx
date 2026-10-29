'use client'

import { cx } from '@/lib/cx'

/**
 * Chevron tabs for a plain value list (the same look as `components/ui/tabs.tsx`, whose chevron shape comes from
 * `src/styles/utilities.css`): arrow-shaped tabs, the selected one filled with the primary colour.
 */
export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T
  onChange: (v: T) => void
  tabs: { value: T; label: string }[]
}) {
  return (
    <div
      role="tablist"
      data-slot="tabs-list"
      className="bg-border mb-4 inline-flex h-10 w-fit max-w-full items-stretch overflow-x-auto overflow-y-hidden rounded-md"
    >
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          data-slot="tabs-trigger"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cx(
            'focus-visible:ring-ring inline-flex min-w-24 flex-none items-center justify-center px-6 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset',
            value === t.value
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
