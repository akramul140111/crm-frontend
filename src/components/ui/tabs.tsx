'use client'

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs'
import { cn } from 'cn'

function Tabs({ className, orientation = 'horizontal', ...props }: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn('group/tabs flex gap-2 data-horizontal:flex-col', className)}
      {...props}
    />
  )
}

/**
 * The tab bar. Tabs are chevrons (arrow-shaped, each point fitting the notch of the next), the active one filled with
 * the primary colour. The chevron shape comes from `src/styles/utilities.css`; the thin lines between tabs are the
 * bar's own background showing through. A bar with more tabs than fit scrolls sideways.
 */
function TabsList({ className, ...props }: TabsPrimitive.List.Props) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'bg-border group/tabs-list inline-flex h-10 w-fit max-w-full items-stretch overflow-x-auto overflow-y-hidden rounded-md',
        className,
      )}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        'bg-muted text-muted-foreground relative inline-flex min-w-24 flex-none items-center justify-center gap-1.5 px-6 text-sm font-medium whitespace-nowrap transition-colors outline-none',
        'hover:bg-accent hover:text-accent-foreground',
        'data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary data-active:hover:text-primary-foreground',
        // The shape is clipped, so a focus ring outside it would be cut off: draw it inside.
        'focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-inset',
        'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn('flex-1 text-sm outline-none', className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
