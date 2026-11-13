'use client'

import { MinusIcon, PlusIcon, XIcon } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { buttonVariants, Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { moduleHref } from '@/features/team-admin/billing/billing-hrefs'
import {
  MODULE_GROUP_LABEL,
  MODULE_GROUP_ORDER,
  MODULE_STATUS_LABEL,
  MODULE_STATUS_TONE,
  groupModules,
  money,
  type ModuleGroup,
} from '@/features/team-admin/billing/billing-model'
import type { Ask } from '@/features/team-admin/billing/use-change-requests'
import type { ModuleRow, TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'
import type { ChangeRequest } from '@/redux/team-admin/billing-slice'

export const KIND_LABEL: Record<string, string> = { CORE: 'Core', ADD_ON: 'Add-on', OPTIONAL: 'Optional' }

const GROUP_HELP: Record<ModuleGroup, string> = {
  PLAN: 'The modules this organization has: the ones the plan includes and the add-ons bought. Ask to remove an add-on you no longer use.',
  REQUESTED:
    'The modules you asked for, and the removals you asked for, that the platform has not confirmed yet. Withdraw one while it waits.',
  REQUEST:
    'The modules this organization does not have. Read what a module does with See details, then ask for it.',
}

const capText = (cap: { unit: string; value: number } | null) =>
  cap ? `${cap.value.toLocaleString('en-US')} ${cap.unit.replace(/_/g, ' ').toLowerCase()}` : '-'

/** The module's own page link, named for the module so a screen reader can tell the rows apart. */
export function SeeDetailsLink({ crm, module }: { crm: CrmModule; module: Pick<ModuleRow, 'id' | 'name'> }) {
  return (
    <Link
      href={moduleHref(crm, module.id)}
      aria-label={`See details of ${module.name}`}
      className={buttonVariants({ variant: 'ghost', size: 'sm' })}
    >
      See details
    </Link>
  )
}

/**
 * The modules of the organization in three lists: **In the plan**, **Requested** and **Request**. Every row has See details,
 * which opens the module's own page with all it does; the rows that can be asked for or removed have their button here too.
 */
export function ModulesTab({
  billing,
  canEdit,
  initialGroup,
  pendingFor,
  pending,
  onAsk,
  onWithdraw,
}: {
  billing: TenantBilling
  canEdit: boolean
  initialGroup: ModuleGroup
  pendingFor: (kind: 'ADDON_ADD' | 'ADDON_REMOVE', id: string) => boolean
  pending: ChangeRequest[]
  onAsk: (ask: Ask) => void
  onWithdraw: (id: string, text: string) => void
}) {
  const crm = billing.people.crm
  const [group, setGroup] = useState<ModuleGroup>(initialGroup)
  const [category, setCategory] = useState(ALL)
  const [status, setStatus] = useState(ALL)
  const groups = groupModules(billing.moduleRows, billing.changes)
  const shown = (g: ModuleGroup) =>
    groups[g].filter(
      (m) =>
        (category === ALL || m.category === category) &&
        (g !== 'PLAN' || status === ALL || m.status === status),
    )
  const requestOf = (m: ModuleRow) =>
    pending.find((c) => (c.kind === 'ADDON_ADD' || c.kind === 'ADDON_REMOVE') && c.targetId === m.id) ?? null

  const name = (m: ModuleRow) => (
    <span className="flex min-w-0 flex-col">
      <span className="font-medium">{m.name}</span>
      <span className="text-muted-foreground line-clamp-1 text-xs">{m.description}</span>
    </span>
  )
  const kind = { header: 'Kind', cell: (m: ModuleRow) => KIND_LABEL[m.category] ?? m.category }
  const details = {
    header: 'See details',
    cell: (m: ModuleRow) => <SeeDetailsLink crm={crm} module={m} />,
  }
  const statusCol = {
    header: 'Status',
    cell: (m: ModuleRow) => (
      <StatusBadge tone={MODULE_STATUS_TONE[m.status] ?? 'neutral'}>
        {MODULE_STATUS_LABEL[m.status] ?? m.status}
      </StatusBadge>
    ),
  }

  const planAction = (m: ModuleRow) => {
    const on = m.status === 'ACTIVE' || m.status === 'TRIAL'
    const optional = m.category === 'ADD_ON' || m.category === 'OPTIONAL'
    if (!canEdit || !optional) return '-'
    if (m.source !== 'ADD_ON' || !on) return <span className="text-muted-foreground">In the plan</span>
    if (pendingFor('ADDON_REMOVE', m.id)) return <StatusBadge tone="warning">Removal requested</StatusBadge>
    return (
      <Button
        size="sm"
        variant="outline"
        aria-label={`Request removal of ${m.name}`}
        onClick={() => onAsk({ kind: 'ADDON_REMOVE', module: m })}
      >
        <MinusIcon data-icon="inline-start" aria-hidden />
        Remove
      </Button>
    )
  }
  const requestAction = (m: ModuleRow) => {
    if (pendingFor('ADDON_ADD', m.id)) return <StatusBadge tone="warning">Requested</StatusBadge>
    const optional = m.category === 'ADD_ON' || m.category === 'OPTIONAL'
    if (!optional) return <span className="text-muted-foreground">Comes with a plan</span>
    if (!canEdit) return '-'
    return (
      <Button
        size="sm"
        variant="outline"
        aria-label={`Request ${m.name}`}
        onClick={() => onAsk({ kind: 'ADDON_ADD', module: m })}
      >
        <PlusIcon data-icon="inline-start" aria-hidden />
        Request
      </Button>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Modules and add-ons</CardTitle>
        <CardDescription>
          Core modules come with the plan. Add-ons and optional modules are switched on by the platform; read
          what a module does, then ask for it, or ask to remove one you no longer use.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={group} onValueChange={(v) => setGroup(v as ModuleGroup)} className="gap-4">
          <TabsList aria-label="Module lists" className="max-w-full">
            {MODULE_GROUP_ORDER.map((g) => (
              <TabsTrigger key={g} value={g}>
                {MODULE_GROUP_LABEL[g]}
                <span className="text-muted-foreground ml-1.5 text-xs tabular-nums">{groups[g].length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex flex-wrap items-end gap-3">
            <FilterSelect
              label="Kind"
              value={category}
              onValueChange={setCategory}
              allLabel="All kinds"
              options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))}
            />
            {group === 'PLAN' && (
              <FilterSelect
                label="Status"
                value={status}
                onValueChange={setStatus}
                allLabel="Any status"
                options={Object.entries(MODULE_STATUS_LABEL)
                  .filter(([value]) => value !== 'OFF')
                  .map(([value, label]) => ({ value, label }))}
              />
            )}
            <p className={cn('text-muted-foreground max-w-prose text-sm')}>{GROUP_HELP[group]}</p>
          </div>

          <TabsContent value="PLAN">
            <MiniTable<ModuleRow>
              caption="Modules in the plan"
              rows={shown('PLAN')}
              getKey={(m) => m.id}
              empty="No module in the plan matches."
              columns={[
                { header: 'Module', cell: name },
                kind,
                statusCol,
                {
                  header: 'From',
                  cell: (m) => (m.source === 'ADD_ON' ? 'Add-on' : 'The plan'),
                },
                {
                  header: 'Price',
                  cell: (m) => (m.priceMonthly > 0 ? `${money(m.priceMonthly)} a month` : 'Included'),
                  className: 'tabular-nums whitespace-nowrap',
                },
                { header: 'Monthly cap', cell: (m) => capText(m.usageCap ?? m.defaultCap) },
                details,
                { header: 'Action', cell: planAction },
              ]}
            />
          </TabsContent>

          <TabsContent value="REQUESTED">
            <MiniTable<ModuleRow>
              caption="Requested modules"
              rows={shown('REQUESTED')}
              getKey={(m) => m.id}
              empty="No module is waiting for the platform."
              columns={[
                { header: 'Module', cell: name },
                kind,
                {
                  header: 'Request',
                  cell: (m) => (
                    <StatusBadge tone="warning">
                      {pendingFor('ADDON_REMOVE', m.id) ? 'Removal requested' : 'Requested'}
                    </StatusBadge>
                  ),
                },
                {
                  header: 'Asked',
                  cell: (m) => {
                    const r = requestOf(m)
                    return r
                      ? `${formatDateTime(r.requestedAt)} by ${billing.nameOf(r.requestedByUserId)}`
                      : '-'
                  },
                  className: 'whitespace-nowrap',
                },
                {
                  header: 'Note',
                  cell: (m) => requestOf(m)?.note ?? '-',
                  className: 'text-muted-foreground',
                },
                details,
                {
                  header: 'Action',
                  cell: (m) => {
                    const r = requestOf(m)
                    if (!r || !canEdit) return '-'
                    return (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Withdraw request for ${m.name}`}
                        onClick={() => onWithdraw(r.id, `The request for ${m.name} was withdrawn.`)}
                      >
                        <XIcon data-icon="inline-start" aria-hidden />
                        Withdraw
                      </Button>
                    )
                  },
                },
              ]}
            />
          </TabsContent>

          <TabsContent value="REQUEST">
            <MiniTable<ModuleRow>
              caption="Modules to request"
              rows={shown('REQUEST')}
              getKey={(m) => m.id}
              empty="Every module is already in the plan."
              columns={[
                { header: 'Module', cell: name },
                kind,
                {
                  header: 'Platform status',
                  cell: (m) => (
                    <StatusBadge tone={MODULE_STATUS_TONE[m.platformStatus] ?? 'neutral'}>
                      {MODULE_STATUS_LABEL[m.platformStatus] ?? m.platformStatus}
                    </StatusBadge>
                  ),
                },
                { header: 'Monthly cap', cell: (m) => capText(m.defaultCap) },
                details,
                { header: 'Action', cell: requestAction },
              ]}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
