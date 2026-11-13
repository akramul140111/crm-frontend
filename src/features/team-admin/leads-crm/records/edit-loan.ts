import { z } from 'zod'
import { LOAN_PURPOSES, LOAN_TYPES } from '@/features/team-admin/leads-crm/records/create-records'
import type { MortgageLoan } from '@/mocks/modules/mortgage-crm'

/** The permission to change a loan file. */
export const UPDATE_LOAN_PERMISSION = 'mortgage_loan:update'

/** Every status a loan file can have, in the order a file moves through them, then the ways it stops. */
export const LOAN_STATUSES = [
  'PRE_QUALIFICATION',
  'PRE_APPROVED',
  'SCENARIO_ANALYSIS',
  'PROCESSING',
  'UNDERWRITING',
  'CONDITIONALLY_APPROVED',
  'CLEAR_TO_CLOSE',
  'CLOSED',
  'SUSPENDED',
  'WITHDRAWN',
  'DENIED',
] as const
export type LoanStatus = (typeof LOAN_STATUSES)[number]

/** The choices the sample's loan files use. */
export const LOAN_PROGRAMS = [
  'CONV_30_FIXED',
  'FHA_30_FIXED',
  'VA_30_FIXED',
  'HELOC_20_VARIABLE',
  'COMMERCIAL_25_BALLOON',
] as const
export const OCCUPANCIES = ['PRIMARY_RESIDENCE', 'INVESTMENT'] as const
export const LOAN_PROPERTY_TYPES = ['SINGLE_FAMILY', 'TOWNHOUSE', 'CONDO', 'MIXED_USE'] as const
export const RATE_TYPES = ['FIXED', 'VARIABLE'] as const

/** The value a select holds for "not set" or "nobody": a select cannot hold an empty value. */
export const NONE = 'NONE'

/**
 * The step of the file a status stands for, as the sample's loan files have it. A file that stops (suspended, withdrawn,
 * denied) keeps the step it had reached.
 */
export const MILESTONE_OF_STATUS: Partial<
  Record<LoanStatus, { currentMilestone: string; milestoneNumber: number }>
> = {
  PRE_QUALIFICATION: { currentMilestone: 'PRE_QUALIFICATION_PRE_APPROVAL', milestoneNumber: 2 },
  PRE_APPROVED: { currentMilestone: 'PRE_QUALIFICATION_PRE_APPROVAL', milestoneNumber: 2 },
  SCENARIO_ANALYSIS: { currentMilestone: 'LOAN_SELECTION_SCENARIO_ANALYSIS', milestoneNumber: 3 },
  PROCESSING: { currentMilestone: 'APPLICATION_PROCESSING', milestoneNumber: 4 },
  UNDERWRITING: { currentMilestone: 'UNDERWRITING_CLEAR_TO_CLOSE', milestoneNumber: 5 },
  CONDITIONALLY_APPROVED: { currentMilestone: 'UNDERWRITING_CLEAR_TO_CLOSE', milestoneNumber: 5 },
  CLEAR_TO_CLOSE: { currentMilestone: 'UNDERWRITING_CLEAR_TO_CLOSE', milestoneNumber: 5 },
  CLOSED: { currentMilestone: 'POST_CLOSING_RETENTION', milestoneNumber: 7 },
}

// --- The form ------------------------------------------------------------------------------------------------------------

const money = (what: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,9}(\.\d{1,2})?$/, `Enter the ${what} in dollars`)
    .refine((v) => Number(v) > 0, `Enter the ${what}, more than zero`)
const optionalMoney = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{1,9}(\.\d{1,2})?$/.test(v), 'Use dollars, such as 2500 or 2500.50')
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Use a date such as 2026-12-15')
const choice = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z.enum([...values, NONE] as [string, ...string[]], { message })

export const editLoanSchema = z
  .object({
    status: z.enum(LOAN_STATUSES, { message: 'Choose the status' }),
    loanOfficerId: z.string().min(1, 'Choose the loan officer'),
    processorId: z.string(),
    underwriterId: z.string(),
    loanPurpose: z.enum(LOAN_PURPOSES, { message: 'Choose the purpose' }),
    loanType: z.enum(LOAN_TYPES, { message: 'Choose the loan type' }),
    loanProgram: choice(LOAN_PROGRAMS, 'Choose the program'),
    loanAmount: money('loan amount'),
    interestRatePercent: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || (/^\d{1,2}(\.\d{1,3})?$/.test(v) && Number(v) <= 25),
        'Use a rate between 0 and 25, such as 6.75',
      ),
    rateType: choice(RATE_TYPES, 'Choose the rate type'),
    termMonths: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || (/^\d{1,3}$/.test(v) && Number(v) >= 12 && Number(v) <= 480),
        'Use a term between 12 and 480 months',
      ),
    occupancy: choice(OCCUPANCIES, 'Choose the occupancy'),
    propertyType: choice(LOAN_PROPERTY_TYPES, 'Choose the property type'),
    street: z.string().trim().max(120, 'Use at most 120 characters'),
    city: z.string().trim().max(80, 'Use at most 80 characters'),
    state: z
      .string()
      .trim()
      .refine((v) => v === '' || /^[A-Za-z]{2}$/.test(v), 'Use the two letters of the state, such as CO'),
    zip: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{5}$/.test(v), 'Use the five digits of the ZIP code'),
    propertyValue: optionalMoney,
    purchasePrice: optionalMoney,
    downPayment: optionalMoney,
    existingLienBalance: optionalMoney,
    combinedMonthlyIncome: optionalMoney,
    monthlyDebtObligations: optionalMoney,
    monthlyEscrow: optionalMoney,
    existingMortgagePayment: optionalMoney,
    qualifyingCreditScore: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || (/^\d{3}$/.test(v) && Number(v) >= 300 && Number(v) <= 850),
        'Use a score between 300 and 850',
      ),
    estimatedClosingCosts: optionalMoney,
    applicationDate: optionalDate,
    expectedClosingDate: optionalDate,
  })
  .superRefine((v, ctx) => {
    // The same rule as when a file is made: a HELOC is a HELOC loan, and the other way round.
    if ((v.loanPurpose === 'HELOC') !== (v.loanType === 'HELOC'))
      ctx.addIssue({ code: 'custom', path: ['loanType'], message: 'A HELOC is a HELOC loan' })
    const address = [v.street, v.city, v.state, v.zip]
    if (address.some((part) => part !== '') && address.some((part) => part === ''))
      ctx.addIssue({
        code: 'custom',
        path: ['street'],
        message: 'Give the street, city, state and ZIP code, or leave all four empty',
      })
    if (v.downPayment !== '' && v.purchasePrice !== '' && Number(v.downPayment) >= Number(v.purchasePrice))
      ctx.addIssue({
        code: 'custom',
        path: ['downPayment'],
        message: 'The down payment is less than the purchase price',
      })
  })
export type EditLoanInput = z.input<typeof editLoanSchema>
export type EditLoanValues = z.output<typeof editLoanSchema>

/** The fields of a loan file an edit can change, with the values it gives them. */
export type LoanChanges = Partial<Record<keyof MortgageLoan, unknown>>

const text = (n: number | string | null | undefined) => (n === null || n === undefined ? '' : String(n))
const pick = <T extends readonly string[]>(values: T, v: string | null | undefined) =>
  v && (values as readonly string[]).includes(v) ? v : NONE

/** The form filled with what the loan file holds now. A field the file has nothing for starts empty. */
export function editLoanDefaults(loan: MortgageLoan): EditLoanInput {
  const address = loan.subjectPropertyAddress as {
    street?: string
    city?: string
    state?: string
    zip?: string
  } | null
  return {
    status: (LOAN_STATUSES as readonly string[]).includes(loan.status)
      ? (loan.status as LoanStatus)
      : 'PRE_QUALIFICATION',
    loanOfficerId: loan.loanOfficerId ?? '',
    processorId: loan.processorId ?? NONE,
    underwriterId: loan.underwriterId ?? NONE,
    loanPurpose: loan.loanPurpose as EditLoanInput['loanPurpose'],
    loanType: loan.loanType as EditLoanInput['loanType'],
    loanProgram: pick(LOAN_PROGRAMS, loan.loanProgram),
    loanAmount: text(loan.loanAmount),
    interestRatePercent: text(loan.interestRatePercent),
    rateType: pick(RATE_TYPES, loan.rateType),
    termMonths: text(loan.termMonths),
    occupancy: pick(OCCUPANCIES, loan.occupancy),
    propertyType: pick(LOAN_PROPERTY_TYPES, loan.propertyType),
    street: address?.street ?? '',
    city: address?.city ?? '',
    state: address?.state ?? '',
    zip: address?.zip ?? '',
    propertyValue: text(loan.propertyValue),
    purchasePrice: text(loan.purchasePrice),
    downPayment: text(loan.downPayment),
    existingLienBalance: text(loan.existingLienBalance),
    combinedMonthlyIncome: text(loan.combinedMonthlyIncome),
    monthlyDebtObligations: text(loan.monthlyDebtObligations),
    monthlyEscrow: text(loan.monthlyEscrow),
    existingMortgagePayment: text(loan.existingMortgagePayment),
    qualifyingCreditScore: text(loan.qualifyingCreditScore),
    estimatedClosingCosts: text(loan.estimatedClosingCosts),
    applicationDate: loan.applicationDate ?? '',
    expectedClosingDate: loan.expectedClosingDate ?? '',
  }
}

const num = (v: string): number | null => (v === '' ? null : Number(v))
const orNull = (v: string): string | null => (v === '' || v === NONE ? null : v)
const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * The figures that follow from the others, worked out the way the sample's loan files have them: loan to value, the
 * monthly payment of principal and interest, the whole housing payment and the two debt-to-income ratios. A figure whose
 * inputs are not all known is left empty, never guessed.
 */
export function derivedFigures(input: {
  loanAmount: number
  propertyValue: number | null
  existingLienBalance: number | null
  interestRatePercent: number | null
  termMonths: number | null
  monthlyEscrow: number | null
  existingMortgagePayment: number | null
  combinedMonthlyIncome: number | null
  monthlyDebtObligations: number | null
  downPayment: number | null
  purchasePrice: number | null
}) {
  const { loanAmount, propertyValue, interestRatePercent: rate, termMonths: term } = input
  const hasValue = propertyValue !== null && propertyValue > 0
  const monthlyRate = rate === null ? null : rate / 1200
  const principalAndInterest =
    monthlyRate === null || term === null
      ? null
      : round2(
          monthlyRate === 0
            ? loanAmount / term
            : (loanAmount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -term)),
        )
  const housing =
    principalAndInterest === null
      ? null
      : round2(principalAndInterest + (input.monthlyEscrow ?? 0) + (input.existingMortgagePayment ?? 0))
  const income = input.combinedMonthlyIncome
  const hasIncome = income !== null && income > 0
  return {
    ltv: hasValue ? round2((loanAmount / propertyValue) * 100) : null,
    cltv: hasValue ? round2(((loanAmount + (input.existingLienBalance ?? 0)) / propertyValue) * 100) : null,
    monthlyPrincipalAndInterest: principalAndInterest,
    totalMonthlyHousingPayment: housing,
    frontEndDti: housing !== null && hasIncome ? round2((housing / income) * 100) : null,
    backEndDti:
      housing !== null && hasIncome
        ? round2(((housing + (input.monthlyDebtObligations ?? 0)) / income) * 100)
        : null,
    downPaymentPercent:
      input.downPayment !== null && input.purchasePrice !== null && input.purchasePrice > 0
        ? round2((input.downPayment / input.purchasePrice) * 100)
        : null,
  }
}

/** One field an edit changed, for the audit log. */
export interface LoanFieldChange {
  field: string
  oldValue: unknown
  newValue: unknown
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * What an edit changes on a loan file: the fields of the form, the figures that follow from them, and what a new status
 * brings with it (the step of the file, and the day it closed, was withdrawn or was denied). Only fields whose value is
 * different are returned, so saving the form untouched changes nothing.
 */
export function buildLoanChanges(
  loan: MortgageLoan,
  values: EditLoanValues,
  nowIso: string,
): { changes: LoanChanges; list: LoanFieldChange[] } {
  const loanAmount = Number(values.loanAmount)
  const figures = {
    propertyValue: num(values.propertyValue),
    purchasePrice: num(values.purchasePrice),
    downPayment: num(values.downPayment),
    existingLienBalance: num(values.existingLienBalance),
    combinedMonthlyIncome: num(values.combinedMonthlyIncome),
    monthlyDebtObligations: num(values.monthlyDebtObligations),
    monthlyEscrow: num(values.monthlyEscrow),
    existingMortgagePayment: num(values.existingMortgagePayment),
    interestRatePercent: num(values.interestRatePercent),
    termMonths: num(values.termMonths),
  }
  const hasAddress = values.street !== ''
  const next: LoanChanges = {
    status: values.status,
    loanOfficerId: values.loanOfficerId,
    processorId: orNull(values.processorId),
    underwriterId: orNull(values.underwriterId),
    loanPurpose: values.loanPurpose,
    loanType: values.loanType,
    loanProgram: orNull(values.loanProgram),
    loanAmount,
    rateType: orNull(values.rateType),
    occupancy: orNull(values.occupancy),
    propertyType: orNull(values.propertyType),
    subjectPropertyAddress: hasAddress
      ? { street: values.street, city: values.city, state: values.state.toUpperCase(), zip: values.zip }
      : null,
    ...figures,
    qualifyingCreditScore: num(values.qualifyingCreditScore),
    estimatedClosingCosts: num(values.estimatedClosingCosts),
    applicationDate: orNull(values.applicationDate),
    expectedClosingDate: orNull(values.expectedClosingDate),
    ...derivedFigures({ loanAmount, ...figures }),
  }

  if (values.status !== loan.status) {
    Object.assign(next, MILESTONE_OF_STATUS[values.status] ?? {})
    // The day a file closed or stopped is the day it was marked so; a file that moves again loses that day.
    next.closedAt = values.status === 'CLOSED' ? nowIso : null
    next.withdrawnAt = values.status === 'WITHDRAWN' ? nowIso : null
    next.deniedAt = values.status === 'DENIED' ? nowIso : null
  }

  const changes: LoanChanges = {}
  const list: LoanFieldChange[] = []
  const current = loan as unknown as Record<string, unknown>
  for (const [field, value] of Object.entries(next)) {
    if (same(current[field], value)) continue
    changes[field as keyof MortgageLoan] = value
    list.push({ field, oldValue: current[field] ?? null, newValue: value })
  }
  if (list.length > 0) changes.updatedAt = nowIso
  return { changes, list }
}
