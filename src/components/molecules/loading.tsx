import { Spinner } from '@/components/atoms'

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="text-muted-foreground flex items-center justify-center gap-2 py-8">
      <Spinner /> {label}
    </div>
  )
}
