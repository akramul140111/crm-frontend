'use client';

import type { ReactNode } from 'react';
import { usePermissions } from '@/lib/hooks';

/** Shown in place of a page the user lacks permission for. */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { me, can } = usePermissions();
  if (!me) return null;
  if (!anyOf.some(can)) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center">
        <h1 className="text-lg font-semibold">No access</h1>
        <p className="mt-1 text-muted-foreground">
          Your role does not include access to this page. Ask a tenant owner if you need it.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
