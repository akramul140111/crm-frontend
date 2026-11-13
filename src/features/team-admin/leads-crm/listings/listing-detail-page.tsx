'use client'

import {
  CalendarCheckIcon,
  ClockIcon,
  EyeIcon,
  FileSignatureIcon,
  HouseIcon,
  KeyRoundIcon,
  MessageSquareTextIcon,
  TagIcon,
  UserRoundIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  formatAgo,
  formatDate,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import {
  FieldGrid,
  MiniTable,
  SectionCard,
  Status,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { listingStatusLabel, phaseLabel } from '@/features/team-admin/leads-crm/listings/listings-data'
import { propertyLine, type ListingDetail } from '@/features/team-admin/leads-crm/listings/record-detail-data'
import {
  BackButton,
  LISTING_TONE,
  PhaseLine,
  RecordCrumbs,
  RecordHero,
  recordHref,
  useTabParam,
} from '@/features/team-admin/leads-crm/listings/record-ui'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'

const TABS = ['overview', 'property', 'activity', 'offers'] as const
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  overview: 'Overview',
  property: 'Property',
  activity: 'Activity',
  offers: 'Offers',
}

const sqft = (n: number | null | undefined) => (n == null ? null : `${n.toLocaleString('en-US')} sq ft`)

const OFFER_STATUS_TONE = { ACCEPTED: 'success', SUBMITTED: 'warning' } as const

/**
 * One listing's own page: the property and the price at the top with how the listing is doing, then tabs for the terms and
 * the price history, the property itself, what happened (showings with their feedback, inquiries, interest, open
 * houses) and the offers made on it. Read only: the agents work the listing.
 */
export function ListingDetailView({ scope, detail }: { scope: TenantLeads; detail: ListingDetail }) {
  const { people } = scope
  const { listing, property } = detail
  const initial = useTabParam(TABS)
  const [tab, setTab] = useState<string>(initial)
  const agent = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Not assigned'
  }
  const address = property
    ? `${property.address.street}, ${property.address.city}`
    : propertyLine(listing.propertyId)
  const perf = listing.performance
  const mineLine = listing.listingSide === 'OUR_LISTING' ? 'Our listing' : 'MLS listing'

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <RecordCrumbs crm={people.crm} current={address} />

      <RecordHero
        icon={HouseIcon}
        title={address}
        label="About the listing"
        subtitle={
          <>
            {property
              ? `${property.address.city}, ${property.address.state} ${property.address.zip}`
              : 'Address not on record'}
            {property?.mlsNumber ? ` · ${property.mlsNumber}` : ''}
            {` · Listed ${formatDate(listing.listedAt)}`}
          </>
        }
        badges={
          <>
            <StatusBadge tone={LISTING_TONE[listing.status] ?? 'neutral'}>
              {listingStatusLabel(listing.status)}
            </StatusBadge>
            <Badge variant="outline">{mineLine}</Badge>
            <Badge variant="secondary">{phaseLabel(detail.phaseId) ?? 'Out of the line'}</Badge>
          </>
        }
        actions={
          <>
            <BackButton crm={people.crm} tab="listings">
              Back to listings
            </BackButton>
            {detail.seller?.leadId && (
              <Link
                href={leadHref(people.crm, detail.seller.leadId)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <UserRoundIcon data-icon="inline-start" aria-hidden />
                Open the seller
              </Link>
            )}
            {detail.transaction && (
              <Link
                href={recordHref(people.crm, 'transactions', detail.transaction.id)}
                className={buttonVariants({ size: 'sm' })}
              >
                <KeyRoundIcon data-icon="inline-start" aria-hidden />
                Open the deal
              </Link>
            )}
          </>
        }
        figures={[
          {
            icon: TagIcon,
            label: 'List price',
            value: usd(listing.listPrice),
            note:
              detail.priceMovePercent === null
                ? 'Not changed'
                : `${detail.priceMovePercent > 0 ? '+' : ''}${detail.priceMovePercent}% from ${usd(listing.originalListPrice)}`,
          },
          { icon: ClockIcon, label: 'On market', value: `${listing.daysOnMarket} days` },
          {
            icon: EyeIcon,
            label: 'Portal views',
            value: perf.portalViews,
            note: `${perf.syndicatedViewsReported} on other sites`,
          },
          { icon: CalendarCheckIcon, label: 'Showings', value: perf.showings },
          { icon: MessageSquareTextIcon, label: 'Inquiries', value: perf.inquiries },
          { icon: FileSignatureIcon, label: 'Offers', value: perf.offers },
        ]}
      />

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Listing sections" className="max-w-full">
          {TABS.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABEL[t]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <SectionCard
              id="listing-terms"
              title="Listing terms"
              description="The price, the dates and who is on the listing."
            >
              <FieldGrid
                items={[
                  { label: 'Status', value: listingStatusLabel(listing.status) },
                  { label: 'Side', value: mineLine },
                  { label: 'Type', value: humanize(listing.listingType) },
                  { label: 'List price', value: usd(listing.listPrice) },
                  { label: 'Original price', value: usd(listing.originalListPrice) },
                  { label: 'Sold price', value: listing.soldPrice == null ? null : usd(listing.soldPrice) },
                  { label: 'Listed', value: formatDate(listing.listedAt) },
                  { label: 'Expires', value: listing.expiresAt ? formatDate(listing.expiresAt) : null },
                  {
                    label: 'Under contract since',
                    value: listing.pendingAt ? formatDate(listing.pendingAt) : null,
                  },
                  { label: 'Sold on', value: listing.soldAt ? formatDate(listing.soldAt) : null },
                  {
                    label: 'Listing agent',
                    value: listing.externalListingAgent ?? agent(listing.listingAgentUserId),
                  },
                  { label: 'Seller', value: detail.seller?.name ?? 'Not one of ours' },
                  {
                    label: 'Offered to the buyer’s agent',
                    value:
                      listing.commissionOfferedToBuyerAgentPercent == null
                        ? null
                        : `${listing.commissionOfferedToBuyerAgentPercent}%`,
                  },
                  { label: 'Days on market', value: listing.daysOnMarket },
                ]}
              />
            </SectionCard>
            <div className="flex min-w-0 flex-col gap-6">
              <SectionCard id="listing-phase" title="Workflow phase">
                <PhaseLine phaseId={detail.phaseId} />
              </SectionCard>
              <SectionCard
                id="listing-performance"
                title="Performance"
                description="How people have found it."
              >
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {[
                    ['Portal views', perf.portalViews],
                    ['Saves', perf.saves],
                    ['Inquiries', perf.inquiries],
                    ['Showings', perf.showings],
                    ['Offers', perf.offers],
                    ['Views on other sites', perf.syndicatedViewsReported],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-muted/50 rounded-lg p-3">
                      <dt className="text-muted-foreground text-xs">{label}</dt>
                      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </SectionCard>
            </div>
          </div>
          <SectionCard
            id="listing-prices"
            title="Price history"
            description="Each time the list price changed."
          >
            <MiniTable
              caption="Price history"
              rows={listing.priceChanges}
              getKey={(c) => c.changedAt}
              empty="The price has not changed since the listing began."
              columns={[
                { header: 'Changed', cell: (c) => formatDate(c.changedAt) },
                { header: 'From', cell: (c) => usd(c.from), className: 'tabular-nums' },
                { header: 'To', cell: (c) => usd(c.to), className: 'tabular-nums' },
                { header: 'Reason', cell: (c) => c.reason },
              ]}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="property" className="flex flex-col gap-6">
          {property ? (
            <>
              <SectionCard id="property-facts" title="The property" description={property.description}>
                <FieldGrid
                  items={[
                    {
                      label: 'Address',
                      value: `${property.address.street}, ${property.address.city}, ${property.address.state} ${property.address.zip}`,
                    },
                    { label: 'Type', value: humanize(property.propertyType) },
                    { label: 'Bedrooms', value: property.bedrooms },
                    { label: 'Bathrooms', value: property.bathrooms },
                    {
                      label: 'Living area',
                      value: sqft(property.livingAreaSqft),
                    },
                    { label: 'Lot', value: sqft(property.lotSizeSqft) },
                    { label: 'Year built', value: property.yearBuilt },
                    {
                      label: 'HOA',
                      value: property.hoaMonthly ? `${usd(property.hoaMonthly)} a month` : 'None',
                    },
                    { label: 'Property taxes', value: `${usd(property.taxesAnnual)} a year` },
                    { label: 'Estimated value', value: usd(property.estimatedValue) },
                    { label: 'MLS number', value: property.mlsNumber },
                    { label: 'Entered by', value: humanize(property.source) },
                    { label: 'Photos on file', value: property.photos.length },
                    { label: 'Added', value: formatDate(property.createdAt) },
                  ]}
                />
              </SectionCard>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">There is no property on record for this listing.</p>
          )}
        </TabsContent>

        <TabsContent value="activity" className="flex flex-col gap-6">
          <SectionCard
            id="listing-showings"
            title="Showings"
            description="Who came to see it, and what they said."
          >
            <MiniTable
              caption="Showings"
              rows={detail.showings}
              getKey={(s) => s.id}
              empty="No showing has been asked for."
              columns={[
                { header: 'When', cell: (s) => formatDateTime(s.start) },
                { header: 'Visitor', cell: (s) => <span className="font-medium">{s.visitor}</span> },
                { header: 'Status', cell: (s) => <Status value={s.status} /> },
                { header: 'Agent', cell: (s) => agent(s.agentUserId) },
                { header: 'Asked through', cell: (s) => humanize(s.requestedVia) },
                {
                  header: 'Rating',
                  cell: (s) => (s.rating == null ? '—' : `${s.rating} of 5`),
                  className: 'tabular-nums',
                },
                {
                  header: 'Feedback',
                  cell: (s) =>
                    s.comments ? (
                      <span className="flex max-w-xs flex-col text-xs">
                        <span>{s.comments}</span>
                        <span className="text-muted-foreground">
                          {s.interest ? `${humanize(s.interest)} interest` : ''}
                          {s.priceOpinion ? ` · Price ${humanize(s.priceOpinion).toLowerCase()}` : ''}
                        </span>
                      </span>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
          </SectionCard>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <SectionCard
              id="listing-inquiries"
              title="Inquiries"
              description="Questions that came in about it."
            >
              <MiniTable
                caption="Inquiries"
                rows={detail.inquiries}
                getKey={(q) => q.id}
                empty="No inquiry has come in."
                columns={[
                  { header: 'From', cell: (q) => <span className="font-medium">{q.who}</span> },
                  {
                    header: 'Message',
                    cell: (q) => <span className="line-clamp-2 max-w-xs">{q.message}</span>,
                  },
                  { header: 'Status', cell: (q) => <Status value={q.status} /> },
                  {
                    header: 'Answered in',
                    cell: (q) => (q.firstResponseMinutes == null ? '—' : `${q.firstResponseMinutes} min`),
                    className: 'tabular-nums',
                  },
                  { header: 'Came in', cell: (q) => formatAgo(q.at) },
                ]}
              />
            </SectionCard>
            <SectionCard
              id="listing-interest"
              title="Interest"
              description="What visitors did on the property's page."
            >
              {detail.interactions.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nobody has looked at the property yet.</p>
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Interest by action">
                  {detail.interactions.map((i) => (
                    <li key={i.type} className="flex items-center justify-between gap-3 text-sm">
                      <span>{i.label}</span>
                      <span className="font-semibold tabular-nums">{i.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
          <SectionCard id="listing-open-houses" title="Open houses">
            <MiniTable
              caption="Open houses"
              rows={detail.openHouses}
              getKey={(e) => e.id}
              empty="No open house has been held or planned."
              columns={[
                { header: 'Starts', cell: (e) => formatDateTime(e.startsAt) },
                { header: 'Host', cell: (e) => agent(e.hostUserId) },
                { header: 'Status', cell: (e) => <Status value={e.status} /> },
                { header: 'Sign-ins', cell: (e) => e.signInCount, className: 'tabular-nums' },
                { header: 'Tablet mode', cell: (e) => (e.tabletModeEnabled ? 'On' : 'Off') },
              ]}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="offers" className="flex flex-col gap-6">
          <SectionCard
            id="listing-offers"
            title="Offers on this listing"
            description="Each links to the offer's own page."
          >
            <MiniTable
              caption="Offers on this listing"
              rows={detail.offers}
              getKey={(o) => o.id}
              empty="No offer has been made on this listing."
              columns={[
                {
                  header: 'Buyer',
                  cell: (o) => (
                    <Link
                      href={recordHref(people.crm, 'offers', o.id)}
                      className="text-primary font-medium underline-offset-4 hover:underline"
                    >
                      {o.buyer}
                    </Link>
                  ),
                },
                { header: 'Offer', cell: (o) => usd(o.amount), className: 'tabular-nums' },
                {
                  header: 'Status',
                  cell: (o) => (
                    <StatusBadge
                      tone={OFFER_STATUS_TONE[o.status as keyof typeof OFFER_STATUS_TONE] ?? 'neutral'}
                    >
                      {humanize(o.status)}
                    </StatusBadge>
                  ),
                },
              ]}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}
