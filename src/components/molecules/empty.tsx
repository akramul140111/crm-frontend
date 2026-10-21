import type { ReactNode } from 'react'

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-muted-foreground py-10 text-center">{children}</div>
}
