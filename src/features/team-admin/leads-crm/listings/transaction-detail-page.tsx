'use client'

import {
  BadgeDollarSignIcon,
  CalendarCheckIcon,
  FileSignatureIcon,
  FlagIcon,
  HandCoinsIcon,
  HouseIcon,
  KeyRoundIcon,
  PercentIcon,
  UserRoundIcon,
  WalletIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  MOCK_NOW,
  formatDate,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { phaseLabel } from '@/features/team-admin/leads-crm/listings/listings-data'
import {
  daysBetween,
  propertyLine,
  type TransactionDetail,
} from '@/features/team-admin/leads-crm/listings/record-detail-data'
import {
  BackButton,
  DEAL_TONE,
  DealPhase,
  MILESTONE_TONE,
  RecordCrumbs,
  RecordHero,
  ShareBar,
  recordHref,
  useTabParam,
} from '@/features/team-admin/leads-crm/listings/record-ui'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'

const TABS = ['overview', 'milestones', 'commission'] as const
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  overview: 'Overview',
  milestones: 'Milestones',
  commission: 'Commission',
}

const money = (n: number | null) => (n == null ? 'Not set' : usd(Math.round(n * 100) / 100))

const when = (iso: string | null) => {
  const d = daysBetween(iso, MOCK_NOW)
  if (d === null) return null
  if (d === 0) return 'today'
  const n = Math.abs(d)
  return `${d > 0 ? 'in ' : ''}${n} ${n === 1 ? 'day' : 'days'}${d < 0 ? ' ago' : ''}`
}

/**
 * One deal's own page: the sale price and the commission at the top with the milestones done, then tabs for the terms,
 * the people and the workflow phase, the milestones to closing, and how the commission splits. Read only: the agent works
 * the deal and a Team Admin follows it.
 */
export function TransactionDetailView({ scope, detail }: { scope: TenantLeads; detail: TransactionDetail }) {
  const { people } = scope
  const { tx, client, listing, offer } = detail
  const initial = useTabParam(TABS)
  const [tab, setTab] = useState<string>(initial)
  const agent = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Not assigned'
  }
  const address = detail.property
    ? `${detail.property.address.street}, ${detail.property.address.city}`
    : propertyLine(tx.propertyId)
  const closeIn = tx.status === 'CLOSED' ? null : when(detail.closing)
  const total = detail.milestones.length
  const percentDone = total === 0 ? 0 : Math.round((detail.done / total) * 100)
  const sideLabel = tx.side === 'SELLER' ? 'Seller side' : 'Buyer side'

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <RecordCrumbs crm={people.crm} current={address} />

      <RecordHero
        icon={KeyRoundIcon}
        title={address}
        label="About the deal"
        subtitle={
          <>
            {sideLabel} · {client?.name ?? 'Client'} · Contract {formatDate(tx.contractDate)}
          </>
        }
        badges={
          <>
            <StatusBadge tone={DEAL_TONE[tx.status] ?? 'neutral'}>{humanize(tx.status)}</StatusBadge>
            <Badge variant="outline">{sideLabel}</Badge>
            <Badge variant="outline">{humanize(tx.financingType)}</Badge>
            <Badge variant="secondary">{phaseLabel(detail.phaseId) ?? 'Out of the line'}</Badge>
          </>
        }
        actions={
          <>
            <BackButton crm={people.crm} tab="transactions">
              Back to transactions
            </BackButton>
            {listing && (
              <Link
                href={recordHref(people.crm, 'listings', listing.id)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <HouseIcon data-icon="inline-start" aria-hidden />
                Open the listing
              </Link>
            )}
            {offer && (
              <Link
                href={recordHref(people.crm, 'offers', offer.id)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <FileSignatureIcon data-icon="inline-start" aria-hidden />
                Open the offer
              </Link>
            )}
            {tx.leadId && (
              <Link href={leadHref(people.crm, tx.leadId)} className={buttonVariants({ size: 'sm' })}>
                <UserRoundIcon data-icon="inline-start" aria-hidden />
                Open the lead
              </Link>
            )}
          </>
        }
        figures={[
          { icon: BadgeDollarSignIcon, label: 'Sale price', value: usd(tx.salePrice) },
          {
            icon: WalletIcon,
            label: 'Gross commission',
            value: money(tx.grossCommission),
            note:
              tx.commissionRatePercent == null ? 'No rate set' : `${tx.commissionRatePercent}% of the price`,
          },
          {
            icon: PercentIcon,
            label: 'Agent commission',
            value: money(tx.agentCommission),
            note: tx.agentSplitPercent == null ? 'No split set' : `${tx.agentSplitPercent}% split`,
          },
          {
            icon: HandCoinsIcon,
            label: 'Earnest money',
            value: tx.earnestMoney == null ? 'Not set' : usd(tx.earnestMoney),
          },
          {
            icon: CalendarCheckIcon,
            label: tx.actualClosingDate ? 'Closed' : 'Closing',
            value: detail.closing ? formatDate(detail.closing) : '—',
            note: closeIn,
          },
          {
            icon: FlagIcon,
            label: 'Milestones',
            value: total === 0 ? 'None' : `${detail.done} of ${total}`,
            note: detail.overdue > 0 ? `${detail.overdue} overdue` : undefined,
          },
        ]}
      />

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Deal sections" className="max-w-full">
          {TABS.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABEL[t]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col gap-6">
              <SectionCard
                id="deal-terms"
                title="Deal terms"
                description="The price, the dates and how it is financed."
              >
                <FieldGrid
                  items={[
                    { label: 'Status', value: humanize(tx.status) },
                    { label: 'Side', value: sideLabel },
                    { label: 'Sale price', value: usd(tx.salePrice) },
                    { label: 'Financing', value: humanize(tx.financingType) },
                    { label: 'Earnest money', value: tx.earnestMoney == null ? null : usd(tx.earnestMoney) },
                    { label: 'Contract date', value: formatDate(tx.contractDate) },
                    { label: 'Scheduled closing', value: formatDate(tx.scheduledClosingDate) },
                    {
                      label: 'Closed on',
                      value: tx.actualClosingDate ? formatDate(tx.actualClosingDate) : 'Not closed',
                    },
                    { label: 'Linked loan', value: tx.mortgageLoanId },
                    {
                      label: 'Deal room',
                      value: <span className="font-mono text-xs">{tx.dealRoomUrl}</span>,
                    },
                    { label: 'Cancelled', value: tx.cancelledAt ? formatDate(tx.cancelledAt) : null },
                    {
                      label: 'Why it was cancelled',
                      value: tx.cancellationReason ? humanize(tx.cancellationReason) : null,
                    },
                    { label: 'Created', value: formatDateTime(tx.createdAt) },
                  ].filter(
                    (i) =>
                      (i.label !== 'Cancelled' && i.label !== 'Why it was cancelled') ||
                      tx.status === 'CANCELLED',
                  )}
                />
              </SectionCard>
              <SectionCard
                id="deal-phase"
                title="Workflow phase"
                description="Where the deal is in the Realtor workflow and what is left to finish the phase."
              >
                <DealPhase side={tx.side} phaseId={detail.phaseId} leadId={tx.leadId ?? null} scope={scope} />
              </SectionCard>
            </div>
            <div className="flex min-w-0 flex-col gap-6">
              <SectionCard id="deal-people" title="People on the deal">
                <FieldGrid
                  className="sm:grid-cols-1 lg:grid-cols-1 xl:grid-cols-1"
                  items={[
                    { label: tx.side === 'SELLER' ? 'Seller' : 'Buyer', value: client?.name ?? 'Client' },
                    { label: 'Agent', value: agent(tx.agentUserId) },
                    { label: 'Coordinator', value: agent(tx.coordinatorUserId) },
                    { label: 'Referral partner', value: detail.partnerName ?? 'None' },
                  ]}
                />
              </SectionCard>
              <SectionCard id="deal-property" title="Property">
                <FieldGrid
                  className="sm:grid-cols-1 lg:grid-cols-1 xl:grid-cols-1"
                  items={[
                    { label: 'Address', value: address },
                    {
                      label: 'Listing',
                      value: listing ? `${humanize(listing.status)}, ${usd(listing.listPrice)}` : null,
                    },
                    {
                      label: 'Offer',
                      value: offer ? `${usd(offer.currentAmount)}, ${humanize(offer.status)}` : null,
                    },
                  ]}
                />
              </SectionCard>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="milestones" className="flex flex-col gap-6">
          <SectionCard
            id="deal-milestones"
            title="Milestones to closing"
            description="In the order they fall due."
          >
            <div className="flex flex-col gap-2">
              <Progress value={percentDone} aria-label="Milestones done" />
              <p className="text-muted-foreground text-sm tabular-nums">
                {total === 0
                  ? 'No milestones on this deal.'
                  : `${detail.done} of ${total} done (${percentDone}%)`}
                {detail.overdue > 0 ? ` · ${detail.overdue} overdue` : ''}
              </p>
            </div>
            <MiniTable
              caption="Milestones"
              rows={detail.milestones}
              getKey={(m) => m.id}
              empty="No milestones are set for this deal."
              columns={[
                { header: 'Milestone', cell: (m) => <span className="font-medium">{m.label}</span> },
                {
                  header: 'Status',
                  cell: (m) => (
                    <StatusBadge
                      tone={
                        MILESTONE_TONE[m.overdue && m.status === 'PENDING' ? 'OVERDUE' : m.status] ??
                        'neutral'
                      }
                    >
                      {m.overdue && m.status === 'PENDING' ? 'Overdue' : humanize(m.status)}
                    </StatusBadge>
                  ),
                },
                {
                  header: 'Due',
                  cell: (m) => (
                    <span className="flex flex-col">
                      {formatDate(m.dueDate)}
                      {m.status !== 'COMPLETED' && (
                        <span className="text-muted-foreground text-xs">{when(m.dueDate)}</span>
                      )}
                    </span>
                  ),
                },
                { header: 'Done', cell: (m) => (m.completedAt ? formatDateTime(m.completedAt) : '—') },
                { header: 'Owner', cell: (m) => agent(m.ownerUserId) },
                { header: 'Client sees it', cell: (m) => (m.visibleToClient ? 'Yes' : 'No') },
              ]}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="commission" className="flex flex-col gap-6">
          <SectionCard
            id="deal-commission"
            title="Commission"
            description={
              tx.commissionRatePercent == null
                ? 'No commission has been set for this deal yet.'
                : `${tx.commissionRatePercent}% of ${usd(tx.salePrice)}, split with the brokerage.`
            }
          >
            <ShareBar
              label="How the commission splits"
              parts={detail.commission.map((c) => ({
                label: c.label,
                percent: c.percent,
                text: money(c.amount),
              }))}
            />
            <FieldGrid
              items={[
                { label: 'Gross commission', value: money(tx.grossCommission) },
                {
                  label: 'Rate',
                  value: tx.commissionRatePercent == null ? null : `${tx.commissionRatePercent}%`,
                },
                {
                  label: 'Agent split',
                  value: tx.agentSplitPercent == null ? null : `${tx.agentSplitPercent}%`,
                },
                { label: 'Agent commission', value: money(tx.agentCommission) },
                { label: 'Brokerage commission', value: money(tx.brokerageCommission) },
                {
                  label: 'Referral fee',
                  value: tx.referralFeeAmount > 0 ? money(tx.referralFeeAmount) : 'None',
                },
              ]}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}
