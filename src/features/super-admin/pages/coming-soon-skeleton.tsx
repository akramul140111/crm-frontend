import { Skeleton } from '@/components/ui/skeleton'

/** Shown while a Super Admin page's URL (which CRM, which page) is being read. Same shape as `ComingSoon`. */
export function ComingSoonSkeleton() {
  return (
    <div role="status" aria-label="Loading page" className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  )
}
