import { humanize } from '@/lib/format';
import { Badge, type Tone } from '@/components/atoms';

const TONE_BY_VALUE: Record<string, Tone> = {
  // leads
  NEW: 'brand',
  CONTACTED: 'warning',
  QUALIFIED: 'success',
  UNQUALIFIED: 'neutral',
  CONVERTED: 'success',
  LOST: 'danger',
  // tasks
  OPEN: 'brand',
  DONE: 'success',
  CANCELLED: 'neutral',
  // users / invitations
  ACTIVE: 'success',
  DISABLED: 'danger',
  PENDING: 'warning',
  ACCEPTED: 'success',
  REVOKED: 'neutral',
  // tenants / domains
  TRIAL: 'warning',
  SUSPENDED: 'danger',
  FAILED: 'danger',
  // audit
  success: 'success',
  failure: 'danger',
  denied: 'warning',
};

export function StatusBadge({ value }: { value: string }) {
  return <Badge tone={TONE_BY_VALUE[value] ?? 'neutral'}>{humanize(value)}</Badge>;
}
