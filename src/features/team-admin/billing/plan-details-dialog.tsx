'use client'

import { CheckIcon, XIcon } from 'lucide-react'
import Link from 'next/link'
import { DetailsDialog } from '@/components/admin/details-dialog'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { moduleHref } from '@/features/team-admin/billing/billing-hrefs'
import { CREDIT_LABEL, annualSaving, creditAmount, money } from '@/features/team-admin/billing/billing-model'
import { planName } from '@/features/team-admin/billing/use-change-requests'
import type { TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'
import { FieldGrid } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import type { SubscriptionPlan } from '@/mocks/modules/tenant-management'

const KIND_LABEL: Record<string, string> = { CORE: 'Core', ADD_ON: 'Add-on', OPTIONAL: 'Optional' }
const CRM_LABEL: Record<string, string> = { MORTGAGE: 'Mortgage CRM', REALTOR: 'Realtor CRM' }

/**
 * Everything about one plan, so a Team Admin can read it before asking for it: the price, the seats and the user limit,
 * the credit every period, the limits, every module it includes (each links to the module's own page), and whether it fits
 * this organization. The request itself is made from here, so a plan is never asked for unseen.
 */
export function PlanDetailsDialog({
  plan,
  billing,
  blockers,
  current,
  requested,
  canRequest,
  onClose,
  onRequest,
  onWithdraw,
}: {
  plan: SubscriptionPlan | null
  billing: TenantBilling
  blockers: string[]
  current: boolean
  requested: boolean
  canRequest: boolean
  onClose: () => void
  onRequest: (plan: SubscriptionPlan) => void
  onWithdraw: (plan: SubscriptionPlan) => void
}) {
  if (!plan) return null
  const { people, moduleRows } = billing
  const included = plan.includedModuleIds.map((id) => ({
    id,
    row: moduleRows.find((m) => m.id === id) ?? null,
  }))
  const tier = plan.tier.toLowerCase().replace(/^./, (c) => c.toUpperCase())
  return (
    <DetailsDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={
        <>
          {planName(plan)}
          <Badge variant="secondary">{tier}</Badge>
          {plan.isCustomPackage && <Badge variant="outline">Partner package</Badge>}
          {current && <StatusBadge tone="success">Current plan</StatusBadge>}
          {requested && <StatusBadge tone="warning">Requested</StatusBadge>}
        </>
      }
      description={`${money(plan.priceMonthly)} a month, or ${money(plan.priceAnnual)} a year. A change is confirmed by the platform${billing.resellerName ? ` or ${billing.resellerName}` : ''}; until then the current plan stays.`}
      footer={
        canRequest && !current ? (
          requested ? (
            <Button variant="outline" onClick={() => onWithdraw(plan)}>
              Withdraw request
            </Button>
          ) : (
            <Button onClick={() => onRequest(plan)}>Request this plan</Button>
          )
        ) : undefined
      }
    >
      <DetailsSection title="Price">
        <FieldGrid
          className="lg:grid-cols-3 xl:grid-cols-3"
          items={[
            { label: 'Monthly', value: money(plan.priceMonthly) },
            { label: 'Yearly', value: `${money(plan.priceAnnual)} (saves ${annualSaving(plan)}%)` },
            { label: 'Each extra seat', value: `${money(plan.pricePerExtraSeatMonthly)} a month` },
          ]}
        />
      </DetailsSection>

      <DetailsSection title="Seats and limits">
        <FieldGrid
          className="lg:grid-cols-3 xl:grid-cols-3"
          items={[
            { label: 'Seats included', value: plan.includedSeats },
            { label: 'Users allowed', value: `Up to ${plan.maxUsers}` },
            { label: 'API calls', value: `${plan.apiRateLimitPerMinute} a minute` },
            {
              label: 'CRMs covered',
              value: plan.verticalsAllowed.map((v) => CRM_LABEL[v] ?? v).join(', '),
            },
            {
              label: 'Your seats now',
              value:
                billing.seats.map((s) => `${CRM_LABEL[s.licenseType]}: ${s.purchased}`).join(', ') || 'None',
            },
            { label: 'Modules included', value: plan.includedModuleIds.length },
          ]}
        />
      </DetailsSection>

      <DetailsSection title="Credit every period">
        <FieldGrid
          className="lg:grid-cols-3 xl:grid-cols-3"
          items={Object.entries(plan.includedAllocations).map(([type, n]) => ({
            label: CREDIT_LABEL[type] ?? type,
            value: creditAmount(type, n as number),
          }))}
        />
      </DetailsSection>

      <DetailsSection title={`Modules included (${included.length})`}>
        <ul aria-label="Modules this plan includes" className="grid gap-2 sm:grid-cols-2">
          {included.map(({ id, row }) => (
            <li
              key={id}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{row?.name ?? id}</span>
                {row && (
                  <span className="text-muted-foreground text-xs">
                    {KIND_LABEL[row.category] ?? row.category}
                  </span>
                )}
              </span>
              {row && (
                <Link
                  href={moduleHref(people.crm, id)}
                  aria-label={`See details of ${row.name}`}
                  className="text-primary shrink-0 text-xs font-medium underline-offset-4 hover:underline"
                >
                  See details
                </Link>
              )}
            </li>
          ))}
        </ul>
      </DetailsSection>

      <DetailsSection title="Does it fit this organization?">
        {blockers.length === 0 ? (
          <p className="flex items-center gap-2 text-sm">
            <CheckIcon aria-hidden className="text-success size-4" />
            {current
              ? 'This is the plan in force.'
              : 'It is offered, covers every CRM the organization has, and allows the seats it holds.'}
          </p>
        ) : (
          <ul className="text-destructive flex flex-col gap-1 text-sm">
            {blockers.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <XIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                {b}
              </li>
            ))}
          </ul>
        )}
      </DetailsSection>
    </DetailsDialog>
  )
}
