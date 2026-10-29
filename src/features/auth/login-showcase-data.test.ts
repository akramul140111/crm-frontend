import { describe, expect, it } from 'vitest'
import { showcaseData, statusLabel } from '@/features/auth/login-showcase-data'
import leads from '@/mocks/05-lead-management/leads.json'
import borrowers from '@/mocks/06-mortgage-crm/borrowers.json'
import loans from '@/mocks/06-mortgage-crm/mortgage-loans.json'
import listings from '@/mocks/12-property-management/property-listings.json'

const FINISHED = ['CLOSED', 'WITHDRAWN', 'DENIED', 'SUSPENDED']

describe('statusLabel', () => {
  it('turns a status code into a sentence-case label', () => {
    expect(statusLabel('CONDITIONALLY_APPROVED')).toBe('Conditionally approved')
    expect(statusLabel('CLEAR_TO_CLOSE')).toBe('Clear to close')
    expect(statusLabel('PROCESSING')).toBe('Processing')
  })

  it('handles an empty status', () => {
    expect(statusLabel('')).toBe('')
  })
})

describe('showcaseData: mortgage pipeline', () => {
  const data = showcaseData()
  const open = loans.filter((l) => !FINISHED.includes(l.status))

  it('counts only loans that are still in the pipeline', () => {
    expect(data.openLoans).toBe(open.length)
    expect(data.openLoans).toBeGreaterThan(0)
    expect(data.openLoans).toBeLessThan(loans.length)
  })

  it('adds up the loan amounts of those loans, and formats them compactly', () => {
    const volume = open.reduce((sum, l) => sum + l.loanAmount, 0)
    expect(data.pipelineVolumeValue).toBe(volume)
    expect(data.pipelineVolume).toMatch(/^\$\d+(\.\d)?[KMB]$/)
  })
})

describe('showcaseData: realtor listings', () => {
  const data = showcaseData()

  it('counts active listings out of all listings', () => {
    expect(data.activeListings).toBe(listings.filter((l) => l.status === 'ACTIVE').length)
    expect(data.totalListings).toBe(listings.length)
    expect(data.activeListings).toBeLessThanOrEqual(data.totalListings)
  })

  it('reports the active share as a rounded percentage between 0 and 100', () => {
    expect(data.activeListingShare).toBe(Math.round((data.activeListings / data.totalListings) * 100))
    expect(data.activeListingShare).toBeGreaterThanOrEqual(0)
    expect(data.activeListingShare).toBeLessThanOrEqual(100)
  })
})

describe('showcaseData: leads', () => {
  const data = showcaseData()

  it('counts every lead, split into four temperature bars that add up', () => {
    expect(data.totalLeads).toBe(leads.length)
    expect(data.leadBars.map((b) => b.label)).toEqual(['Hot', 'Warm', 'Cold', 'Dead'])
    expect(data.leadBars.reduce((sum, b) => sum + b.count, 0)).toBe(leads.length)
  })

  it('scales the bars to the tallest, and never draws one with no height', () => {
    expect(Math.max(...data.leadBars.map((b) => b.height))).toBe(100)
    for (const bar of data.leadBars) {
      expect(bar.height).toBeGreaterThanOrEqual(8)
      expect(bar.height).toBeLessThanOrEqual(100)
    }
  })
})

describe('showcaseData: loans closing soon', () => {
  const byId = new Map(loans.map((l) => [l.id, l]))

  it('lists open loans only, earliest estimated closing first', () => {
    const { closingSoon } = showcaseData(10)
    expect(closingSoon.length).toBeGreaterThan(0)
    for (const row of closingSoon) expect(FINISHED).not.toContain(byId.get(row.id)?.status)
    const dates = closingSoon.map((row) => String(byId.get(row.id)?.expectedClosingDate))
    expect([...dates].sort()).toEqual(dates)
  })

  it('only lists loans that have an estimated closing date', () => {
    for (const row of showcaseData(10).closingSoon) {
      expect(byId.get(row.id)?.expectedClosingDate).toBeTruthy()
    }
  })

  it('shows the loan number, the real borrower name and a short date', () => {
    const borrowerName = new Map(borrowers.map((b) => [b.id, b.fullName]))
    for (const row of showcaseData().closingSoon) {
      const loan = byId.get(row.id)
      expect(row.loanNumber).toBe(loan?.loanNumber)
      expect(row.borrower).toBe(borrowerName.get(String(loan?.primaryBorrowerId)))
      expect(row.statusLabel).toBe(statusLabel(row.status))
      expect(row.closing).toMatch(/^[A-Z][a-z]{2} \d{1,2}$/)
    }
  })

  it('honours the limit, including zero and negative', () => {
    expect(showcaseData(2).closingSoon).toHaveLength(2)
    expect(showcaseData(0).closingSoon).toEqual([])
    expect(showcaseData(-5).closingSoon).toEqual([])
  })
})

describe('showcaseData: loan status ring', () => {
  const { loanStatus } = showcaseData()

  it('has three segments: closed, in process and stopped', () => {
    expect(loanStatus.segments.map((s) => s.label)).toEqual(['Closed', 'In process', 'Stopped'])
  })

  it('counts every loan exactly once, so the total is all loans', () => {
    expect(loanStatus.segments.reduce((sum, s) => sum + s.count, 0)).toBe(loanStatus.total)
    expect(loanStatus.total).toBe(loans.length)
  })

  it('matches the pipeline: "in process" equals the open loans', () => {
    const inProcess = loanStatus.segments.find((s) => s.label === 'In process')
    expect(inProcess?.count).toBe(showcaseData().openLoans)
  })

  it('has shares that fill the ring exactly once, with no gap or overlap', () => {
    expect(loanStatus.segments.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1, 10)
    let expectedStart = 0
    for (const segment of loanStatus.segments) {
      expect(segment.start).toBeCloseTo(expectedStart, 10)
      expect(segment.share).toBeGreaterThanOrEqual(0)
      expect(segment.share).toBeLessThanOrEqual(1)
      expectedStart += segment.share
    }
  })
})

describe('showcaseData: no task content', () => {
  it('has no task fields left', () => {
    const keys = Object.keys(showcaseData())
    expect(keys.some((key) => /task/i.test(key))).toBe(false)
  })
})
