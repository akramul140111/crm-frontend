import Image from 'next/image'
import logo from '@/assets/logo.png'
import { cn } from '@/lib/utils'

/** Rendered height in pixels. The logo keeps its own proportions. */
const HEIGHTS = { sm: 20, md: 36, lg: 56 } as const
const LOGO_ASPECT = 120 / 85

/**
 * The product logo (src/assets/logo.png) on a light tile. The logo has dark parts, so the tile keeps it
 * readable on the dark sidebar and in dark mode; on a light page the tile simply blends in.
 */
export function BrandMark({ size = 'md', className }: { size?: keyof typeof HEIGHTS; className?: string }) {
  const height = HEIGHTS[size]
  return (
    <span
      className={cn(
        'bg-logo-surface inline-flex w-fit shrink-0 items-center justify-center rounded-lg p-1',
        className,
      )}
    >
      <Image
        src={logo}
        alt="CLIQ CRM"
        width={Math.round(height * LOGO_ASPECT)}
        height={height}
        // A small file, so skip the image optimizer.
        unoptimized
      />
    </span>
  )
}
