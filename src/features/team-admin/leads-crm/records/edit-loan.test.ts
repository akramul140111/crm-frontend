import { describe, expect, it } from 'vitest'
import {
  NONE,
  buildLoanChanges,
  derivedFigures,
  editLoanDefaults,
  editLoanSchema,
  type EditLoanInput,
} from '@/features/team-admin/leads-crm/records/edit-loan'
import { emptyCreated, mergeRecords } from '@/features/team-admin/leads-crm/records/records-data'
import { mortgageLoans, type MortgageLoan } from '@/mocks/modules/mortgage-crm'

const loan = (id: string) => mortgageLoans.find((l) => l.id === id) as MortgageLoan
const NOW = '2026-11-10T12:00:00.000Z'
const parse = (input: EditLoanInput) => editLoanSchema.safeParse(input)
const messages = (input: EditLoanInput) => {
  const result = parse(input)
  return result.success ? [] : result.error.issues.map((i) => i.message)
}
const changesOf = (id: string, patch: Partial<EditLoanInput>) => {
  const result = parse({ ...editLoanDefaults(loan(id)), ...patch })
  if (!result.success) throw new Error(result.error.issues.map((i) => i.message).join('; '))
  return buildLoanChanges(loan(id), result.data, NOW)
}

describe('the figures that follow from the others', () => {
  it('reproduces what every sample loan file holds', () => {
    for (const l of mortgageLoans) {
      const made = derivedFigures({
        loanAmount: l.loanAmount,
        propertyValue: l.propertyValue,
        existingLienBalance: l.existingLienBalance,
        interestRatePercent: l.interestRatePercent,
        termMonths: l.termMonths,
        monthlyEscrow: l.monthlyEscrow,
        existingMortgagePayment: l.existingMortgagePayment,
        combinedMonthlyIncome: l.combinedMonthlyIncome,
        monthlyDebtObligations: l.monthlyDebtObligations,
        downPayment: l.downPayment,
        purchasePrice: l.purchasePrice,
      })
      expect(made.ltv, l.id).toBeCloseTo(l.ltv, 1)
      expect(made.cltv, l.id).toBeCloseTo(l.cltv, 1)
      expect(made.monthlyPrincipalAndInterest, l.id).toBeCloseTo(l.monthlyPrincipalAndInterest, 1)
      expect(made.totalMonthlyHousingPayment, l.id).toBeCloseTo(l.totalMonthlyHousingPayment, 1)
      expect(made.frontEndDti, l.id).toBeCloseTo(l.frontEndDti, 1)
      expect(made.backEndDti, l.id).toBeCloseTo(l.backEndDti, 1)
    }
  })

  it('leaves a figure empty when what it needs is not known, and never divides by zero', () => {
    const none = derivedFigures({
      loanAmount: 100000,
      propertyValue: null,
      existingLienBalance: null,
      interestRatePercent: null,
      termMonths: null,
      monthlyEscrow: null,
      existingMortgagePayment: null,
      combinedMonthlyIncome: null,
      monthlyDebtObligations: null,
      downPayment: null,
      purchasePrice: null,
    })
    expect(Object.values(none).every((v) => v === null)).toBe(true)
    const zero = derivedFigures({
      loanAmount: 120000,
      propertyValue: 0,
      existingLienBalance: 0,
      interestRatePercent: 0,
      termMonths: 120,
      monthlyEscrow: null,
      existingMortgagePayment: null,
      combinedMonthlyIncome: 0,
      monthlyDebtObligations: 500,
      downPayment: 10,
      purchasePrice: 0,
    })
    expect(zero).toMatchObject({
      ltv: null,
      cltv: null,
      monthlyPrincipalAndInterest: 1000,
      totalMonthlyHousingPayment: 1000,
      frontEndDti: null,
      backEndDti: null,
      downPaymentPercent: null,
    })
  })
})

describe('the form', () => {
  it('opens with what every sample loan file holds, and that is valid', () => {
    for (const l of mortgageLoans) expect(messages(editLoanDefaults(l)), l.id).toEqual([])
  })

  it('saving it untouched changes nothing, for every sample loan file', () => {
    for (const l of mortgageLoans) expect(changesOf(l.id, {}).list, l.id).toEqual([])
  })

  it('opens empty, not with "null", for a file that has nothing yet', () => {
    const bare = {
      ...loan('loan_004'),
      subjectPropertyAddress: null,
      propertyValue: null,
      interestRatePercent: null,
      termMonths: null,
      occupancy: null,
      propertyType: null,
      rateType: null,
      loanProgram: null,
      processorId: null,
      qualifyingCreditScore: null,
      expectedClosingDate: null,
    } as unknown as MortgageLoan
    const defaults = editLoanDefaults(bare)
    expect(defaults).toMatchObject({
      street: '',
      state: '',
      propertyValue: '',
      interestRatePercent: '',
      termMonths: '',
      qualifyingCreditScore: '',
      expectedClosingDate: '',
      occupancy: NONE,
      propertyType: NONE,
      rateType: NONE,
      loanProgram: NONE,
      processorId: NONE,
    })
    expect(JSON.stringify(defaults)).not.toMatch(/null|undefined/)
    expect(messages(defaults)).toEqual([])
  })

  it.each([
    [{ loanAmount: '' }, 'Enter the loan amount in dollars'],
    [{ loanAmount: '0' }, 'Enter the loan amount, more than zero'],
    [{ loanAmount: '-5' }, 'Enter the loan amount in dollars'],
    [{ loanAmount: '12abc' }, 'Enter the loan amount in dollars'],
    [{ interestRatePercent: '26' }, 'Use a rate between 0 and 25, such as 6.75'],
    [{ interestRatePercent: 'x' }, 'Use a rate between 0 and 25, such as 6.75'],
    [{ termMonths: '6' }, 'Use a term between 12 and 480 months'],
    [{ termMonths: '481' }, 'Use a term between 12 and 480 months'],
    [{ qualifyingCreditScore: '299' }, 'Use a score between 300 and 850'],
    [{ qualifyingCreditScore: '851' }, 'Use a score between 300 and 850'],
    [{ state: 'Colorado' }, 'Use the two letters of the state, such as CO'],
    [{ zip: '8040' }, 'Use the five digits of the ZIP code'],
    [{ propertyValue: '1,000' }, 'Use dollars, such as 2500 or 2500.50'],
    [{ expectedClosingDate: '12/15/2026' }, 'Use a date such as 2026-12-15'],
    [{ loanOfficerId: '' }, 'Choose the loan officer'],
    [{ loanType: 'CONVENTIONAL' as const }, 'A HELOC is a HELOC loan'],
    [{ zip: '' }, 'Give the street, city, state and ZIP code, or leave all four empty'],
    [{ purchasePrice: '500000', downPayment: '500000' }, 'The down payment is less than the purchase price'],
  ])('refuses %o', (patch, message) => {
    expect(messages({ ...editLoanDefaults(loan('loan_004')), ...patch })).toContain(message)
  })

  it('takes the boundary values', () => {
    expect(
      messages({
        ...editLoanDefaults(loan('loan_004')),
        interestRatePercent: '0',
        termMonths: '12',
        qualifyingCreditScore: '300',
      }),
    ).toEqual([])
    expect(
      messages({
        ...editLoanDefaults(loan('loan_004')),
        interestRatePercent: '25',
        termMonths: '480',
        qualifyingCreditScore: '850',
      }),
    ).toEqual([])
  })

  it('lets the whole address be taken off', () => {
    const { changes } = changesOf('loan_004', { street: '', city: '', state: '', zip: '' })
    expect(changes.subjectPropertyAddress).toBeNull()
  })
})

describe('what an edit changes', () => {
  it('changes only the fields that differ, and works the figures out again', () => {
    const { changes, list } = changesOf('loan_004', { loanAmount: '100000', interestRatePercent: '7' })
    expect(list.map((c) => c.field).sort()).toEqual(
      [
        'backEndDti',
        'cltv',
        'frontEndDti',
        'interestRatePercent',
        'loanAmount',
        'ltv',
        'monthlyPrincipalAndInterest',
        'totalMonthlyHousingPayment',
      ].sort(),
    )
    expect(changes).toMatchObject({ loanAmount: 100000, interestRatePercent: 7, ltv: 16.39, cltv: 67.54 })
    expect(changes.updatedAt).toBe(NOW)
    expect(list.find((c) => c.field === 'loanAmount')).toEqual({
      field: 'loanAmount',
      oldValue: 80000,
      newValue: 100000,
    })
    // nothing about who the file belongs to
    for (const key of ['id', 'tenantId', 'leadId', 'loanNumber', 'primaryBorrowerId'])
      expect(changes).not.toHaveProperty(key)
  })

  it('moves the step of the file with its status', () => {
    const { changes } = changesOf('loan_004', { status: 'UNDERWRITING' })
    expect(changes).toMatchObject({
      status: 'UNDERWRITING',
      currentMilestone: 'UNDERWRITING_CLEAR_TO_CLOSE',
      milestoneNumber: 5,
    })
    expect(changes).not.toHaveProperty('closedAt')
  })

  it('stamps the day a file closes, is withdrawn or is denied, and keeps the step of a file that stops', () => {
    expect(changesOf('loan_004', { status: 'CLOSED' }).changes).toMatchObject({
      closedAt: NOW,
      milestoneNumber: 7,
    })
    const withdrawn = changesOf('loan_004', { status: 'WITHDRAWN' }).changes
    expect(withdrawn).toMatchObject({ status: 'WITHDRAWN', withdrawnAt: NOW })
    expect(withdrawn).not.toHaveProperty('milestoneNumber')
    expect(changesOf('loan_004', { status: 'DENIED' }).changes).toMatchObject({ deniedAt: NOW })
    const suspended = changesOf('loan_004', { status: 'SUSPENDED' }).changes
    expect(suspended).not.toHaveProperty('withdrawnAt')
    expect(suspended).not.toHaveProperty('milestoneNumber')
  })

  it('takes the stopping day off a file that moves again', () => {
    const stopped = mortgageLoans.find((l) => l.status === 'WITHDRAWN') as MortgageLoan
    const { changes } = changesOf(stopped.id, { status: 'PROCESSING' })
    expect(changes).toMatchObject({ status: 'PROCESSING', withdrawnAt: null })
  })

  it('sets a person or takes one off, and writes the state in capitals', () => {
    const { changes } = changesOf('loan_004', { processorId: 'user_014', state: 'ut' })
    expect(changes.processorId).toBe('user_014')
    expect(changes.subjectPropertyAddress).toMatchObject({ state: 'UT' })
    const first = loan('loan_001')
    if (first.processorId) expect(changesOf('loan_001', { processorId: NONE }).changes.processorId).toBeNull()
  })
})

describe('the merged records', () => {
  it('apply an edit to a sample loan file, and leave the others and the sample alone', () => {
    const created = {
      ...emptyCreated(),
      loanEdits: { loan_004: { loanAmount: 99000, status: 'PROCESSING' } },
    }
    const merged = mergeRecords(created)
    expect(merged.loans.find((l) => l.id === 'loan_004')).toMatchObject({
      loanAmount: 99000,
      status: 'PROCESSING',
      loanNumber: 'BP-2026-0004',
    })
    expect(merged.loans.find((l) => l.id === 'loan_001')).toBe(loan('loan_001'))
    expect(loan('loan_004').loanAmount).toBe(80000)
    expect(merged.loans).toHaveLength(mortgageLoans.length)
  })
})
