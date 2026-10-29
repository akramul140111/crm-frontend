import { describe, expect, it } from 'vitest'
import {
  netAmount,
  refundsOf,
  relatedTo,
  signedAmount,
  summarizeLedger,
} from '@/features/super-admin/commercial/transaction-ledger/ledger'
import { initialCrmCommercialData } from '@/mocks/commercial/by-crm'

const mortgage = initialCrmCommercialData('mortgage')
const realtor = initialCrmCommercialData('realtor')

describe('signedAmount and netAmount', () => {
  it('makes a refund, a credit and a proration negative', () => {
    for (const t of mortgage.transactions.filter((x) => x.type === 'REFUND' || x.type === 'PRORATION')) {
      expect(signedAmount(t)).toBeLessThan(0)
    }
    for (const t of mortgage.transactions.filter((x) => x.type === 'CHARGE'))
      expect(signedAmount(t)).toBe(t.amount)
  })

  it('takes the gateway fee off a charge and nothing off a refund', () => {
    const charge = mortgage.transactions.find(
      (t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED' && t.fee > 0,
    )!
    expect(netAmount(charge)).toBeCloseTo(charge.amount - charge.fee, 2)
    const refund = mortgage.transactions.find((t) => t.type === 'REFUND')!
    expect(netAmount(refund)).toBe(-refund.amount)
  })
})

describe('summarizeLedger', () => {
  it('counts transactions by status, refunds, and the volume of succeeded charges', () => {
    const s = summarizeLedger(mortgage.transactions)
    expect(s.total).toBe(mortgage.transactions.length)
    expect(s.succeeded + s.pending + s.failed).toBe(s.total)
    expect(s.refunded).toBe(
      mortgage.transactions.filter((t) => t.type === 'REFUND' && t.status === 'SUCCEEDED').length,
    )
    const volume = mortgage.transactions
      .filter((t) => t.type === 'CHARGE' && t.status === 'SUCCEEDED')
      .reduce((sum, t) => sum + t.amount, 0)
    expect(s.volume).toBeCloseTo(volume, 2)
  })

  it('has separate figures for each CRM', () => {
    expect(summarizeLedger(realtor.transactions).total).not.toBe(summarizeLedger(mortgage.transactions).total)
    expect(summarizeLedger(realtor.transactions).volume).toBeLessThan(
      summarizeLedger(mortgage.transactions).volume,
    )
  })

  it('is all zero for an empty ledger', () => {
    expect(summarizeLedger([])).toEqual({
      total: 0,
      succeeded: 0,
      pending: 0,
      failed: 0,
      refunded: 0,
      volume: 0,
    })
  })
})

describe('related transactions and refunds', () => {
  it('lists the other transactions on the same invoice, oldest first, and not the transaction itself', () => {
    const refund = mortgage.transactions.find((t) => t.type === 'REFUND')!
    const related = relatedTo(refund, mortgage.transactions)
    expect(related.length).toBeGreaterThan(0)
    expect(related.every((t) => t.invoiceId === refund.invoiceId && t.id !== refund.id)).toBe(true)
    expect(related.map((t) => t.occurredAt)).toEqual([...related.map((t) => t.occurredAt)].sort())
  })

  it('has nothing related to a transaction with no invoice', () => {
    expect(relatedTo({ ...mortgage.transactions[0], invoiceId: null }, mortgage.transactions)).toEqual([])
  })

  it('finds the refunds of a charge', () => {
    const refund = mortgage.transactions.find((t) => t.type === 'REFUND')!
    const charge = mortgage.transactions.find((t) => t.id === refund.refundOfId)!
    expect(refundsOf(charge, mortgage.transactions).map((t) => t.id)).toContain(refund.id)
    expect(refundsOf(refund, mortgage.transactions)).toEqual([])
  })
})
