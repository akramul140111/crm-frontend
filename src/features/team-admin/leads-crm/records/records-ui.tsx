'use client'

import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import {
  NO_RECORDS,
  recordCounts,
  type LeadRecords,
} from '@/features/team-admin/leads-crm/records/lead-records'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'

/** The address of the "Related records" tab of a lead's page. */
export const leadRecordsHref = (crm: TenantLeads['people']['crm'], leadId: string) =>
  `${leadHref(crm, leadId)}?tab=records`

/**
 * The "Records" column of the Leads table: what was made for the lead, with the counts, linking to the lead's Related records.
 * A lead with none says so. Mortgage shows the loan file; Realtor shows the listing, the offers and the deal.
 */
export function RecordsCell({
  leadId,
  records,
  crm,
}: {
  leadId: string
  records: LeadRecords | undefined
  crm: TenantLeads['people']['crm']
}) {
  const counts = recordCounts(records ?? NO_RECORDS, crm)
  if (counts.length === 0) return <span className="text-muted-foreground text-sm">None</span>
  return (
    <Link
      href={leadRecordsHref(crm, leadId)}
      className="flex flex-wrap gap-1"
      aria-label={`Records of this lead: ${counts.map((c) => `${c.label} ${c.count}`).join(', ')}`}
    >
      {counts.map((c) => (
        <Badge key={c.key} variant="secondary" className="hover:bg-secondary/70 font-normal">
          {c.label} <span className="tabular-nums">{c.count}</span>
        </Badge>
      ))}
    </Link>
  )
}

/**
 * The lead a record came from, as a link to the lead's page. A record with no lead says "No Lead": nothing is made up. A lead
 * that is merged away, or is not in this CRM, is named but not linked, because it has no page of its own to open.
 */
export function LeadLink({
  leadId,
  scope,
  prefix,
}: {
  leadId: string | null | undefined
  scope: TenantLeads
  /** What the lead is to the record, such as "Buyer", written before the name. */
  prefix?: string
}) {
  if (!leadId) return <span className="text-muted-foreground">No Lead</span>
  const lead = scope.leads.find((l) => l.id === leadId)
  const name = scope.nameOfLead(leadId)
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1">
      {prefix && <span className="text-muted-foreground text-xs">{prefix}:</span>}
      {lead ? (
        <Link
          href={leadHref(scope.people.crm, lead.id)}
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          {name}
        </Link>
      ) : (
        <span title="This lead is merged into another lead, or is not in this CRM">{name}</span>
      )}
    </span>
  )
}

/** The leads of an offer: the buyer who makes it and the seller whose listing it is on, whichever of them is ours. */
export function OfferLeads({
  buyerLeadId,
  sellerLeadId,
  scope,
}: {
  buyerLeadId: string | null
  sellerLeadId: string | null
  scope: TenantLeads
}) {
  if (!buyerLeadId && !sellerLeadId) return <span className="text-muted-foreground">No Lead</span>
  return (
    <span className="flex flex-col gap-0.5">
      {buyerLeadId && <LeadLink leadId={buyerLeadId} scope={scope} prefix="Buyer" />}
      {sellerLeadId && sellerLeadId !== buyerLeadId && (
        <LeadLink leadId={sellerLeadId} scope={scope} prefix="Seller" />
      )}
    </span>
  )
}
