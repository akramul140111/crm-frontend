import { round2 } from '@/features/super-admin/commercial/shared/format'
import type { Transaction } from '@/mocks/commercial/types'

/** The amount with its sign: a refund, a credit and a negative adjustment take money away. */
export const signedAmount = (t: Pick<Transaction, 'amount' | 'direction'>) => round2(t.amount * t.direction)

/** What the tenant ends up with after the gateway's fee: the amount less the fee for a charge, the signed amount otherwise. */
export const netAmount = (t: Transaction) => round2(signedAmount(t) - (t.direction === 1 ? t.fee : 0))

export interface LedgerSummary {
  total: number
  succeeded: number
  pending: number
  failed: number
  /** Refund transactions that went through. */
  refunded: number
  /** Gross charges that succeeded. Refunds are not taken off: they are counted apart. */
  volume: number
}

export function summarizeLedger(transactions: readonly Transaction[]): LedgerSummary {
  return {
    total: transactions.length,
    succeeded: transactions.filter((t) => t.status === 'SUCCEEDED').length,
    pending: transactions.filter((t) => t.status === 'PENDING').length,
    failed: transactions.filter((t) => t.status === 'FAILED').length,
    refunded: transactions.filter((t) => t.type === 'REFUND' && t.status === 'SUCCEEDED').length,
    volume: round2(
      transactions
        .filter((t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED')
        .reduce((sum, t) => sum + t.amount, 0),
    ),
  }
}

/** The other transactions on the same invoice, oldest first. */
export const relatedTo = (transaction: Transaction, transactions: readonly Transaction[]) =>
  transactions
    .filter(
      (t) =>
        t.id !== transaction.id && transaction.invoiceId !== null && t.invoiceId === transaction.invoiceId,
    )
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))

/** The refunds of a charge. */
export const refundsOf = (charge: Transaction, transactions: readonly Transaction[]) =>
  transactions.filter((t) => t.type === 'REFUND' && t.refundOfId === charge.id)
