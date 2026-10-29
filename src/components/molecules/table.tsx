import type { ReactNode } from 'react'

/** Table wrapper that scrolls horizontally on narrow screens. */
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-border bg-muted text-muted-foreground border-b text-xs tracking-wide uppercase">
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-border [&>tr:nth-child(odd)]:bg-card [&>tr:nth-child(even)]:bg-muted [&>tr:hover]:bg-accent [&_td]:px-3 [&_td]:py-2.5 [&>tr]:border-b [&>tr:last-child]:border-0">
          {children}
        </tbody>
      </table>
    </div>
  )
}
