import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { RECORD_KINDS, type RecordKind } from '@/features/team-admin/leads-crm/listings/record-detail-data'
import { RecordDetailPage } from '@/features/team-admin/leads-crm/listings/record-detail-page'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { offers, transactions } from '@/mocks/modules/offers-transactions'
import { propertyListings } from '@/mocks/modules/property-management'

/** The sample listings, offers and deals, for the Realtor CRM, the only CRM that has the page. */
export function generateStaticParams() {
  return [
    ...propertyListings.map((l) => ({ crm: 'realtor', kind: 'listings', recordId: l.id })),
    ...offers.map((o) => ({ crm: 'realtor', kind: 'offers', recordId: o.id })),
    ...transactions.map((t) => ({ crm: 'realtor', kind: 'transactions', recordId: t.id })),
  ]
}

type Props = PageProps<'/team-admin/[crm]/listings-transactions/[kind]/[recordId]'>

/** A listing, offer or deal's own page. The Listings & Transactions page links here; it needs the same permission as the list. */
export default function TeamAdminRecordPage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, kind, recordId } = await params
  // The Listings & Transactions page must exist in this CRM (Mortgage has none) and the kind must be one of the three.
  if (!resolveTeamAdminPage(crm, ['listings-transactions']) || !RECORD_KINDS.includes(kind as RecordKind))
    notFound()
  return <RecordDetailPage kind={kind as RecordKind} recordId={recordId} />
}
