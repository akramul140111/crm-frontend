import { ArmchairIcon } from 'lucide-react'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  INVITATION_STATUS_LABEL,
  USER_STATUS_LABEL,
  fullName,
  userInitials,
  type SeatSummary,
} from '@/features/team-admin/people/people-data'
import type { InvitationStatus, TeamUser, UserStatus } from '@/features/team-admin/people/types'
import { cn } from '@/lib/utils'

const USER_TONE: Record<UserStatus, StatusTone> = {
  ACTIVE: 'success',
  INVITED: 'info',
  SUSPENDED: 'warning',
  DEACTIVATED: 'neutral',
}

const INVITATION_TONE: Record<InvitationStatus, StatusTone> = {
  SENT: 'info',
  ACCEPTED: 'success',
  EXPIRED: 'warning',
  REVOKED: 'neutral',
}

export const UserStatusBadge = ({ status }: { status: UserStatus }) => (
  <StatusBadge tone={USER_TONE[status]}>{USER_STATUS_LABEL[status]}</StatusBadge>
)

export const InvitationStatusBadge = ({ status }: { status: InvitationStatus }) => (
  <StatusBadge tone={INVITATION_TONE[status]}>{INVITATION_STATUS_LABEL[status]}</StatusBadge>
)

/** A person's initials in a circle, with their name and email beside it. */
export function UserCell({
  user,
  className,
}: {
  user: Pick<TeamUser, 'firstName' | 'lastName' | 'email'>
  className?: string
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <Avatar>
        <AvatarFallback className="bg-primary/10 text-primary font-medium">
          {userInitials(user)}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{fullName(user)}</span>
        <span className="text-muted-foreground truncate text-xs">{user.email}</span>
      </div>
    </div>
  )
}

/** A bar with the figures written beside it, so colour is never the only signal. */
export function Meter({ pct, label, tone }: { pct: number; label: string; tone: 'ok' | 'near' | 'full' }) {
  const shown = Math.min(100, Math.max(0, pct))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown)}
      className="bg-muted h-2 w-full overflow-hidden rounded-full"
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width]',
          tone === 'full' ? 'bg-destructive' : tone === 'near' ? 'bg-warning' : 'bg-primary',
        )}
        style={{ width: `${shown}%` }}
      />
    </div>
  )
}

const SEAT_TITLE = { MORTGAGE: 'Mortgage CRM seats', REALTOR: 'Realtor CRM seats' } as const

/**
 * The seats the organization bought for each CRM, and how many are taken. Small tiles made to sit in the header of the page,
 * on the header's own background.
 */
export function SeatsPanel({ seats }: { seats: readonly SeatSummary[] }) {
  if (seats.length === 0) return null
  return (
    <section aria-label="Seats" className={cn('grid gap-3 *:min-w-0', seats.length > 1 && 'md:grid-cols-2')}>
      {seats.map((seat) => {
        const pct = seat.purchased === 0 ? 0 : (seat.used / seat.purchased) * 100
        const tone = seat.available === 0 ? 'full' : pct >= 80 ? 'near' : 'ok'
        return (
          <div
            key={seat.licenseType}
            data-slot="seat-card"
            className="bg-card/80 ring-border flex flex-col gap-2 rounded-md p-3 ring-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                <ArmchairIcon className="text-primary size-4" aria-hidden />
                {SEAT_TITLE[seat.licenseType]}
              </p>
              <p className="text-xl leading-none font-semibold tabular-nums">
                {seat.used}
                <span className="text-muted-foreground text-sm font-normal">
                  {' '}
                  of {seat.purchased} seats used
                </span>
              </p>
            </div>
            <Meter pct={pct} tone={tone} label={SEAT_TITLE[seat.licenseType]} />
            <p className="text-muted-foreground text-xs tabular-nums">
              {seat.available === 0
                ? 'No seats left. Add seats before inviting more people.'
                : `${seat.available} ${seat.available === 1 ? 'seat' : 'seats'} available`}
              . Deactivating a user frees their seat.
            </p>
          </div>
        )
      })}
    </section>
  )
}
