import type { ReactNode } from 'react';

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-10 text-center text-muted-foreground">{children}</div>;
}
