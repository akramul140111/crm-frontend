import {
  utilizationLevel,
  type UtilizationLevel,
} from '@/features/super-admin/platform-control/rate-limits/metrics'
import { formatPercent } from '@/features/super-admin/platform-control/shared/format'
import { cn } from '@/lib/utils'

const FILL: Record<UtilizationLevel, string> = {
  normal: 'bg-primary',
  high: 'bg-sidebar-primary',
  critical: 'bg-destructive',
}

/** How full a policy's current window is. The number is always shown, so colour is never the only signal. */
export function UtilizationBar({ pct, label }: { pct: number; label: string }) {
  const level = utilizationLevel(pct)
  const shown = Math.min(100, Math.max(0, pct))
  return (
    <div className="flex min-w-32 items-center gap-2" data-level={level}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(shown)}
        className="bg-muted h-2 flex-1 overflow-hidden rounded-full"
      >
        <div
          className={cn('h-full rounded-full transition-[width]', FILL[level])}
          style={{ width: `${shown}%` }}
        />
      </div>
      <span className="w-10 text-right text-xs tabular-nums">{formatPercent(pct)}</span>
    </div>
  )
}
