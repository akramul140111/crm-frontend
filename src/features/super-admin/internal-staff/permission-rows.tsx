'use client'

import { ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import {
  CAPABILITIES,
  CAPABILITY_HELP,
  CAPABILITY_LABEL,
  capabilitiesOf,
  permissionSections,
  withCapability,
  withSectionAccess,
  withSectionCapability,
  type AccessMap,
  type Capability,
  type PermissionFeature,
  type PermissionSection,
} from '@/features/super-admin/internal-staff/permission-model'
import { cn } from '@/lib/utils'

/** Each switch has its own colour when it is on: Read green, Write amber, Edit blue. Off is gray. */
const SWITCH_COLOR: Record<Capability, string> = {
  READ: 'data-checked:bg-chart-5',
  WRITE: 'data-checked:bg-sidebar-primary',
  EDIT: 'data-checked:bg-primary',
}

/** The width of a switch column, so the section row and its pages line up. */
const COLUMN = 'w-16'

export interface PermissionRowsProps {
  access: AccessMap
  /** Called with the new access and a sentence for what changed. */
  onChange: (next: AccessMap, message: string) => void
  /** Sections to list, with only the pages to show. Leave out to list every section and page. */
  sections?: ReadonlyArray<{ section: PermissionSection; features: readonly PermissionFeature[] }>
  /** Opens every section, for example while a search is on. */
  expandAll?: boolean
  readOnly?: boolean
}

const allOf = (section: PermissionSection, access: AccessMap, cap: Capability) =>
  section.features.filter((f) => capabilitiesOf(access, f.id).includes(cap)).length

/**
 * The permissions of one job role as a list of sections. Each section is a row with a checkbox (the section is on
 * when its pages can be read), its name, a link that shows its pages ("sub-categories"), and a Read, a Write and an
 * Edit switch for the whole section. Opening it lists each page with its own three switches. Write and Edit need
 * Read: turning either on turns Read on, and turning Read off turns both off.
 */
export function PermissionRows({
  access,
  onChange,
  sections = permissionSections.map((section) => ({ section, features: section.features })),
  expandAll = false,
  readOnly = false,
}: PermissionRowsProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const toggleOpen = (id: string) =>
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <ul
      className="bg-muted/40 flex flex-col overflow-hidden rounded-xl border"
      aria-label="Permissions by section"
    >
      {sections.map(({ section, features }) => {
        const total = section.features.length
        const readable = allOf(section, access, 'READ')
        const expanded = expandAll || open.has(section.id)
        return (
          <li key={section.id} className="border-border border-b last:border-b-0" data-section={section.id}>
            <div className="bg-card flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
              <Checkbox
                aria-label={`Allow ${section.label}`}
                checked={readable === total && total > 0}
                indeterminate={readable > 0 && readable < total}
                disabled={readOnly}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? withSectionCapability(access, section.id, 'READ', true)
                      : withSectionAccess(access, section.id, 'NONE'),
                    checked ? `${section.label} can be opened.` : `${section.label} is switched off.`,
                  )
                }
              />
              <div className="flex min-w-40 flex-1 flex-col items-start gap-0.5">
                <span className="text-sm font-semibold tracking-wide uppercase">{section.label}</span>
                <button
                  type="button"
                  aria-expanded={expanded}
                  disabled={expandAll}
                  onClick={() => toggleOpen(section.id)}
                  className="text-primary focus-visible:ring-ring/50 flex items-center gap-1 rounded text-xs outline-none hover:underline focus-visible:ring-2 disabled:no-underline"
                >
                  {expanded ? 'Hide' : 'Show'} {total} sub-{total === 1 ? 'category' : 'categories'}
                  <ChevronDownIcon
                    aria-hidden
                    className={cn('size-3 transition-transform', expanded && 'rotate-180')}
                  />
                </button>
              </div>
              <div className="flex items-start gap-2">
                {CAPABILITIES.map((cap) => {
                  const count = allOf(section, access, cap)
                  return (
                    <div
                      key={cap}
                      className={cn(COLUMN, 'flex flex-col items-center gap-1.5')}
                      title={CAPABILITY_HELP[cap]}
                    >
                      <span className="text-muted-foreground text-xs font-medium">
                        {CAPABILITY_LABEL[cap]}
                      </span>
                      <Switch
                        aria-label={`${CAPABILITY_LABEL[cap]} all of ${section.label}`}
                        className={SWITCH_COLOR[cap]}
                        checked={count === total && total > 0}
                        disabled={readOnly}
                        onCheckedChange={(on) =>
                          onChange(
                            withSectionCapability(access, section.id, cap, on),
                            `${section.label}: ${CAPABILITY_LABEL[cap].toLowerCase()} is ${on ? 'on' : 'off'} for every page.`,
                          )
                        }
                      />
                      <span className="text-muted-foreground h-3 text-xs leading-none tabular-nums">
                        {count > 0 && count < total ? `${count} of ${total}` : ''}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
            {expanded && (
              <ul className="bg-background divide-y border-t" aria-label={`Pages of ${section.label}`}>
                {features.map((feature) => {
                  const caps = capabilitiesOf(access, feature.id)
                  return (
                    <li
                      key={feature.id}
                      className="flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5 pr-4 pl-14"
                    >
                      <span className="min-w-40 flex-1 text-sm">{feature.label}</span>
                      <div className="flex items-center gap-2">
                        {CAPABILITIES.map((cap) => (
                          <div key={cap} className={cn(COLUMN, 'flex justify-center')}>
                            <Switch
                              size="sm"
                              aria-label={`${CAPABILITY_LABEL[cap]} ${feature.label}`}
                              className={SWITCH_COLOR[cap]}
                              checked={caps.includes(cap)}
                              disabled={readOnly}
                              onCheckedChange={(on) =>
                                onChange(
                                  withCapability(access, feature.id, cap, on),
                                  `${feature.label}: ${CAPABILITY_LABEL[cap].toLowerCase()} is ${on ? 'on' : 'off'}.`,
                                )
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}
