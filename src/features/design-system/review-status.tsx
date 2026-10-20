import { Badge, type Tone } from '@/components/atoms';

export type ReviewState = 'approved' | 'reviewing' | 'blocked';

const stateTone: Record<ReviewState, Tone> = {
  approved: 'success',
  reviewing: 'warning',
  blocked: 'danger',
};

export function ReviewStatus({ state }: { state: ReviewState }) {
  return (
    <Badge tone={stateTone[state]}>
      {state === 'approved' ? 'Approved' : state === 'reviewing' ? 'In review' : 'Blocked'}
    </Badge>
  );
}
