import type { Lender, LenderProduct } from '@/features/team-admin/partners/partner-types'

/** What the lender rules look at in a loan. */
export interface LoanFacts {
  loanType: string
  /** Purchase, refinance, HELOC: what the loan is for. */
  transactionType: string
  propertyType: string
  occupancy: string
  /** The state of the subject property. */
  state: string
  /** The qualifying score: the lowest of the borrowers. */
  creditScore: number
  ltv: number
  /** Combined loan to value: the figure a HELOC product is held to. */
  cltv: number
  /** Back-end debt to income, in percent. */
  dti: number
  loanAmount: number
}

/** The part of a loan file the rules need. */
export interface LoanForMatching {
  loanType: string
  loanPurpose: string
  propertyType: string
  occupancy: string
  subjectPropertyAddress: { state: string }
  qualifyingCreditScore: number
  ltv: number
  cltv: number
  backEndDti: number
  loanAmount: number
}

/**
 * Whether a loan file holds what the rules read. A file that was just made from a lead has no property, credit score, LTV or
 * DTI yet, so it cannot be matched until they are known.
 */
export function readyForMatching(loan: {
  [K in keyof LoanForMatching]?: LoanForMatching[K] | null
}): loan is LoanForMatching {
  return (
    Boolean(loan.loanType && loan.loanPurpose && loan.propertyType && loan.occupancy) &&
    Boolean(loan.subjectPropertyAddress?.state) &&
    [loan.qualifyingCreditScore, loan.ltv, loan.cltv, loan.backEndDti, loan.loanAmount].every(
      (n) => typeof n === 'number' && Number.isFinite(n),
    )
  )
}

export function loanFactsOf(loan: LoanForMatching): LoanFacts {
  return {
    loanType: loan.loanType,
    transactionType: loan.loanPurpose,
    propertyType: loan.propertyType,
    occupancy: loan.occupancy,
    state: loan.subjectPropertyAddress.state,
    creditScore: loan.qualifyingCreditScore,
    ltv: loan.ltv,
    cltv: loan.cltv,
    dti: loan.backEndDti,
    loanAmount: loan.loanAmount,
  }
}

export const RULE_CODES = [
  'LENDER_NOT_ACTIVE',
  'PRODUCT_NOT_ACTIVE',
  'LOAN_TYPE',
  'TRANSACTION_TYPE',
  'PROPERTY_TYPE',
  'OCCUPANCY',
  'STATE',
  'CREDIT_SCORE',
  'LTV',
  'DTI',
  'LOAN_AMOUNT',
] as const
export type RuleCode = (typeof RULE_CODES)[number]

export const RULE_LABEL: Record<RuleCode, string> = {
  LENDER_NOT_ACTIVE: 'Lender',
  PRODUCT_NOT_ACTIVE: 'Product',
  LOAN_TYPE: 'Loan type',
  TRANSACTION_TYPE: 'Transaction',
  PROPERTY_TYPE: 'Property type',
  OCCUPANCY: 'Occupancy',
  STATE: 'State',
  CREDIT_SCORE: 'Credit score',
  LTV: 'LTV',
  DTI: 'DTI',
  LOAN_AMOUNT: 'Loan amount',
}

/** One rule, whether the loan passes it, and in words what was compared. */
export interface RuleCheck {
  code: RuleCode
  passed: boolean
  detail: string
}

export interface ProductMatch {
  product: LenderProduct
  lender: Lender
  eligible: boolean
  checks: RuleCheck[]
  /** The rules the loan fails. */
  failed: RuleCheck[]
}

const words = (value: string) =>
  value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
const usd = (n: number) => `$${n.toLocaleString('en-US')}`
const list = (values: readonly string[]) => values.map(words).join(', ')

/** Whether the product is held to the combined loan to value instead of the plain one (a HELOC). */
const appliesToCltv = (product: LenderProduct) =>
  (product.eligibility as { ltvAppliesTo?: string }).ltvAppliesTo === 'CLTV'

/**
 * Every rule for one lender product against a loan. A product is eligible only when the lender and the product are active
 * and the loan type, transaction, property type, occupancy, state, credit score, LTV (CLTV for a HELOC), DTI and loan
 * amount all pass. Every rule is checked, not only the first that fails, so the reasons are all known.
 */
export function matchProduct(facts: LoanFacts, product: LenderProduct, lender: Lender): ProductMatch {
  const e = product.eligibility
  const cltv = appliesToCltv(product)
  const ltv = cltv ? facts.cltv : facts.ltv
  const checks: RuleCheck[] = [
    {
      code: 'LENDER_NOT_ACTIVE',
      passed: lender.status === 'ACTIVE',
      detail: lender.status === 'ACTIVE' ? 'Lender is active' : `Lender is ${words(lender.status)}`,
    },
    {
      code: 'PRODUCT_NOT_ACTIVE',
      passed: product.isActive,
      detail: product.isActive ? 'Product is on offer' : 'Product is switched off',
    },
    {
      code: 'LOAN_TYPE',
      passed: e.loanTypes.includes(facts.loanType),
      detail: `${words(facts.loanType)} (takes ${list(e.loanTypes)})`,
    },
    {
      code: 'TRANSACTION_TYPE',
      passed: e.transactionTypes.includes(facts.transactionType),
      detail: `${words(facts.transactionType)} (takes ${list(e.transactionTypes)})`,
    },
    {
      code: 'PROPERTY_TYPE',
      passed: e.propertyTypes.includes(facts.propertyType),
      detail: `${words(facts.propertyType)} (takes ${list(e.propertyTypes)})`,
    },
    {
      code: 'OCCUPANCY',
      passed: e.occupancyTypes.includes(facts.occupancy),
      detail: `${words(facts.occupancy)} (takes ${list(e.occupancyTypes)})`,
    },
    {
      code: 'STATE',
      passed: e.states.includes(facts.state),
      detail: `${facts.state} (lends in ${e.states.join(', ')})`,
    },
    {
      code: 'CREDIT_SCORE',
      passed: facts.creditScore >= e.minCreditScore,
      detail: `${facts.creditScore} (minimum ${e.minCreditScore})`,
    },
    {
      code: 'LTV',
      passed: ltv <= e.maxLtv,
      detail: `${cltv ? 'CLTV ' : ''}${ltv}% (maximum ${e.maxLtv}%)`,
    },
    { code: 'DTI', passed: facts.dti <= e.maxDti, detail: `${facts.dti}% (maximum ${e.maxDti}%)` },
    {
      code: 'LOAN_AMOUNT',
      passed: facts.loanAmount >= e.minLoanAmount && facts.loanAmount <= e.maxLoanAmount,
      detail: `${usd(facts.loanAmount)} (${usd(e.minLoanAmount)} to ${usd(e.maxLoanAmount)})`,
    },
  ]
  const failed = checks.filter((c) => !c.passed)
  return { product, lender, eligible: failed.length === 0, checks, failed }
}

/**
 * Every product of the organization's lenders against a loan: the eligible ones first, the lender the team rates highest
 * first among them, then by name; then the ones that fail, those that fail the fewest rules first. A product whose lender
 * is not in the list is left out.
 */
export function matchLenders(
  facts: LoanFacts,
  lenders: readonly Lender[],
  products: readonly LenderProduct[],
): ProductMatch[] {
  const byId = new Map(lenders.map((l) => [l.id, l]))
  const out: ProductMatch[] = []
  for (const product of products) {
    const lender = byId.get(product.lenderId)
    if (lender && lender.tenantId === product.tenantId) out.push(matchProduct(facts, product, lender))
  }
  return out.sort(
    (a, b) =>
      Number(b.eligible) - Number(a.eligible) ||
      (a.eligible ? b.lender.relationScore - a.lender.relationScore : a.failed.length - b.failed.length) ||
      a.lender.name.localeCompare(b.lender.name) ||
      a.product.name.localeCompare(b.product.name),
  )
}
