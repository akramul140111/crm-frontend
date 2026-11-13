import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { STATUS_LABEL, TEMPERATURE_LABEL } from '@/features/team-admin/leads-crm/leads-data'
import type { LeadStatus, LeadTag, Temperature } from '@/features/team-admin/leads-crm/types'
import { cn } from '@/lib/utils'

const STATUS_TONE: Record<LeadStatus, StatusTone> = {
  NEW: 'info',
  CONTACTED: 'info',
  QUALIFIED: 'success',
  APPOINTMENT_SET: 'success',
  NURTURE: 'warning',
  CONVERTED: 'success',
  DEAD: 'neutral',
  MERGED: 'neutral',
}

export const LeadStatusBadge = ({ status }: { status: LeadStatus }) => (
  <StatusBadge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusBadge>
)

const TEMPERATURE_STYLE: Record<Temperature, string> = {
  HOT: 'bg-destructive/10 text-destructive',
  WARM: 'bg-warning/15 text-warning',
  COLD: 'bg-info/15 text-info',
  DEAD: 'bg-muted text-muted-foreground',
}

/** Hot, warm, cold or dead, in words as well as colour. */
export const TemperatureBadge = ({ temperature }: { temperature: Temperature }) => (
  <Badge variant="outline" className={cn('border-transparent', TEMPERATURE_STYLE[temperature])}>
    {TEMPERATURE_LABEL[temperature]}
  </Badge>
)

/** A tag as a small pill. */
export const TagPill = ({ tag, className }: { tag: Pick<LeadTag, 'name'>; className?: string }) => (
  <Badge variant="secondary" className={className}>
    {tag.name}
  </Badge>
)

const FLAG_LABEL: Record<string, string> = {
  MISSING_EMAIL: 'Missing email',
  MISSING_PHONE: 'Missing phone',
  INVALID_PHONE: 'Invalid phone number',
  BOUNCED_EMAIL: 'Email bounced',
  DUPLICATE_SUSPECTED: 'Possible duplicate',
  DNC_LISTED: 'On the do-not-call list',
}
/** A contact problem in words. */
export const flagLabel = (type: string) => FLAG_LABEL[type] ?? humanize(type)
