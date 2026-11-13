'use client'

import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { ListingDetailView } from '@/features/team-admin/leads-crm/listings/listing-detail-page'
import { OfferDetailView } from '@/features/team-admin/leads-crm/listings/offer-detail-page'
import {
  listingDetail,
  offerDetail,
  transactionDetail,
  type RecordKind,
} from '@/features/team-admin/leads-crm/listings/record-detail-data'
import { RecordNotFound } from '@/features/team-admin/leads-crm/listings/record-ui'
import { TransactionDetailView } from '@/features/team-admin/leads-crm/listings/transaction-detail-page'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import { useTenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { useAppSelector } from '@/redux/hooks'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'

/**
 * A listing, an offer or a deal on a page of its own, `/team-admin/realtor/listings-transactions/<kind>/<id>`. It reads the
 * signed-in organization's records only: one of another organization, or one that does not exist, is "not found".
 */
export function RecordDetailPage({ kind, recordId }: { kind: RecordKind; recordId: string }) {
  const scope = useTenantLeads()
  const partners = useAppSelector(selectPartnersState).partners
  const records = useRecordsData()
  if (!scope) return <ComingSoonSkeleton />
  const tenantId = scope.people.tenantId
  const crm = scope.people.crm
  if (kind === 'listings') {
    const detail = listingDetail(recordId, tenantId, records)
    return detail ? (
      <ListingDetailView key={recordId} scope={scope} detail={detail} />
    ) : (
      <RecordNotFound crm={crm} what="Listing" />
    )
  }
  if (kind === 'offers') {
    const detail = offerDetail(recordId, tenantId, records)
    return detail ? (
      <OfferDetailView key={recordId} scope={scope} detail={detail} />
    ) : (
      <RecordNotFound crm={crm} what="Offer" />
    )
  }
  const detail = transactionDetail(recordId, tenantId, undefined, partners, records)
  return detail ? (
    <TransactionDetailView key={recordId} scope={scope} detail={detail} />
  ) : (
    <RecordNotFound crm={crm} what="Transaction" />
  )
}
