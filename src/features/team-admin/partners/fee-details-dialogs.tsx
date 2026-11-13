'use client'

import { BadgeCheckIcon, PlusIcon, XIcon } from 'lucide-react'
import Link from 'next/link'
import { DetailList } from '@/components/admin/detail-list'
import { DetailsDialog } from '@/components/admin/details-dialog'
import { StatusBadge } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatDate, formatDateTime, humanize } from '@/features/super-admin/platform-control/shared/format'
import { loanFileHref } from '@/features/team-admin/leads-crm/loan-files/loan-file-href'
import { recordHref } from '@/features/team-admin/leads-crm/listings/record-ui'
import { partnerHref } from '@/features/team-admin/partners/partner-href'
import {
  FEE_STATUS_LABEL,
  FEE_STATUS_TONE,
  PARTNER_STATUS_LABEL,
  PARTNER_STATUS_TONE,
  dealKey,
  feeDealKey,
  feeText,
  usd,
  type DealFee,
  type PartnerDeal,
} from '@/features/team-admin/partners/partner-model'
import type { ReferralFee } from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'

const link = 'text-primary font-medium underline-offset-4 hover:underline'

/** The page of the loan file or the transaction a deal is. */
export const dealHref = (
  crm: TenantPartners['leads']['people']['crm'],
  deal: Pick<PartnerDeal, 'kind' | 'id'>,
) => (deal.kind === 'LOAN' ? loanFileHref(crm, deal.id) : recordHref(crm, 'transactions', deal.id))

const KIND_WORD = { LOAN: 'Loan file', TRANSACTION: 'Transaction' } as const
const BASIS_WORD = { LOAN: 'Loan amount', TRANSACTION: 'Gross commission' } as const

interface Base {
  scope: TenantPartners
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * One fee in full: what the partner earned and on which deal, how the agreement worked it out, when it was made and by whom,
 * when it was paid and with what reference, and where the deal stands. A pending fee can be marked paid or cancelled from here
 * by a person who may.
 */
export function FeeDetailsDialog({
  scope,
  fee,
  canUpdate,
  onPay,
  onCancel,
  ...frame
}: Base & {
  fee: ReferralFee | null
  canUpdate: boolean
  onPay: (fee: ReferralFee) => void
  onCancel: (fee: ReferralFee) => void
}) {
  if (!fee) return null
  const { crm } = scope.leads.people
  const partner = scope.partners.find((p) => p.id === fee.partnerId)
  const deal = scope.deals.find((d) => dealKey(d) === feeDealKey(fee))
  const name = scope.partnerName(fee.partnerId)
  const pending = fee.status === 'PENDING' && canUpdate
  return (
    <DetailsDialog
      {...frame}
      title={
        <>
          <span>Fee of {name}</span>
          <StatusBadge tone={FEE_STATUS_TONE[fee.status]}>{FEE_STATUS_LABEL[fee.status]}</StatusBadge>
        </>
      }
      description={
        deal ? `${KIND_WORD[deal.kind]} ${deal.label} · ${deal.client}` : 'The deal is no longer on the list'
      }
      footer={
        pending && (
          <>
            <Button variant="outline" onClick={() => onCancel(fee)}>
              <XIcon data-icon="inline-start" aria-hidden />
              Cancel fee
            </Button>
            <Button onClick={() => onPay(fee)}>
              <BadgeCheckIcon data-icon="inline-start" aria-hidden />
              Mark paid
            </Button>
          </>
        )
      }
    >
      <DetailList
        items={[
          { label: 'Fee ID', value: <span className="font-mono text-xs">{fee.id}</span> },
          {
            label: 'Partner',
            value: partner ? (
              <Link href={partnerHref(crm, partner.id)} className={link}>
                {name}
              </Link>
            ) : (
              name
            ),
          },
          { label: 'Fee', value: <span className="font-semibold tabular-nums">{usd(fee.amount)}</span> },
          { label: 'Status', value: FEE_STATUS_LABEL[fee.status] },
          {
            label: 'Worked out as',
            value:
              fee.feeType === 'FLAT'
                ? `A flat ${usd(fee.feeValue)}`
                : `${fee.feeValue}% of ${usd(fee.basisAmount ?? 0)}`,
          },
          { label: 'Currency', value: fee.currency },
          {
            label: 'Made',
            value: `${formatDateTime(fee.triggeredAt)} · ${scope.nameOf(fee.triggeredByUserId)}`,
          },
          {
            label: 'Paid',
            value: fee.paidAt
              ? `${formatDateTime(fee.paidAt)}`
              : fee.status === 'CANCELLED'
                ? 'Cancelled, never paid'
                : 'Not paid yet',
          },
          { label: 'Payment reference', value: fee.paymentReference ?? 'None' },
        ]}
      />
      <DetailsSection title="The deal">
        {deal ? (
          <DetailList
            items={[
              {
                label: KIND_WORD[deal.kind],
                value: (
                  <Link href={dealHref(crm, deal)} className={link}>
                    {deal.label}
                  </Link>
                ),
              },
              { label: 'Client', value: deal.client },
              { label: 'Deal status', value: humanize(deal.status) },
              { label: BASIS_WORD[deal.kind], value: usd(deal.basisAmount) },
              { label: 'Closed', value: deal.closedAt ? formatDate(deal.closedAt) : 'Not closed' },
            ]}
          />
        ) : (
          <p className="text-muted-foreground text-sm">The deal this fee was earned on is not in the list.</p>
        )}
      </DetailsSection>
      {partner && (
        <DetailsSection title="The partner’s agreement today">
          <p className="text-sm">
            {feeText(partner)}{' '}
            <StatusBadge tone={PARTNER_STATUS_TONE[partner.status]}>
              {PARTNER_STATUS_LABEL[partner.status]}
            </StatusBadge>
          </p>
          <p className="text-muted-foreground text-xs">
            Changing an agreement does not change fees that were already made.
          </p>
        </DetailsSection>
      )}
      {fee.status === 'PAID' && (
        <Alert>
          <AlertDescription>
            Nothing was paid from here: the fee was marked paid after the payment was made outside the app.
          </AlertDescription>
        </Alert>
      )}
    </DetailsDialog>
  )
}

/**
 * One deal a partner sent, with what it would earn: the loan file or transaction, the client, where it stands, the partner and
 * the agreement. A closed deal with no fee can have its fee made from here by a person who may.
 */
export function DealDetailsDialog({
  scope,
  row,
  canCreate,
  onMakeFee,
  ...frame
}: Base & {
  row: DealFee | null
  /** Whether the fee can be made from here: the deal is closed, has no fee yet, and the person may. */
  canCreate: boolean
  onMakeFee: (row: DealFee) => void
}) {
  if (!row) return null
  const { crm } = scope.leads.people
  const { deal, partner, amount } = row
  const fees = scope.fees.filter((f) => feeDealKey(f) === dealKey(deal))
  return (
    <DetailsDialog
      {...frame}
      title={
        <>
          <span>
            {KIND_WORD[deal.kind]} {deal.label}
          </span>
          <StatusBadge tone={deal.closed ? 'success' : 'info'}>{humanize(deal.status)}</StatusBadge>
        </>
      }
      description={`${deal.client} · sent by ${partner.fullName}`}
      footer={
        canCreate &&
        amount !== null && (
          <Button onClick={() => onMakeFee(row)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            Make fee
          </Button>
        )
      }
    >
      <DetailList
        items={[
          {
            label: KIND_WORD[deal.kind],
            value: (
              <Link href={dealHref(crm, deal)} className={link}>
                {deal.label}
              </Link>
            ),
          },
          { label: 'Client', value: deal.client },
          { label: 'Status', value: humanize(deal.status) },
          { label: 'Closed', value: deal.closedAt ? formatDate(deal.closedAt) : 'Not closed' },
          { label: BASIS_WORD[deal.kind], value: usd(deal.basisAmount) },
          {
            label: 'Partner',
            value: (
              <Link href={partnerHref(crm, partner.id)} className={link}>
                {partner.fullName}
              </Link>
            ),
          },
          { label: 'Fee agreement', value: feeText(partner) },
          {
            label: deal.closed ? 'Fee it earns' : 'Fee it would earn',
            value:
              amount === null ? (
                'Not worked out'
              ) : (
                <span className="font-semibold tabular-nums">{usd(amount)}</span>
              ),
          },
        ]}
      />
      <DetailsSection title="Fees made on this deal">
        {fees.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {deal.closed
              ? 'No fee has been made on this deal yet.'
              : 'A fee can be made once the deal closes.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Fees made on this deal">
            {fees.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <span className="flex flex-col">
                  <span className="font-medium tabular-nums">{usd(f.amount)}</span>
                  <span className="text-muted-foreground text-xs">Made {formatDate(f.triggeredAt)}</span>
                </span>
                <StatusBadge tone={FEE_STATUS_TONE[f.status]}>{FEE_STATUS_LABEL[f.status]}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </DetailsSection>
    </DetailsDialog>
  )
}
