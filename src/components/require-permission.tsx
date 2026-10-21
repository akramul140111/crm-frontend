'use client'

import type { ReactNode } from 'react'
import { usePermissions } from '@/lib/hooks'

/** Shown in place of a page the user lacks permission for. */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { me, can } = usePermissions()
  if (!me) return null
  if (!anyOf.some(can)) {
    return (
      <div className="border-border bg-surface rounded-lg border p-8 text-center">
        <h1 className="text-lg font-semibold">No access</h1>
        <p className="text-muted-foreground mt-1">
          Your role does not include access to this page. Ask a tenant owner if you need it.
        </p>
      </div>
    )
  }
  return <>{children}</>
}
