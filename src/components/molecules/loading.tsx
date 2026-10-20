import { Spinner } from '@/components/atoms';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-8 text-muted-foreground justify-center">
      <Spinner /> {label}
    </div>
  );
}
