import {
  RBAC_SCOPES,
  RBAC_SCOPE_DESCRIPTION,
  RBAC_SCOPE_LABEL,
  type RbacScope,
} from '@/mocks/platform-control/rbac-matrix'
import { cn } from '@/lib/utils'

/** The colour of each scope. The letter is always shown too, so a scope is never told apart by colour alone. */
const SCOPE_STYLE: Record<RbacScope, string> = {
  A: 'border-primary bg-primary text-primary-foreground',
  T: 'border-primary/40 bg-primary/25 text-foreground',
  B: 'border-primary/30 bg-primary/10 text-foreground',
  O: 'border-secondary bg-secondary text-secondary-foreground',
  L: 'border-accent bg-accent text-accent-foreground',
  S: 'border-border bg-muted text-foreground',
}

const NO_ACCESS_STYLE = 'border-dashed border-border text-muted-foreground'

/** The letter of a scope in a small square, or a dot when there is no access. */
export function ScopeChip({ scope, className }: { scope: RbacScope | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-7 place-items-center rounded-md border text-xs font-medium',
        scope ? SCOPE_STYLE[scope] : NO_ACCESS_STYLE,
        className,
      )}
    >
      {scope ?? '·'}
    </span>
  )
}

/** What each scope letter means. */
export function ScopeLegend({ className }: { className?: string }) {
  return (
    <ul
      className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs', className)}
      aria-label="Scope legend"
    >
      {RBAC_SCOPES.map((scope) => (
        <li key={scope} className="flex items-center gap-1.5" title={RBAC_SCOPE_DESCRIPTION[scope]}>
          <ScopeChip scope={scope} className="size-6" />
          <span className="text-muted-foreground">{RBAC_SCOPE_LABEL[scope]}</span>
        </li>
      ))}
    </ul>
  )
}
