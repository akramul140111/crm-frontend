import { CircleCheckIcon, CircleDashedIcon } from 'lucide-react'
import { showcaseData, type DonutSegment } from '@/features/auth/login-showcase-data'
import { cn } from '@/lib/utils'

const RING_RADIUS = 36
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/** Loans that are approved or about to close get a tick; the rest a dashed circle. */
const NEARLY_DONE = new Set(['CONDITIONALLY_APPROVED', 'CLEAR_TO_CLOSE'])

/** Segment colours for the ring, its legend dots and the legend share one list, so they always agree. */
const SEGMENT_STYLES = [
  { stroke: 'stroke-primary', dot: 'bg-primary' },
  { stroke: 'stroke-primary/50', dot: 'bg-primary/50' },
  { stroke: 'stroke-primary/20', dot: 'bg-primary/20' },
]

function Donut({ total, segments }: { total: number; segments: DonutSegment[] }) {
  return (
    <svg viewBox="0 0 100 100" className="size-24" aria-hidden data-slot="loan-ring">
      <circle cx="50" cy="50" r={RING_RADIUS} fill="none" strokeWidth="12" className="stroke-muted" />
      {segments.map((segment, index) => (
        <circle
          key={segment.label}
          cx="50"
          cy="50"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="12"
          className={SEGMENT_STYLES[index]?.stroke}
          strokeDasharray={`${segment.share * RING_LENGTH} ${RING_LENGTH}`}
          strokeDashoffset={-segment.start * RING_LENGTH}
          transform="rotate(-90 50 50)"
        />
      ))}
      <text x="50" y="49" textAnchor="middle" className="fill-foreground text-xl font-semibold">
        {total}
      </text>
      <text x="50" y="62" textAnchor="middle" className="fill-muted-foreground text-xs">
        loans
      </text>
    </svg>
  )
}

/**
 * The CRM preview beside the login form: three stat cards (mortgage pipeline, realtor listings, leads), a
 * short list of loans closing soon and a loan-status ring. Everything comes from the mock data, and it is
 * decoration only, so it is hidden from screen readers.
 */
export function LoginShowcase({ className }: { className?: string }) {
  const data = showcaseData()

  return (
    <div
      aria-hidden
      data-slot="login-showcase"
      className={cn('relative w-full max-w-xl pr-6 pb-14', className)}
    >
      <div className="bg-card text-card-foreground flex flex-col gap-2 rounded-2xl p-3 shadow-xl">
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-primary text-primary-foreground flex flex-col gap-1 rounded-xl p-3">
            <p className="text-xs opacity-90">Pipeline volume</p>
            <p className="text-2xl font-semibold">{data.pipelineVolume}</p>
            <p className="bg-primary-foreground/10 w-fit rounded px-1.5 py-0.5 text-xs">
              {data.openLoans} open loans
            </p>
          </div>

          <div className="ring-border flex flex-col gap-1 rounded-xl p-3 ring-1">
            <p className="text-muted-foreground text-xs">Active listings</p>
            <p className="text-2xl font-semibold">{data.activeListings}</p>
            <div className="bg-muted h-1.5 overflow-hidden rounded-full">
              <div
                className="bg-primary h-full rounded-full"
                style={{ width: `${data.activeListingShare}%` }}
              />
            </div>
            <p className="text-muted-foreground text-xs">of {data.totalListings} listings</p>
          </div>

          <div className="ring-border flex flex-col gap-1 rounded-xl p-3 ring-1">
            <p className="text-muted-foreground text-xs">Leads</p>
            <p className="text-2xl font-semibold">{data.totalLeads}</p>
            <div className="flex h-7 items-end gap-1">
              {data.leadBars.map((bar, index) => (
                <div
                  key={bar.label}
                  title={`${bar.label}: ${bar.count}`}
                  className={cn('w-full rounded-sm', index === 0 ? 'bg-primary' : 'bg-primary/30')}
                  style={{ height: `${bar.height}%` }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="ring-border rounded-xl ring-1">
          <div className="flex items-center justify-between px-3 py-2">
            <p className="text-xs font-semibold">Loans closing soon</p>
            <p className="text-muted-foreground text-xs">Est. close</p>
          </div>
          <ul className="divide-border divide-y border-t">
            {data.closingSoon.map((loan) => (
              // The right side stays empty: the floating status card sits over it.
              <li
                key={loan.id}
                title={loan.statusLabel}
                className="flex items-center gap-2 py-2 pr-44 pl-3 text-xs"
              >
                {NEARLY_DONE.has(loan.status) ? (
                  <CircleCheckIcon className="text-primary size-3.5 shrink-0" />
                ) : (
                  <CircleDashedIcon className="text-muted-foreground size-3.5 shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {loan.loanNumber} · {loan.borrower}
                </span>
                <span className="text-muted-foreground shrink-0">{loan.closing}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="bg-card text-card-foreground absolute right-0 bottom-0 w-44 rounded-xl p-3 shadow-xl">
        <p className="text-xs font-semibold">Loan status</p>
        <div className="flex justify-center py-1">
          <Donut total={data.loanStatus.total} segments={data.loanStatus.segments} />
        </div>
        <ul className="flex flex-col gap-1">
          {data.loanStatus.segments.map((segment, index) => (
            <li key={segment.label} className="flex items-center gap-2 text-xs">
              <span className={cn('size-2 rounded-full', SEGMENT_STYLES[index]?.dot)} />
              <span className="text-muted-foreground flex-1">{segment.label}</span>
              <span className="font-medium">{segment.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
