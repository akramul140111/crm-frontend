import { FileQuestionIcon } from 'lucide-react'
import { EmptyResults } from '@/components/admin/empty-results'
import { formatDate, humanize } from '@/features/super-admin/platform-control/shared/format'
import { addressLine, type LeadDetail } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import {
  FieldGrid,
  MiniTable,
  SectionCard,
  Status,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { usd } from '@/features/team-admin/people/users/format'

/** The parts of a buyer or seller's file, one for each tab of the lead page: who they are and what they want, and the deal. */
export type RealtorGroup = 'client' | 'deal'

const REALTOR_GROUP: Record<string, RealtorGroup> = {
  'buyer-requirements': 'client',
  'seller-details': 'client',
  'seller-property': 'client',
  properties: 'client',
  offers: 'deal',
  transaction: 'deal',
  clients: 'deal',
}

/**
 * The Realtor side of a lead's page: what the buyer is looking for or what the seller wants, the seller's property and
 * listing, the properties the buyer has looked at, offers, and the deal with its milestones. A lead that is not a buyer
 * or seller yet shows only what is known so far.
 */
export function RealtorSections({
  lead,
  detail,
  nameOf,
  group,
}: {
  group: RealtorGroup
  lead: LeadRecord
  detail: LeadDetail
  nameOf: (userId: string | null | undefined) => string
}) {
  const r = detail.realtor
  if (!r && group === 'deal') {
    return (
      <EmptyResults
        icon={FileQuestionIcon}
        title="No deal yet"
        description="Offers, the transaction and the people on it appear once this lead is a buyer or seller."
      />
    )
  }
  if (!r) {
    return (
      <SectionCard
        id="client-requirements"
        title="Client requirements"
        description="This lead is not a buyer or seller yet. A profile starts when they become a client."
      >
        <FieldGrid
          items={[
            { label: 'Looking to', value: humanize(lead.intent) },
            { label: 'Lead type', value: humanize(lead.leadType) },
            {
              label: 'Estimated value',
              value: lead.estimatedValue == null ? null : usd(lead.estimatedValue),
            },
            {
              label: 'Expected commission',
              value: lead.estimatedRevenue == null ? null : usd(lead.estimatedRevenue),
            },
          ]}
        />
      </SectionCard>
    )
  }
  const { buyer, seller, transaction, property, listing } = r
  const show = (id: string) => REALTOR_GROUP[id] === group
  const criteria = buyer?.searchCriteria
  const showViewings = Boolean(buyer) || r.showings.length > 0 || r.inquiries.length > 0

  return (
    <>
      {show('buyer-requirements') && buyer && (
        <SectionCard id="buyer-requirements" title="Buyer requirements" description={humanize(buyer.status)}>
          <FieldGrid
            items={[
              { label: 'Pre-approval', value: <Status value={buyer.preApprovalStatus} /> },
              {
                label: 'Pre-approved amount',
                value: buyer.preApprovedAmount == null ? null : usd(buyer.preApprovedAmount),
              },
              {
                label: 'Budget / price range',
                value: criteria ? `${usd(criteria.minPrice)} - ${usd(criteria.maxPrice)}` : null,
              },
              { label: 'Preferred locations', value: criteria?.areas.join(', ') },
              { label: 'Property types', value: criteria?.propertyTypes.map(humanize).join(', ') },
              { label: 'Bedrooms', value: criteria ? `${criteria.beds}+` : null },
              { label: 'Bathrooms', value: criteria ? `${criteria.baths}+` : null },
              { label: 'Engagement score', value: buyer.engagementScore },
              { label: 'Assigned agent', value: nameOf(buyer.agentUserId) },
            ]}
          />
        </SectionCard>
      )}

      {show('seller-details') && seller && (
        <SectionCard id="seller-details" title="Seller details" description={humanize(seller.status)}>
          <FieldGrid
            items={[
              { label: 'Reason for moving', value: humanize(seller.motivation) },
              { label: 'Target price', value: usd(seller.targetPrice) },
              {
                label: 'Mortgage payoff (estimate)',
                value: seller.mortgagePayoffEstimate == null ? null : usd(seller.mortgagePayoffEstimate),
              },
              {
                label: 'Listing agreement signed',
                value: seller.listingAgreementSignedAt
                  ? formatDate(seller.listingAgreementSignedAt)
                  : 'Not signed',
              },
              { label: 'Assigned agent', value: nameOf(seller.agentUserId) },
            ]}
          />
        </SectionCard>
      )}

      {show('seller-property') && seller && (
        <SectionCard id="seller-property" title="Property & listing">
          <FieldGrid
            items={[
              { label: 'Address', value: addressLine(property?.address) },
              { label: 'Property type', value: property ? humanize(property.propertyType) : null },
              { label: 'Bedrooms', value: property?.bedrooms },
              { label: 'Bathrooms', value: property?.bathrooms },
              {
                label: 'Size',
                value: property ? `${property.livingAreaSqft.toLocaleString('en-US')} sq ft` : null,
              },
              { label: 'Year built', value: property?.yearBuilt },
              { label: 'Estimated value', value: property ? usd(property.estimatedValue) : null },
              { label: 'Listing', value: listing ? <Status value={listing.status} /> : 'Not listed yet' },
              { label: 'List price', value: listing ? usd(listing.listPrice) : null },
              { label: 'Days on market', value: listing?.daysOnMarket },
              { label: 'Showings', value: listing?.performance.showings },
              { label: 'Offers received', value: listing?.performance.offers },
            ]}
          />
        </SectionCard>
      )}

      {show('properties') && showViewings && (
        <SectionCard
          id="properties"
          title="Properties of interest"
          description="Homes this client saved, asked about or went to see."
        >
          <MiniTable
            caption="Showings"
            rows={r.showings}
            getKey={(s) => s.id}
            empty="No showings yet."
            columns={[
              { header: 'Showing', cell: (s) => <span className="font-medium">{s.address}</span> },
              { header: 'When', cell: (s) => formatDate(s.start) },
              { header: 'Status', cell: (s) => <Status value={s.status} /> },
            ]}
          />
          <MiniTable
            caption="Saved properties"
            rows={r.saved}
            getKey={(s) => s.id}
            empty="No saved properties."
            columns={[
              { header: 'Saved property', cell: (s) => <span className="font-medium">{s.address}</span> },
              { header: 'Saved', cell: (s) => formatDate(s.savedAt) },
              { header: 'Note', cell: (s) => s.note ?? 'None' },
            ]}
          />
          <MiniTable
            caption="Property inquiries"
            rows={r.inquiries}
            getKey={(i) => i.id}
            empty="No inquiries."
            columns={[
              { header: 'Inquiry', cell: (i) => <span className="font-medium">{i.address}</span> },
              { header: 'Message', cell: (i) => i.message ?? 'None' },
              { header: 'Status', cell: (i) => <Status value={i.status} /> },
              { header: 'Asked', cell: (i) => formatDate(i.createdAt) },
            ]}
          />
        </SectionCard>
      )}

      {show('offers') && (
        <SectionCard id="offers" title="Offers">
          <MiniTable
            caption="Offers"
            rows={r.offers}
            getKey={(o) => o.id}
            empty="No offers yet."
            columns={[
              { header: 'Property', cell: (o) => <span className="font-medium">{o.address}</span> },
              { header: 'Offer', cell: (o) => usd(o.amount), className: 'tabular-nums' },
              { header: 'Financing', cell: (o) => humanize(o.financing) },
              { header: 'Status', cell: (o) => <Status value={o.status} /> },
              { header: 'Expires', cell: (o) => (o.expiresAt ? formatDate(o.expiresAt) : 'No date') },
            ]}
          />
        </SectionCard>
      )}

      {show('transaction') && (
        <SectionCard
          id="transaction"
          title="Transaction"
          description={
            transaction
              ? `${addressLine(property?.address) ?? r.addressOf(transaction.propertyId)}`
              : undefined
          }
        >
          {transaction ? (
            <>
              <FieldGrid
                items={[
                  { label: 'Status', value: <Status value={transaction.status} /> },
                  { label: 'Side', value: humanize(transaction.side) },
                  { label: 'Sale price', value: usd(transaction.salePrice) },
                  {
                    label: 'Contract date',
                    value: transaction.contractDate ? formatDate(transaction.contractDate) : null,
                  },
                  {
                    label: 'Closing',
                    value: formatDate(transaction.actualClosingDate ?? transaction.scheduledClosingDate),
                  },
                  { label: 'Agent commission', value: usd(transaction.agentCommission) },
                  { label: 'Agent', value: nameOf(transaction.agentUserId) },
                  { label: 'Coordinator', value: nameOf(transaction.coordinatorUserId) },
                ]}
              />
              <MiniTable
                caption="Transaction milestones"
                rows={r.milestones}
                getKey={(m) => m.id}
                empty="No milestones recorded."
                columns={[
                  {
                    header: 'Milestone',
                    cell: (m) => <span className="font-medium">{humanize(m.milestoneType)}</span>,
                  },
                  { header: 'Due', cell: (m) => formatDate(m.dueDate) },
                  { header: 'Status', cell: (m) => <Status value={m.status} /> },
                  {
                    header: 'Completed',
                    cell: (m) => (m.completedAt ? formatDate(m.completedAt) : 'Not yet'),
                  },
                ]}
              />
            </>
          ) : (
            <p className="text-muted-foreground text-sm">
              There is no deal yet. One starts when an offer is accepted.
            </p>
          )}
        </SectionCard>
      )}

      {show('clients') && (
        <SectionCard id="clients" title="Co-clients & vendors">
          <MiniTable
            caption="Co-clients"
            rows={r.coClients}
            getKey={(c) => c.id}
            empty="No co-buyer or co-seller."
            columns={[
              {
                header: 'Co-client',
                cell: (c) => <span className="font-medium">{humanize(c.clientType)}</span>,
              },
              { header: 'Relationship', cell: (c) => humanize(c.relationshipToPrimary) },
              { header: 'Shared portal access', cell: (c) => (c.sharedAccess ? 'Yes' : 'No') },
            ]}
          />
          <MiniTable
            caption="Vendor referrals"
            rows={r.vendorReferrals}
            getKey={(v) => v.id}
            empty="No vendors recommended."
            columns={[
              { header: 'Vendor', cell: (v) => <span className="font-medium">{v.vendor}</span> },
              { header: 'Category', cell: (v) => (v.category ? humanize(v.category) : 'Not set') },
              { header: 'Status', cell: (v) => <Status value={v.status} /> },
              { header: 'Booked for', cell: (v) => (v.bookedFor ? formatDate(v.bookedFor) : 'Not booked') },
            ]}
          />
        </SectionCard>
      )}
    </>
  )
}
