'use client'

import { cx } from '@/lib/cx'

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
    <div role="tablist" className="border-border mb-4 flex gap-1 border-b">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cx(
            '-mb-px border-b-2 px-3 py-2 font-medium',
            value === t.value
              ? 'border-brand text-text'
              : 'text-muted-foreground hover:text-text border-transparent',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
