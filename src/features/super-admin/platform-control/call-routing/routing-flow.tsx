import {
  ArrowUpRightIcon,
  ClockIcon,
  PhoneIncomingIcon,
  ShuffleIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'
import type { FlowStep } from '@/features/super-admin/platform-control/call-routing/routing'

/** Each step of the flow has its own icon and tone, from the theme colours. */
const STEP_STYLE: Record<string, { icon: LucideIcon; tone: string }> = {
  call: { icon: PhoneIncomingIcon, tone: 'bg-chart-3/15 text-chart-3' },
  hours: { icon: ClockIcon, tone: 'bg-chart-2/20 text-chart-2' },
  strategy: { icon: ShuffleIcon, tone: 'bg-chart-4/15 text-chart-4' },
  destination: { icon: UsersIcon, tone: 'bg-chart-5/20 text-chart-5' },
  escalate: { icon: ArrowUpRightIcon, tone: 'bg-sidebar-primary/20 text-sidebar-primary' },
}

/** The path of a call through a rule, one step after another, joined by a line. */
export function RoutingFlow({ steps }: { steps: readonly FlowStep[] }) {
  return (
    <ol className="flex flex-col" aria-label="Routing flow" data-slot="routing-flow">
      {steps.map((step, index) => {
        const { icon: Icon, tone } = STEP_STYLE[step.id] ?? STEP_STYLE.strategy
        const last = index === steps.length - 1
        return (
          <li key={step.id} className="relative flex gap-4 pb-5 last:pb-0">
            {!last && (
              <span aria-hidden className="bg-border absolute top-11 bottom-0 left-5 w-0.5 rounded-full" />
            )}
            <span
              aria-hidden
              className={`relative grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}
            >
              <Icon className="size-5" />
            </span>
            <div className="bg-card flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl border px-4 py-3 shadow-xs">
              <p className="text-muted-foreground text-xs">Step {index + 1}</p>
              <p className="text-sm font-medium">{step.title}</p>
              <p className="text-muted-foreground text-sm">{step.detail}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
