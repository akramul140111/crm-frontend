// Modules 06 (mortgage CRM), 07 (loan processing), 08 (underwriting), 09 (lender management)
import {
  table,
  all,
  at,
  addDays,
  addMinutes,
  addHours,
  r2,
  pct,
  pmt,
  mail,
  phone,
  fileUrl,
  daysBetween,
  SNAPSHOT,
  dateOf,
} from '../lib/ctx.mjs'
import { task, audit, aiLog, notify } from '../lib/collectors.mjs'
import { LOANS, LO_COMP_PERCENT, TRANSACTIONS, PROPERTIES } from './scenario.mjs'

export const MILESTONES = [
  'LEAD_INTAKE',
  'PRE_QUALIFICATION_PRE_APPROVAL',
  'LOAN_SELECTION_SCENARIO_ANALYSIS',
  'APPLICATION_PROCESSING',
  'UNDERWRITING_CLEAR_TO_CLOSE',
  'CLOSING_FUNDING',
  'POST_CLOSING_RETENTION',
]
const MILESTONE_NAMES = [
  'Lead Intake',
  'Pre-Qualification / Pre-Approval',
  'Loan Selection & Scenario Analysis',
  'Application & Processing',
  'Underwriting & Clear to Close',
  'Closing & Funding',
  'Post-Closing & Retention',
]
const THRESHOLDS = {
  CONVENTIONAL: { dti: 45, ltv: 97 },
  FHA: { dti: 50, ltv: 96.5 },
  VA: { dti: 41, ltv: 100 },
  HELOC: { dti: 43, ltv: 85 },
  COMMERCIAL: { dti: 50, ltv: 75 },
}

// lenders: id, tenant, name, type, status, states, relationScore
const LENDERS = [
  [
    'lender_001',
    'tenant_001',
    'Evergreen Wholesale Lending',
    'WHOLESALE',
    'ACTIVE',
    ['CO', 'TX', 'GA', 'AZ'],
    88,
  ],
  ['lender_002', 'tenant_001', 'Meridian Home Funding', 'WHOLESALE', 'ACTIVE', ['CO', 'TX'], 82],
  [
    'lender_003',
    'tenant_001',
    'Atlas Capital Mortgage',
    'CORRESPONDENT',
    'ACTIVE',
    ['CO', 'TX', 'GA', 'AZ', 'IL'],
    91,
  ],
  ['lender_004', 'tenant_001', 'Bayside FHA Partners', 'WHOLESALE', 'ACTIVE', ['GA', 'FL', 'CO', 'TX'], 76],
  [
    'lender_005',
    'tenant_001',
    'Northgate Commercial Capital',
    'COMMERCIAL',
    'ACTIVE',
    ['CO', 'TX', 'AZ'],
    69,
  ],
  ['lender_006', 'tenant_001', 'Cobalt Non-QM Lending', 'NON_QM', 'ON_HOLD', ['CO', 'TX', 'GA', 'AZ'], 54],
  ['lender_007', 'tenant_004', 'Lakefront Wholesale', 'WHOLESALE', 'ACTIVE', ['IL', 'WI'], 84],
  ['lender_008', 'tenant_004', 'Prairie Mortgage Investors', 'CORRESPONDENT', 'ACTIVE', ['IL'], 72],
  ['lender_009', 'tenant_004', 'Evergreen Wholesale Lending', 'WHOLESALE', 'ACTIVE', ['IL', 'IN'], 86],
  ['lender_010', 'tenant_006', 'Sunset Correspondent Lending', 'CORRESPONDENT', 'ACTIVE', ['AZ'], 80],
  ['lender_011', 'tenant_006', 'Harborline Wholesale', 'WHOLESALE', 'ACTIVE', ['AZ', 'NV'], 74],
]
const SFH3 = ['SINGLE_FAMILY', 'CONDO', 'TOWNHOUSE']
// product: id, lender, name, program, loanTypes, transactionTypes, propertyTypes, occupancy, states, minCredit, maxLtv, maxDti, minLoan, maxLoan
const PRODUCTS = [
  [
    'lender_product_001',
    'lender_001',
    'Conventional 30 Fixed',
    'CONV_30_FIXED',
    ['CONVENTIONAL'],
    ['PURCHASE', 'REFINANCE'],
    SFH3,
    ['PRIMARY_RESIDENCE', 'SECOND_HOME', 'INVESTMENT'],
    ['CO', 'TX', 'GA', 'AZ'],
    680,
    97,
    45,
    50000,
    806500,
  ],
  [
    'lender_product_002',
    'lender_001',
    'FHA 30 Fixed',
    'FHA_30_FIXED',
    ['FHA'],
    ['PURCHASE', 'REFINANCE'],
    SFH3,
    ['PRIMARY_RESIDENCE'],
    ['CO', 'TX', 'GA'],
    600,
    96.5,
    50,
    50000,
    524225,
  ],
  [
    'lender_product_003',
    'lender_002',
    'Conventional Prime',
    'CONV_30_FIXED',
    ['CONVENTIONAL'],
    ['PURCHASE', 'REFINANCE'],
    ['SINGLE_FAMILY', 'TOWNHOUSE'],
    ['PRIMARY_RESIDENCE', 'SECOND_HOME'],
    ['CO', 'TX'],
    720,
    95,
    43,
    100000,
    806500,
  ],
  [
    'lender_product_004',
    'lender_002',
    'HELOC Flex',
    'HELOC_20_VARIABLE',
    ['HELOC'],
    ['HELOC'],
    ['SINGLE_FAMILY', 'TOWNHOUSE'],
    ['PRIMARY_RESIDENCE'],
    ['CO', 'TX'],
    700,
    85,
    43,
    25000,
    250000,
  ],
  [
    'lender_product_005',
    'lender_003',
    'Conventional 30 Fixed',
    'CONV_30_FIXED',
    ['CONVENTIONAL'],
    ['PURCHASE', 'REFINANCE', 'CASH_OUT_REFINANCE'],
    [...SFH3, 'MULTI_FAMILY'],
    ['PRIMARY_RESIDENCE', 'SECOND_HOME', 'INVESTMENT'],
    ['CO', 'TX', 'GA', 'AZ', 'IL'],
    660,
    95,
    50,
    75000,
    806500,
  ],
  [
    'lender_product_006',
    'lender_003',
    'Jumbo 30 Fixed',
    'JUMBO_30_FIXED',
    ['JUMBO'],
    ['PURCHASE', 'REFINANCE'],
    ['SINGLE_FAMILY'],
    ['PRIMARY_RESIDENCE', 'SECOND_HOME'],
    ['CO', 'TX', 'GA', 'AZ', 'IL'],
    740,
    80,
    43,
    806501,
    3000000,
  ],
  [
    'lender_product_007',
    'lender_004',
    'FHA Standard',
    'FHA_30_FIXED',
    ['FHA'],
    ['PURCHASE', 'REFINANCE'],
    [...SFH3, 'MULTI_FAMILY'],
    ['PRIMARY_RESIDENCE'],
    ['GA', 'FL', 'CO', 'TX'],
    580,
    96.5,
    55,
    50000,
    524225,
  ],
  [
    'lender_product_008',
    'lender_004',
    'VA 30 Fixed',
    'VA_30_FIXED',
    ['VA'],
    ['PURCHASE', 'REFINANCE'],
    SFH3,
    ['PRIMARY_RESIDENCE'],
    ['GA', 'CO', 'TX'],
    600,
    100,
    60,
    50000,
    1500000,
  ],
  [
    'lender_product_009',
    'lender_005',
    'Commercial Mixed-Use 25',
    'COMMERCIAL_25_BALLOON',
    ['COMMERCIAL'],
    ['PURCHASE', 'REFINANCE'],
    ['MIXED_USE', 'MULTI_FAMILY'],
    ['INVESTMENT'],
    ['CO', 'TX', 'AZ'],
    680,
    75,
    50,
    250000,
    5000000,
  ],
  [
    'lender_product_010',
    'lender_006',
    'Bank Statement Non-QM',
    'NON_QM_BANK_STATEMENT',
    ['CONVENTIONAL', 'NON_QM'],
    ['PURCHASE', 'REFINANCE'],
    ['SINGLE_FAMILY', 'CONDO'],
    ['PRIMARY_RESIDENCE', 'INVESTMENT'],
    ['CO', 'TX', 'GA', 'AZ'],
    640,
    90,
    55,
    100000,
    2000000,
  ],
  [
    'lender_product_011',
    'lender_007',
    'Conventional 30 Fixed',
    'CONV_30_FIXED',
    ['CONVENTIONAL'],
    ['PURCHASE', 'REFINANCE'],
    ['SINGLE_FAMILY', 'CONDO'],
    ['PRIMARY_RESIDENCE'],
    ['IL', 'WI'],
    680,
    97,
    45,
    50000,
    806500,
  ],
  [
    'lender_product_012',
    'lender_007',
    'FHA 30 Fixed',
    'FHA_30_FIXED',
    ['FHA'],
    ['PURCHASE'],
    ['SINGLE_FAMILY', 'CONDO'],
    ['PRIMARY_RESIDENCE'],
    ['IL', 'WI'],
    580,
    96.5,
    55,
    50000,
    524225,
  ],
  [
    'lender_product_013',
    'lender_008',
    'Conventional Elite',
    'CONV_30_FIXED',
    ['CONVENTIONAL'],
    ['PURCHASE', 'REFINANCE'],
    ['SINGLE_FAMILY'],
    ['PRIMARY_RESIDENCE', 'SECOND_HOME'],
    ['IL'],
    740,
    90,
    43,
    100000,
    806500,
  ],
  [
    'lender_product_014',
    'lender_009',
    'Conventional 30 Fixed',
    'CONV_30_FIXED',
    ['CONVENTIONAL'],
    ['PURCHASE', 'REFINANCE'],
    ['SINGLE_FAMILY', 'CONDO', 'TOWNHOUSE'],
    ['PRIMARY_RESIDENCE', 'SECOND_HOME'],
    ['IL', 'IN'],
    700,
    95,
    45,
    50000,
    806500,
  ],
  [
    'lender_product_015',
    'lender_009',
    'FHA 30 Fixed',
    'FHA_30_FIXED',
    ['FHA'],
    ['PURCHASE'],
    ['SINGLE_FAMILY', 'CONDO'],
    ['PRIMARY_RESIDENCE'],
    ['IL', 'IN'],
    620,
    96.5,
    50,
    50000,
    524225,
  ],
  [
    'lender_product_016',
    'lender_010',
    'Conventional 30 Fixed',
    'CONV_30_FIXED',
    ['CONVENTIONAL'],
    ['PURCHASE', 'REFINANCE'],
    SFH3,
    ['PRIMARY_RESIDENCE', 'SECOND_HOME'],
    ['AZ'],
    680,
    95,
    45,
    50000,
    806500,
  ],
  [
    'lender_product_017',
    'lender_011',
    'Conventional Select',
    'CONV_30_FIXED',
    ['CONVENTIONAL', 'FHA'],
    ['PURCHASE'],
    ['SINGLE_FAMILY'],
    ['PRIMARY_RESIDENCE'],
    ['AZ', 'NV'],
    700,
    80,
    40,
    75000,
    806500,
  ],
]

/** Evaluate a loan against a lender product's eligibility rules (documented in DATA_RELATIONSHIPS.md). */
export function evaluate(loan, p) {
  const failed = []
  if (!p[4].includes(loan.loanType)) failed.push('LOAN_TYPE')
  const tx = loan.loanPurpose === 'HELOC' ? 'HELOC' : loan.loanPurpose
  if (!p[5].includes(tx)) failed.push('TRANSACTION_TYPE')
  if (!p[6].includes(loan.propertyType)) failed.push('PROPERTY_TYPE')
  if (!p[7].includes(loan.occupancy)) failed.push('OCCUPANCY')
  if (!p[8].includes(loan.subjectPropertyAddress.state)) failed.push('STATE')
  if (loan.qualifyingCreditScore < p[9]) failed.push('CREDIT_SCORE')
  if ((loan.loanType === 'HELOC' ? loan.cltv : loan.ltv) > p[10]) failed.push('LTV')
  if (loan.backEndDti > p[11]) failed.push('DTI')
  if (loan.loanAmount < p[12] || loan.loanAmount > p[13]) failed.push('LOAN_AMOUNT')
  return failed
}

export function run() {
  const leads = all('Lead')
  const contacts = all('Contact')
  const L = (id) => leads.find((l) => l.id === id)
  const users = all('User')
  const teamOf = (uid) => users.find((u) => u.id === uid).primaryTeamId

  // ---------------- borrowers ----------------
  const borrowers = []
  const coBorrowers = []
  let bn = 0
  let cbn = 0
  for (const ln of LOANS) {
    const lead = L(ln.lead)
    const [inc, debts, credit, employer] = ln.b[0]
    bn++
    const bid = `borrower_${String(bn).padStart(3, '0')}`
    ln.borrowerId = bid
    const c = contacts.find((x) => x.id === lead.contactId)
    borrowers.push({
      id: bid,
      tenantId: ln.t,
      loanId: ln.id,
      contactId: c.id,
      fullName: c.fullName,
      borrowerType: 'PRIMARY',
      employmentType:
        ln.loanType === 'COMMERCIAL'
          ? 'SELF_EMPLOYED'
          : employer?.includes('Retired')
            ? 'RETIRED'
            : 'W2_EMPLOYED',
      employerName: employer,
      monthlyIncome: inc,
      monthlyDebts: debts,
      creditScore: credit,
      creditScoreSource: 'MOCK_TRI_MERGE',
      isFirstTimeBuyer: ['loan_001', 'loan_003', 'loan_013'].includes(ln.id),
      isVeteran: ln.loanType === 'VA',
      createdAt: at(ln.created, '14:00'),
    })
    ln.coIds = []
    ln.b.slice(1).forEach(([ci, cd, cc, ce], k) => {
      cbn++
      const cid = `co_borrower_${String(cbn).padStart(3, '0')}`
      ln.coIds.push(cid)
      const contactId = lead.coContactIds[k]
      const cc2 = contacts.find((x) => x.id === contactId)
      coBorrowers.push({
        id: cid,
        tenantId: ln.t,
        loanId: ln.id,
        primaryBorrowerId: bid,
        contactId,
        fullName: cc2.fullName,
        relationshipToPrimary: cc2.relationshipToPrimary,
        isOccupyingCoBorrower: cc2.relationshipToPrimary !== 'PARENT',
        employmentType: ci === 0 ? 'NOT_EMPLOYED' : ce?.includes('Retired') ? 'RETIRED' : 'W2_EMPLOYED',
        employerName: ce,
        monthlyIncome: ci,
        monthlyDebts: cd,
        creditScore: cc,
        isOnTitle: true,
        portalSeat: k + 2,
        createdAt: at(ln.created, '14:30'),
      })
    })
  }

  // ---------------- loans ----------------
  const loans = LOANS.map((ln, i) => {
    const lead = L(ln.lead)
    const incomes = ln.b.reduce((s, b) => s + b[0], 0)
    const debts = ln.b.reduce((s, b) => s + b[1], 0)
    const minCredit = Math.min(...ln.b.map((b) => b[2]))
    const pi = pmt(ln.amount, ln.rate, ln.term)
    const housing = r2(pi + ln.escrow + (ln.existingPmt || 0))
    const purchase = ln.purpose === 'PURCHASE'
    const down = purchase ? ln.value - ln.amount : null
    const tx = TRANSACTIONS.find((t) => t[13] && L(t[13]).contactId === lead.contactId && t[1] === ln.t)
    const pr = ln.property ? PROPERTIES.find((p) => p[0] === ln.property) : null
    const addr = pr
      ? { street: pr[2], city: pr[3], state: pr[4], zip: pr[5] }
      : { street: ln.addr[0], city: ln.addr[1], state: ln.addr[2], zip: ln.addr[3] }
    return {
      id: ln.id,
      tenantId: ln.t,
      leadId: ln.lead,
      contactId: lead.contactId,
      primaryBorrowerId: ln.borrowerId,
      coBorrowerIds: ln.coIds,
      loanNumber: `${ln.t === 'tenant_001' ? 'BP' : ln.t === 'tenant_003' ? 'RB' : ln.t === 'tenant_004' ? 'LS' : 'PM'}-2026-${String(i + 1).padStart(4, '0')}`,
      losSystem:
        ln.t === 'tenant_003'
          ? 'ENCOMPASS'
          : ln.t === 'tenant_001'
            ? 'ARIVE'
            : ln.t === 'tenant_004'
              ? 'LENDINGPAD'
              : null,
      losLoanNumber:
        ['tenant_001', 'tenant_003', 'tenant_004'].includes(ln.t) && ln.milestone >= 4
          ? `LOS-MOCK-${70100 + i}`
          : null,
      loanOfficerId: ln.lo,
      processorId: ln.proc || null,
      underwriterId: ln.uw || null,
      teamId: teamOf(ln.lo),
      referralPartnerId: lead.referralPartnerId,
      pipelineId: lead.pipelineId,
      pipelineStageId: lead.stageId,
      currentMilestone: MILESTONES[ln.milestone - 1],
      milestoneNumber: ln.milestone,
      status: ln.status,
      loanPurpose: ln.purpose,
      loanType: ln.loanType,
      loanProgram: ln.program,
      occupancy: ln.occ,
      propertyType: ln.ptype,
      propertyId: ln.property || null,
      transactionId: tx ? tx[0] : null,
      subjectPropertyAddress: addr,
      propertyValue: ln.value,
      purchasePrice: purchase ? ln.value : null,
      downPayment: down,
      downPaymentPercent: purchase ? pct(down, ln.value) : null,
      loanAmount: ln.amount,
      existingLienBalance: ln.existingLien || 0,
      ltv: pct(ln.amount, ln.value),
      cltv: pct(ln.amount + (ln.existingLien || 0), ln.value),
      interestRatePercent: ln.rate,
      rateType: ln.loanType === 'HELOC' ? 'VARIABLE' : 'FIXED',
      rateIsIllustrativeOnly: true,
      termMonths: ln.term,
      monthlyPrincipalAndInterest: pi,
      monthlyEscrow: ln.escrow,
      existingMortgagePayment: ln.existingPmt || 0,
      totalMonthlyHousingPayment: housing,
      combinedMonthlyIncome: incomes,
      monthlyDebtObligations: debts,
      frontEndDti: pct(housing, incomes),
      backEndDti: pct(housing + debts, incomes),
      qualifyingCreditScore: minCredit,
      estimatedClosingCosts: ln.closingCosts,
      estimatedCashToClose: purchase ? down + ln.closingCosts : ln.closingCosts,
      assignedLenderId: ln.lender,
      assignedLenderProductId: null,
      applicationDate: ln.milestone >= 4 ? ln.created : null,
      expectedClosingDate: ln.closing,
      closedAt: ln.closedAt ? at(ln.closedAt, '20:00') : null,
      fundedAt: ln.closedAt ? at(addDays(ln.closedAt, ln.loanType === 'VA' ? 0 : 1), '18:00') : null,
      withdrawnAt: ln.withdrawnAt ? at(ln.withdrawnAt, '16:00') : null,
      deniedAt: ln.deniedAt ? at(ln.deniedAt, '19:00') : null,
      estimatedRevenue: r2((ln.amount * LO_COMP_PERCENT) / 100),
      compensationBasis: `${LO_COMP_PERCENT}% of loan amount (assumption)`,
      createdAt: at(ln.created, '14:00'),
      updatedAt: null,
    }
  })
  // the HELOC loan has subject property address; loan_012 uses property record address (hybrid tenant)

  // ---------------- lenders ----------------
  table(
    {
      path: '09-lender-management/lenders.json',
      module: 'Lender Management',
      entity: 'Lender',
      description:
        'Lender profiles per tenant (wholesale, correspondent, commercial, non-QM) with licensing/geographic coverage and relation score.',
      fk: { tenantId: 'Tenant^', updatedByUserId: 'User' },
      enums: {
        lenderType: ['WHOLESALE', 'CORRESPONDENT', 'DIRECT', 'COMMERCIAL', 'NON_QM'],
        status: ['ACTIVE', 'INACTIVE', 'ON_HOLD'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['5.2 Mortgage CRM - Lender Profile', '5.2 Configurable Lender Profiles'],
    },
    LENDERS.map(([id, tenantId, name, lenderType, status, states, score], i) => ({
      id,
      tenantId,
      name,
      lenderType,
      status,
      licensedStates: states,
      nmlsId: `MOCK-NMLS-${10010 + i}`,
      website: `https://${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`,
      relationScore: score,
      businessRequirements: { brokerCompPlan: 'LENDER_PAID', minUnitsPerQuarter: i % 2 ? 3 : 0 },
      notes:
        status === 'ON_HOLD' ? 'Submissions paused while compensation agreement is renewed (mock).' : null,
      updatedByUserId: ['tenant_001', 'tenant_004', 'tenant_006'].includes(tenantId)
        ? { tenant_001: 'user_010', tenant_004: 'user_040', tenant_006: 'user_060' }[tenantId]
        : 'user_001',
      createdAt: at(addDays('2025-11-01', i * 10), '15:00'),
    })),
  )
  table(
    {
      path: '09-lender-management/lender-products.json',
      module: 'Lender Management',
      entity: 'LenderProduct',
      description:
        'Lender products with configurable eligibility rules used by the Lender Matching Engine (credit score, LTV, DTI, loan amount, loan/property/transaction type, occupancy, state).',
      fk: { lenderId: 'Lender^', tenantId: 'Tenant' },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['5.2 Lender Matching Engine - Advanced Filtering'],
      notes:
        'No rate sheets are stored: the PDF prohibits AI rate quoting; rates on loans are illustrative only.',
    },
    PRODUCTS.map(
      ([
        id,
        lenderId,
        name,
        program,
        loanTypes,
        transactionTypes,
        propertyTypes,
        occupancy,
        states,
        minCreditScore,
        maxLtv,
        maxDti,
        minLoanAmount,
        maxLoanAmount,
      ]) => ({
        id,
        lenderId,
        tenantId: LENDERS.find((l) => l[0] === lenderId)[1],
        name,
        loanProgram: program,
        eligibility: {
          loanTypes,
          transactionTypes,
          propertyTypes,
          occupancyTypes: occupancy,
          states,
          minCreditScore,
          maxLtv,
          maxDti,
          minLoanAmount,
          maxLoanAmount,
          ltvAppliesTo: loanTypes.includes('HELOC') ? 'CLTV' : 'LTV',
        },
        isActive: true,
      }),
    ),
  )

  // matching
  const matches = []
  for (const loan of loans) {
    const tLenders = LENDERS.filter((l) => l[1] === loan.tenantId)
    if (!tLenders.length) continue
    const ranked = tLenders
      .map(([lid, , , , lstatus, , relScore]) => {
        const evals = PRODUCTS.filter((p) => p[1] === lid).map((p) => ({ p, failed: evaluate(loan, p) }))
        evals.sort((a, b) => a.failed.length - b.failed.length)
        const best = evals[0]
        const eligible = best.failed.length === 0 && lstatus === 'ACTIVE'
        const score = eligible
          ? Math.min(99, Math.round(55 + relScore * 0.3 + (best.p[11] - loan.backEndDti) * 0.5))
          : Math.max(5, 40 - best.failed.length * 10)
        return {
          lid,
          product: best.p[0],
          failed: lstatus === 'ACTIVE' ? best.failed : [...best.failed, 'LENDER_ON_HOLD'],
          eligible,
          score,
        }
      })
      .sort((a, b) => b.score - a.score)
    ranked.forEach((r, k) => {
      const assigned = loan.assignedLenderId === r.lid
      if (assigned) loan.assignedLenderProductId = r.product
      let status = r.eligible ? (k < 3 ? 'SUGGESTED' : 'ELIGIBLE') : 'INELIGIBLE'
      if (assigned) status = loan.milestoneNumber >= 5 ? 'APPROVED' : 'SUBMITTED'
      if (loan.id === 'loan_001' && r.lid === 'lender_005') status = 'REMOVED_BY_PROCESSOR'
      matches.push({
        loanId: loan.id,
        tenantId: loan.tenantId,
        lenderId: r.lid,
        lenderProductId: r.product,
        isEligible: r.eligible,
        failedRules: r.failed,
        matchScore: r.score,
        rank: k + 1,
        status,
        aiSuggested: r.eligible && k < 3,
        assignedByUserId: assigned ? loan.processorId || loan.loanOfficerId : null,
        assignedAt: assigned ? at(addDays(dateOf(loan.createdAt), 10), '16:00') : null,
        filtersApplied: {
          creditScore: loan.qualifyingCreditScore,
          loanAmount: loan.loanAmount,
          loanType: loan.loanType,
          propertyType: loan.propertyType,
          occupancy: loan.occupancy,
          state: loan.subjectPropertyAddress.state,
          transactionType: loan.loanPurpose,
          ltv: loan.ltv,
          dti: loan.backEndDti,
        },
        evaluatedAt: at(addDays(dateOf(loan.createdAt), 2), '15:00'),
      })
    })
  }

  // ---------------- milestones ----------------
  const milestones = []
  for (const ln of LOANS) {
    const loan = loans.find((x) => x.id === ln.id)
    const lead = L(ln.lead)
    const t0 = new Date(lead.createdAt).getTime()
    const terminal = loan.closedAt || loan.withdrawnAt || loan.deniedAt
    const cur = ln.milestone
    const spanEnd = new Date(loan.closedAt || terminal || SNAPSHOT).getTime()
    const parts = loan.closedAt ? 6 : cur
    const b = (k) =>
      new Date(Math.round((t0 + ((spanEnd - t0) * k) / parts) / 60000) * 60000)
        .toISOString()
        .replace('.000Z', 'Z')
    MILESTONES.forEach((key, k) => {
      const n = k + 1
      let status
      let startedAt = null
      let completedAt = null
      if (loan.closedAt) {
        if (n <= 6) {
          status = 'COMPLETED'
          startedAt = b(k)
          completedAt = n === 6 ? loan.closedAt : b(n)
        } else {
          status = 'IN_PROGRESS'
          startedAt = loan.closedAt
        }
      } else if (n < cur) {
        status = 'COMPLETED'
        startedAt = b(k)
        completedAt = b(n)
      } else if (n === cur) {
        status = loan.withdrawnAt ? 'STOPPED' : loan.deniedAt ? 'STOPPED' : 'IN_PROGRESS'
        startedAt = b(k)
        completedAt = null
      } else status = terminal ? 'CANCELLED' : 'PENDING'
      // loans skip scenario analysis when a single program was obvious (documented as manual trigger)
      if (n === 3 && ['loan_011'].includes(ln.id)) status = 'SKIPPED'
      milestones.push({
        loanId: ln.id,
        tenantId: ln.t,
        milestoneNumber: n,
        milestoneKey: key,
        name: MILESTONE_NAMES[k],
        status,
        triggerMode: n === 1 || n === 7 ? 'AUTO' : n % 2 ? 'MANUAL' : 'AUTO',
        startedAt,
        completedAt: status === 'SKIPPED' ? null : completedAt,
        dueDate: n === 6 && ln.closing ? ln.closing : null,
        autoTriggers: {
          borrowerMessaging: n >= 2,
          realtorUpdate: [2, 5, 6].includes(n) && !!loan.referralPartnerId,
          internalTasks: true,
        },
        completedByUserId: status === 'COMPLETED' ? (n >= 4 && ln.proc ? ln.proc : ln.lo) : null,
      })
    })
  }

  // ---------------- documents ----------------
  const docs = []
  let dn = 0
  const mkDoc = (loan, partyType, partyId, type, status, opts = {}) => {
    dn++
    const id = `loan_document_${String(dn).padStart(3, '0')}`
    const lead = L(loan.leadId)
    const reqAt = opts.requestedAt || at(addDays(dateOf(loan.createdAt), 1), '15:00')
    const uploaded = !['REQUESTED'].includes(status)
    const byBorrower =
      uploaded &&
      [
        'PAY_STUB',
        'W2',
        'BANK_STATEMENT',
        'TAX_RETURN',
        'GIFT_LETTER',
        'PHOTO_ID',
        'LETTER_OF_EXPLANATION',
        'HOMEOWNERS_INSURANCE',
        'BUSINESS_TAX_RETURN',
        'RENT_ROLL',
        'COE',
      ].includes(type)
    const uploadedAt = uploaded ? opts.uploadedAt || addHours(reqAt, 30 + (dn % 5) * 9) : null
    const reviewed = ['ACCEPTED', 'REJECTED', 'FLAGGED'].includes(status)
    const d = {
      id,
      tenantId: loan.tenantId,
      loanId: loan.id,
      partyType,
      partyId,
      documentType: type,
      title:
        opts.title ||
        `${type
          .replace(/_/g, ' ')
          .toLowerCase()
          .replace(/^./, (c) => c.toUpperCase())}${partyType === 'CO_BORROWER' ? ' (co-borrower)' : ''}`,
      status,
      version: opts.version || 1,
      previousVersionId: opts.previousVersionId || null,
      fileUrl: uploaded ? fileUrl(`${loan.tenantId}/${loan.id}/${id}.pdf`) : null,
      mimeType: uploaded ? 'application/pdf' : null,
      fileSizeKb: uploaded ? 180 + ((dn * 37) % 900) : null,
      uploadedByType: uploaded
        ? byBorrower
          ? partyType === 'LOAN'
            ? 'BORROWER'
            : partyType
          : 'USER'
        : null,
      uploadedById: uploaded
        ? byBorrower
          ? partyType === 'LOAN'
            ? loan.primaryBorrowerId
            : partyId
          : loan.processorId || loan.loanOfficerId
        : null,
      uploadChannel: uploaded ? (byBorrower ? 'BORROWER_PORTAL' : 'CRM_UPLOAD') : null,
      ocrDetectedType: uploaded ? type : null,
      ocrConfidence: uploaded ? r2(0.86 + (dn % 13) / 100) : null,
      autoIndexed: uploaded,
      requestedByUserId: loan.processorId || loan.loanOfficerId,
      requestedAt: reqAt,
      uploadedAt,
      reviewedByUserId: reviewed
        ? loan.underwriterId && ['VOE_REPORT', 'FRAUD_REPORT'].includes(type)
          ? loan.underwriterId
          : loan.processorId || loan.loanOfficerId
        : null,
      reviewedAt: reviewed ? addHours(uploadedAt, 20) : null,
      rejectionReason: status === 'REJECTED' ? opts.reason || 'Document illegible or outdated' : null,
      sharedWithRealtor: !!opts.shared,
      borrowerVisible: !['CREDIT_REPORT', 'FRAUD_REPORT', 'AUS_FINDINGS'].includes(type),
      expiresAt: type === 'PAY_STUB' && uploaded ? addDays(uploadedAt, 30) : null,
    }
    void lead
    docs.push(d)
    return d
  }
  for (const loan of loans) {
    const m = loan.milestoneNumber
    const closed = !!loan.closedAt
    const parties = [
      ['BORROWER', loan.primaryBorrowerId, borrowers.find((b) => b.id === loan.primaryBorrowerId)],
      ...loan.coBorrowerIds.map((c) => ['CO_BORROWER', c, coBorrowers.find((x) => x.id === c)]),
    ]
    const st = (k) =>
      m >= 5 || closed
        ? 'ACCEPTED'
        : m === 4
          ? ['ACCEPTED', 'UNDER_REVIEW', 'UPLOADED', 'REQUESTED'][k % 4]
          : m === 3
            ? ['UPLOADED', 'REQUESTED'][k % 2]
            : 'REQUESTED'
    let k = 0
    for (const [ptype, pid, person] of parties) {
      if (person.monthlyIncome === 0) continue
      if (loan.loanType === 'COMMERCIAL') {
        mkDoc(loan, ptype, pid, 'BUSINESS_TAX_RETURN', 'UPLOADED')
        mkDoc(loan, 'LOAN', null, 'RENT_ROLL', 'REQUESTED')
        continue
      }
      for (const type of ['PAY_STUB', 'W2', 'BANK_STATEMENT']) {
        if (m >= 2) mkDoc(loan, ptype, pid, type, st(k++))
      }
    }
    mkDoc(loan, 'LOAN', null, 'CREDIT_REPORT', 'ACCEPTED', { title: 'Tri-merge credit report (mock)' })
    if (loan.loanPurpose === 'PURCHASE' && m >= 4 && loan.loanType !== 'COMMERCIAL')
      mkDoc(loan, 'LOAN', null, 'PURCHASE_CONTRACT', 'ACCEPTED', { shared: true })
    if (loan.loanType === 'VA')
      mkDoc(loan, 'BORROWER', loan.primaryBorrowerId, 'COE', 'ACCEPTED', {
        title: 'VA Certificate of Eligibility',
      })
    if (loan.id === 'loan_003') mkDoc(loan, 'BORROWER', loan.primaryBorrowerId, 'GIFT_LETTER', 'ACCEPTED')
    if (m >= 5 || closed) {
      mkDoc(loan, 'LOAN', null, 'APPRAISAL_REPORT', loan.id === 'loan_002' ? 'UNDER_REVIEW' : 'ACCEPTED', {
        shared: true,
      })
      mkDoc(loan, 'LOAN', null, 'TITLE_COMMITMENT', 'ACCEPTED')
      mkDoc(
        loan,
        'BORROWER',
        loan.primaryBorrowerId,
        'HOMEOWNERS_INSURANCE',
        loan.id === 'loan_008' ? 'REQUESTED' : 'ACCEPTED',
      )
      mkDoc(loan, 'LOAN', null, 'AUS_FINDINGS', 'ACCEPTED')
      if (loan.tenantId === 'tenant_003') {
        mkDoc(loan, 'LOAN', null, 'VOE_REPORT', loan.id === 'loan_009' ? 'FLAGGED' : 'ACCEPTED')
        mkDoc(loan, 'LOAN', null, 'FRAUD_REPORT', loan.id === 'loan_009' ? 'FLAGGED' : 'ACCEPTED')
      }
    }
    if (closed) mkDoc(loan, 'LOAN', null, 'CLOSING_DISCLOSURE', 'ACCEPTED', { shared: true })
    if (loan.id === 'loan_003') mkDoc(loan, 'LOAN', null, 'CLOSING_DISCLOSURE', 'UPLOADED')
  }
  // edge: loan_001 primary pay stub rejected (expired) + replacement v2 pending review
  const l1stub = docs.find(
    (d) => d.loanId === 'loan_001' && d.documentType === 'PAY_STUB' && d.partyType === 'BORROWER',
  )
  Object.assign(l1stub, {
    status: 'REJECTED',
    rejectionReason: 'Pay stub older than 30 days at application',
    reviewedByUserId: 'user_014',
    reviewedAt: addHours(l1stub.uploadedAt, 20),
  })
  const v2 = mkDoc(loans[0], 'BORROWER', l1stub.partyId, 'PAY_STUB', 'UPLOADED', {
    version: 2,
    previousVersionId: l1stub.id,
    uploadedAt: at('2026-10-19', '22:15'),
    requestedAt: at('2026-10-17', '15:00'),
  })
  void v2
  // edge: loan_009 bank statement flagged
  const l9bank = docs.find((d) => d.loanId === 'loan_009' && d.documentType === 'BANK_STATEMENT')
  Object.assign(l9bank, { status: 'FLAGGED', rejectionReason: null })
  table(
    {
      path: '07-loan-processing/loan-documents.json',
      module: 'Loan Processing',
      entity: 'LoanDocument',
      description:
        'Loan file documents with OCR auto-indexing, version history, borrower portal uploads and realtor sharing flag (4-layer access).',
      fk: {
        tenantId: 'Tenant^',
        loanId: 'MortgageLoan^',
        previousVersionId: 'LoanDocument?^',
        requestedByUserId: 'User',
        reviewedByUserId: 'User?',
      },
      poly: [
        {
          type: 'partyType',
          id: 'partyId',
          nullable: true,
          typeMap: { BORROWER: 'Borrower', CO_BORROWER: 'CoBorrower', LOAN: null },
        },
        { type: 'uploadedByType', id: 'uploadedById', nullable: true },
      ],
      enums: {
        status: ['REQUESTED', 'UPLOADED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'FLAGGED'],
        partyType: ['BORROWER', 'CO_BORROWER', 'LOAN'],
        documentType: [
          'PAY_STUB',
          'W2',
          'BANK_STATEMENT',
          'TAX_RETURN',
          'BUSINESS_TAX_RETURN',
          'RENT_ROLL',
          'CREDIT_REPORT',
          'PURCHASE_CONTRACT',
          'APPRAISAL_REPORT',
          'TITLE_COMMITMENT',
          'HOMEOWNERS_INSURANCE',
          'AUS_FINDINGS',
          'VOE_REPORT',
          'FRAUD_REPORT',
          'CLOSING_DISCLOSURE',
          'GIFT_LETTER',
          'COE',
          'PHOTO_ID',
          'LETTER_OF_EXPLANATION',
        ],
        uploadedByType: ['USER', 'BORROWER', 'CO_BORROWER', 'REFERRAL_PARTNER', null],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '5.1 Document OCR + auto-indexing',
        '6.1 Secure document uploads',
        '6.3 4.3 Version control',
        '4.5 A Document Intake',
      ],
    },
    docs,
  )

  // extractions
  const extractions = []
  for (const d of docs.filter(
    (x) =>
      ['PAY_STUB', 'W2', 'BANK_STATEMENT'].includes(x.documentType) &&
      ['ACCEPTED', 'UNDER_REVIEW', 'FLAGGED', 'UPLOADED'].includes(x.status),
  )) {
    const person =
      d.partyType === 'BORROWER'
        ? borrowers.find((b) => b.id === d.partyId)
        : coBorrowers.find((c) => c.id === d.partyId)
    const loan = loans.find((l) => l.id === d.loanId)
    const fields =
      d.documentType === 'PAY_STUB'
        ? {
            employerName: person.employerName,
            grossMonthlyIncome: person.monthlyIncome,
            payFrequency: 'BI_WEEKLY',
          }
        : d.documentType === 'W2'
          ? { employerName: person.employerName, annualWages: person.monthlyIncome * 12, taxYear: 2025 }
          : {
              endingBalance: r2(loan.estimatedCashToClose * 1.4 + person.monthlyIncome),
              averageDailyBalance: r2(loan.estimatedCashToClose * 1.2),
              largeDepositsCount: d.loanId === 'loan_002' ? 1 : 0,
              monthsCovered: 2,
            }
    const flags =
      d.loanId === 'loan_009'
        ? ['EMPLOYER_NAME_MISMATCH_WITH_VOE', 'ROUND_DOLLAR_DEPOSITS']
        : d.loanId === 'loan_002' && d.documentType === 'BANK_STATEMENT'
          ? ['LARGE_DEPOSIT_REQUIRES_EXPLANATION']
          : []
    const created = addMinutes(d.uploadedAt, 3)
    const logId = aiLog({
      tenantId: d.tenantId,
      feature: 'DOCUMENT_INTAKE_OCR_NLP',
      modelId: 'ai_model_003',
      entityType: 'LOAN_DOCUMENT',
      entityId: d.id,
      decisionType: 'DOCUMENT_EXTRACTION',
      inputs: `${d.documentType} PDF (${d.fileSizeKb} KB)`,
      reasoning: 'Classified via layout + keyword features; fields located by key-value detection.',
      output: `Extracted ${Object.keys(fields).length} fields; ${flags.length} flags`,
      createdAt: created,
      tokens: 2400,
    })
    extractions.push({
      documentId: d.id,
      loanId: d.loanId,
      tenantId: d.tenantId,
      extractedFields: fields,
      crmFieldSuggestions:
        d.documentType === 'BANK_STATEMENT'
          ? [
              {
                crmField: 'loan.verifiedAssets',
                suggestedValue: fields.endingBalance,
                reference: 'Statement page 1 - ending balance',
              },
            ]
          : [
              {
                crmField: `${d.partyType === 'BORROWER' ? 'borrower' : 'coBorrower'}.monthlyIncome`,
                suggestedValue: person.monthlyIncome,
                currentValue: person.monthlyIncome,
                reference:
                  d.documentType === 'PAY_STUB'
                    ? 'Page 1 - Gross pay (annualized / 12)'
                    : 'Box 1 - Wages / 12',
              },
            ],
      fraudSignals: flags,
      completenessScore: flags.length ? 0.72 : 0.96,
      reviewStatus:
        d.status === 'ACCEPTED' ? 'ACCEPTED' : flags.length ? 'FLAGGED_FOR_REVIEW' : 'PENDING_REVIEW',
      reviewedByUserId: d.status === 'ACCEPTED' ? d.reviewedByUserId : null,
      aiExecutionLogId: logId,
      extractedAt: created,
    })
  }
  table(
    {
      path: '07-loan-processing/document-extractions.json',
      module: 'Loan Processing',
      entity: 'DocumentExtraction',
      description:
        'AI OCR + NLP extraction results (income, employer, assets) with referenced CRM field suggestions and fraud/inconsistency signals.',
      fk: {
        documentId: 'LoanDocument1^',
        loanId: 'MortgageLoan',
        tenantId: 'Tenant',
        reviewedByUserId: 'User?',
        aiExecutionLogId: 'AiExecutionLog',
      },
      enums: { reviewStatus: ['ACCEPTED', 'PENDING_REVIEW', 'FLAGGED_FOR_REVIEW', 'OVERRIDDEN'] },
      sourceType: 'PDF',
      pdfRefs: ['4.5 A Document Intake & Analysis', '4.6 A Underwriting Support'],
    },
    extractions.map((e, i) => ({ id: `doc_extraction_${String(i + 1).padStart(3, '0')}`, ...e })),
  )

  // checklists
  const checklists = []
  const items = []
  loans.forEach((loan) => {
    const ldocs = docs.filter((d) => d.loanId === loan.id && !d.previousVersionId)
    const clId = `checklist_${String(checklists.length + 1).padStart(3, '0')}`
    const actor = loan.processorId || loan.loanOfficerId
    const myItems = []
    for (const d of ldocs) {
      const latest = docs.find((x) => x.previousVersionId === d.id) || d
      myItems.push({
        checklistId: clId,
        loanId: loan.id,
        tenantId: loan.tenantId,
        title: d.title,
        documentType: d.documentType,
        documentId: latest.id,
        source: 'AI_SUGGESTED',
        addedByUserId: null,
        isRequired: true,
        borrowerVisible: d.borrowerVisible,
        status:
          latest.status === 'ACCEPTED'
            ? 'COMPLETE'
            : ['REQUESTED', 'REJECTED'].includes(latest.status)
              ? 'PENDING'
              : 'RECEIVED',
      })
    }
    if (loan.milestoneNumber >= 4 && loan.loanType !== 'COMMERCIAL') {
      myItems.push({
        checklistId: clId,
        loanId: loan.id,
        tenantId: loan.tenantId,
        title: 'Letter of explanation - recent credit inquiries',
        documentType: 'LETTER_OF_EXPLANATION',
        documentId: null,
        source: 'MANUAL_OVERRIDE',
        addedByUserId: actor,
        isRequired: true,
        borrowerVisible: true,
        status: loan.milestoneNumber >= 5 ? 'COMPLETE' : 'PENDING',
      })
      myItems.push({
        checklistId: clId,
        loanId: loan.id,
        tenantId: loan.tenantId,
        title: '2024 federal tax return (AI suggested - not required for W-2 borrower)',
        documentType: 'TAX_RETURN',
        documentId: null,
        source: 'AI_SUGGESTED',
        addedByUserId: actor,
        isRequired: false,
        borrowerVisible: false,
        status: 'REMOVED',
      })
    }
    const done = myItems.filter((x) => x.status === 'COMPLETE').length
    const active = myItems.filter((x) => x.status !== 'REMOVED').length
    const logId = aiLog({
      tenantId: loan.tenantId,
      feature: 'AI_DOC_CHECKLIST',
      modelId: 'ai_model_003',
      entityType: 'MORTGAGE_LOAN',
      entityId: loan.id,
      decisionType: 'DOC_CHECKLIST_SUGGESTION',
      inputs: `${loan.loanType} ${loan.loanPurpose}; ${1 + loan.coBorrowerIds.length} borrower(s)`,
      reasoning: 'Program document requirements mapped to borrower employment profile.',
      output: `${ldocs.length} items suggested`,
      createdAt: addHours(loan.createdAt, 1),
      tokens: 900,
    })
    checklists.push({
      id: clId,
      loanId: loan.id,
      tenantId: loan.tenantId,
      name: `${loan.loanNumber} document checklist`,
      generatedBy: 'AI_SUGGESTED_WITH_OVERRIDES',
      aiExecutionLogId: logId,
      overriddenByUserId: loan.milestoneNumber >= 4 ? actor : null,
      totalItems: active,
      completedItems: done,
      percentComplete: pct(done, active),
      borrowerGuidedNextStep: myItems.find((x) => x.status === 'PENDING')?.title || 'All items received',
      createdAt: addHours(loan.createdAt, 1),
    })
    myItems.forEach((it) => items.push(it))
  })
  table(
    {
      path: '07-loan-processing/processing-checklists.json',
      module: 'Loan Processing',
      entity: 'ProcessingChecklist',
      description:
        'One live document checklist per loan: AI-suggested and overridable by LO / Manager / Processor; drives the borrower "guided next step" view.',
      fk: {
        loanId: 'MortgageLoan1^',
        tenantId: 'Tenant',
        aiExecutionLogId: 'AiExecutionLog',
        overriddenByUserId: 'User?',
      },
      sourceType: 'PDF',
      pdfRefs: [
        '4.5 A AI to suggest doc check list - LO/Manager/Processor can override',
        '5.1 Borrower guided next step',
        '6.1 Live document checklist',
      ],
    },
    checklists,
  )
  table(
    {
      path: '07-loan-processing/checklist-items.json',
      module: 'Loan Processing',
      entity: 'ChecklistItem',
      description:
        'Checklist items linked to the latest version of each requested document; manual override items and AI items removed by a user are kept for history.',
      fk: {
        checklistId: 'ProcessingChecklist^',
        loanId: 'MortgageLoan',
        tenantId: 'Tenant',
        documentId: 'LoanDocument?',
        addedByUserId: 'User?',
      },
      enums: {
        source: ['AI_SUGGESTED', 'MANUAL_OVERRIDE', 'TEMPLATE'],
        status: ['PENDING', 'RECEIVED', 'COMPLETE', 'NOT_APPLICABLE', 'REMOVED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['4.5 A', '4.5 B Condition Management Automation (checklist updates)'],
    },
    items.map((it, i) => ({ id: `checklist_item_${String(i + 1).padStart(3, '0')}`, ...it })),
  )

  // ---------------- underwriting ----------------
  const docOf = (loanId, type) => docs.find((d) => d.loanId === loanId && d.documentType === type)?.id || null
  const ausDefs = [
    ['loan_002', 'DU', 'APPROVE_ELIGIBLE', '2026-09-10', 4],
    ['loan_003', 'FHA_TOTAL', 'APPROVE_ELIGIBLE', '2026-09-02', 3],
    ['loan_005', 'LPA', 'APPROVE_ELIGIBLE', '2026-07-08', 2],
    ['loan_008', 'DU', 'APPROVE_ELIGIBLE', '2026-10-06', 3],
    ['loan_009', 'DU', 'REFER', '2026-10-01', 5],
    ['loan_010', 'DU', 'CAUTION', '2026-09-12', 6],
    ['loan_011', 'DU', 'APPROVE_ELIGIBLE', '2026-05-20', 3],
  ]
  const aus = table(
    {
      path: '08-underwriting/aus-findings.json',
      module: 'Underwriting',
      entity: 'AusFinding',
      description:
        'Manually uploaded / entered AUS findings (DU, LPA, FHA TOTAL) with recommendation status; conditions are auto-listed from findings (manual now, API later).',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        documentId: 'LoanDocument?',
        enteredByUserId: 'User',
      },
      enums: {
        ausSystem: ['DU', 'LPA', 'FHA_TOTAL'],
        recommendation: ['APPROVE_ELIGIBLE', 'REFER', 'CAUTION'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.1 AUS Decision Handling'],
    },
    ausDefs.map(([loanId, sys, rec, date, conds], i) => {
      const loan = loans.find((l) => l.id === loanId)
      return {
        id: `aus_finding_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        ausSystem: sys,
        recommendation: rec,
        caseFileId: `MOCK-CASE-${8800 + i}`,
        submissionNumber: 1 + (i % 2),
        documentId: docOf(loanId, 'AUS_FINDINGS'),
        conditionsListedCount: conds,
        entryMethod: 'MANUAL_UPLOAD',
        enteredByUserId: loan.processorId,
        findingsDate: at(date, '17:00'),
      }
    }),
  )

  const condDefs = [
    [
      'loan_002',
      'PRIOR_TO_DOCS',
      'EMPLOYMENT',
      'Verbal verification of employment within 10 days of closing',
      'AUS',
      'OPEN',
      'aus',
      null,
      '2026-10-27',
    ],
    [
      'loan_002',
      'PRIOR_TO_DOCS',
      'ASSETS',
      'Letter of explanation and source for $8,500 deposit on 09/12 statement',
      'LENDER',
      'REQUESTED',
      null,
      'BANK_STATEMENT',
      '2026-10-17',
    ],
    [
      'loan_002',
      'PRIOR_TO_DOCS',
      'PROPERTY',
      'Appraisal: provide photos of repaired rear deck',
      'LENDER',
      'SUBMITTED',
      null,
      'APPRAISAL_REPORT',
      '2026-10-21',
    ],
    [
      'loan_002',
      'PRIOR_TO_FUNDING',
      'TITLE',
      'Payoff statement from current servicer',
      'PROCESSOR',
      'CLEARED',
      null,
      'TITLE_COMMITMENT',
      '2026-10-15',
    ],
    [
      'loan_003',
      'PRIOR_TO_DOCS',
      'ASSETS',
      'Gift letter and donor ability-to-give documentation',
      'AUS',
      'CLEARED',
      'aus',
      'GIFT_LETTER',
      '2026-09-20',
    ],
    [
      'loan_003',
      'PRIOR_TO_DOCS',
      'INSURANCE',
      'Hazard insurance declarations page',
      'LENDER',
      'CLEARED',
      null,
      'HOMEOWNERS_INSURANCE',
      '2026-10-05',
    ],
    [
      'loan_003',
      'PRIOR_TO_FUNDING',
      'EMPLOYMENT',
      'Final verbal VOE day of funding',
      'LENDER',
      'OPEN',
      null,
      null,
      '2026-10-23',
    ],
    [
      'loan_005',
      'PRIOR_TO_DOCS',
      'INCOME',
      'Most recent 30 days pay stubs',
      'AUS',
      'CLEARED',
      'aus',
      'PAY_STUB',
      '2026-07-20',
    ],
    [
      'loan_005',
      'PRIOR_TO_FUNDING',
      'INSURANCE',
      'Evidence of hazard insurance with lender as mortgagee',
      'LENDER',
      'CLEARED',
      null,
      'HOMEOWNERS_INSURANCE',
      '2026-08-08',
    ],
    [
      'loan_008',
      'PRIOR_TO_APPROVAL',
      'ASSETS',
      'Verification of deposit (VOD) - reserves account',
      'UNDERWRITER',
      'OPEN',
      null,
      null,
      '2026-10-19',
    ],
    [
      'loan_008',
      'PRIOR_TO_APPROVAL',
      'CREDIT',
      'Letter of explanation for co-borrower auto loan inquiry',
      'UNDERWRITER',
      'REQUESTED',
      null,
      null,
      '2026-10-24',
    ],
    [
      'loan_008',
      'PRIOR_TO_DOCS',
      'ASSETS',
      'Verify 2 months PITI reserves',
      'AUS',
      'SUBMITTED',
      'aus',
      'BANK_STATEMENT',
      '2026-10-21',
    ],
    [
      'loan_008',
      'PRIOR_TO_DOCS',
      'INSURANCE',
      'Homeowners insurance binder',
      'PROCESSOR',
      'REQUESTED',
      null,
      'HOMEOWNERS_INSURANCE',
      '2026-10-25',
    ],
    [
      'loan_009',
      'PRIOR_TO_APPROVAL',
      'EMPLOYMENT',
      'Resolve employer name discrepancy between VOE and pay stub',
      'UNDERWRITER',
      'OPEN',
      null,
      'VOE_REPORT',
      '2026-10-16',
    ],
    [
      'loan_009',
      'PRIOR_TO_APPROVAL',
      'COMPLIANCE',
      'OFAC potential match - document review outcome',
      'UNDERWRITER',
      'CLEARED',
      null,
      null,
      '2026-10-05',
    ],
    [
      'loan_009',
      'PRIOR_TO_APPROVAL',
      'ASSETS',
      'Complete bank statements - all pages',
      'AUS',
      'REJECTED',
      'aus',
      'BANK_STATEMENT',
      '2026-10-12',
    ],
    [
      'loan_011',
      'PRIOR_TO_DOCS',
      'ELIGIBILITY',
      'VA Certificate of Eligibility',
      'AUS',
      'CLEARED',
      'aus',
      'COE',
      '2026-05-28',
    ],
    [
      'loan_011',
      'PRIOR_TO_FUNDING',
      'COMPLIANCE',
      'Mandatory OFAC re-check before final approval',
      'UNDERWRITER',
      'CLEARED',
      null,
      null,
      '2026-06-26',
    ],
    [
      'loan_011',
      'PRIOR_TO_DOCS',
      'PROPERTY',
      'Termite inspection (waived - not required in county)',
      'UNDERWRITER',
      'WAIVED',
      null,
      null,
      '2026-06-05',
    ],
    [
      'loan_001',
      'PRIOR_TO_APPROVAL',
      'INCOME',
      'Updated pay stub dated within 30 days',
      'PROCESSOR',
      'SUBMITTED',
      null,
      'PAY_STUB',
      '2026-10-21',
    ],
    [
      'loan_012',
      'PRIOR_TO_APPROVAL',
      'ASSETS',
      'Earnest money deposit verification (cancelled check + bank statement)',
      'PROCESSOR',
      'REQUESTED',
      null,
      null,
      '2026-10-18',
    ],
  ]
  const conds = condDefs.map(([loanId, ctype, category, desc, source, status, fromAus, docType, due], i) => {
    const loan = loans.find((l) => l.id === loanId)
    const id = `condition_${String(i + 1).padStart(3, '0')}`
    const owner =
      source === 'UNDERWRITER' && loan.underwriterId
        ? loan.underwriterId
        : loan.processorId || loan.loanOfficerId
    const created = at(addDays(due, -9), '16:00')
    const latestDoc = docType
      ? docs.filter((d) => d.loanId === loanId && d.documentType === docType).slice(-1)[0]?.id || null
      : null
    const done = ['CLEARED', 'WAIVED'].includes(status)
    const tk = task({
      tenantId: loan.tenantId,
      title: `Condition: ${desc}`,
      description: `Auto-created from ${source} condition ${id}.`,
      taskTypeId: source === 'UNDERWRITER' ? 'tasktype_underwriting' : 'tasktype_processing',
      origin: 'MORTGAGE',
      status: done
        ? 'COMPLETED'
        : status === 'SUBMITTED'
          ? 'WAITING'
          : status === 'REJECTED'
            ? 'IN_PROGRESS'
            : 'PENDING',
      priorityLabel: ctype === 'PRIOR_TO_FUNDING' ? 'URGENT' : 'HIGH',
      dueAt: at(due, '21:00'),
      assignedUserId: owner,
      assignedTeamId: teamOf(owner),
      createdBy: 'SYSTEM',
      relatedModule: 'MORTGAGE',
      relatedEntityType: 'LOAN_CONDITION',
      relatedEntityId: id,
      createdAt: created,
      completedAt: done ? at(addDays(due, -1), '18:00') : null,
      completedVia: 'FEATURE',
      completionNote: done ? `Condition ${status.toLowerCase()} in loan file` : null,
    })
    return {
      id,
      loanId,
      tenantId: loan.tenantId,
      conditionType: ctype,
      category,
      description: desc,
      source,
      status,
      ausFindingId: fromAus ? aus.find((a) => a.loanId === loanId)?.id || null : null,
      documentId: latestDoc,
      ownerUserId: owner,
      taskId: tk.id,
      dueDate: due,
      borrowerFacing: ['ASSETS', 'INCOME', 'INSURANCE', 'CREDIT', 'EMPLOYMENT'].includes(category),
      plainLanguageExplanation: `We need this to confirm your ${category.toLowerCase()} information for the lender. Upload it from your portal checklist.`,
      createdByUserId: source === 'AUS' ? loan.processorId : owner,
      createdAt: created,
      clearedByUserId: done ? loan.underwriterId || loan.processorId : null,
      clearedAt: done ? at(addDays(due, -1), '18:00') : null,
    }
  })
  table(
    {
      path: '07-loan-processing/loan-conditions.json',
      module: 'Loan Processing',
      entity: 'LoanCondition',
      description:
        'Underwriting/AUS/lender/processor conditions with lifecycle status; each condition maps to a task (owner + due date) and optionally to an AUS finding and supporting document.',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        ausFindingId: 'AusFinding?^',
        documentId: 'LoanDocument?',
        ownerUserId: 'User^',
        taskId: 'Task1^',
        createdByUserId: 'User',
        clearedByUserId: 'User?',
      },
      enums: {
        conditionType: ['PRIOR_TO_APPROVAL', 'PRIOR_TO_DOCS', 'PRIOR_TO_FUNDING', 'PRIOR_TO_CLOSING'],
        status: ['OPEN', 'REQUESTED', 'SUBMITTED', 'CLEARED', 'WAIVED', 'REJECTED'],
        source: ['AUS', 'UNDERWRITER', 'LENDER', 'PROCESSOR'],
      },
      sourceType: 'PDF',
      pdfRefs: [
        '5.1 Condition tracking (conditions lifecycle)',
        '5.1 Condition task mapping',
        '4.5 B Condition Management Automation',
        '1.1 Processors may add conditions',
      ],
    },
    conds,
  )

  // underwriting reviews
  const reviews = [
    [
      'loan_002',
      'INITIAL',
      null,
      'lender_001',
      'CONDITIONALLY_APPROVED',
      'MEDIUM',
      '2026-09-24',
      'Approved subject to VVOE, deposit LOE and appraisal repair photos.',
    ],
    [
      'loan_003',
      'INITIAL',
      null,
      'lender_004',
      'CONDITIONALLY_APPROVED',
      'LOW',
      '2026-09-08',
      'Approved with gift and insurance conditions.',
    ],
    ['loan_003', 'FINAL', null, 'lender_004', 'APPROVED', 'LOW', '2026-10-16', 'Clear to close issued.'],
    ['loan_005', 'FINAL', null, 'lender_003', 'APPROVED', 'LOW', '2026-08-05', 'Clear to close.'],
    [
      'loan_008',
      'INITIAL',
      'user_033',
      null,
      'PENDING',
      'MEDIUM',
      null,
      'Awaiting VOD and co-borrower credit LOE.',
    ],
    [
      'loan_009',
      'INITIAL',
      'user_034',
      null,
      'SUSPENDED',
      'HIGH',
      '2026-10-08',
      'Suspended: employment discrepancy and fraud alerts require resolution.',
    ],
    [
      'loan_010',
      'INITIAL',
      'user_033',
      null,
      'DENIED',
      'HIGH',
      '2026-09-25',
      'Denied: back-end DTI exceeds program maximum after debt verification.',
    ],
    [
      'loan_011',
      'INITIAL',
      'user_034',
      null,
      'CONDITIONALLY_APPROVED',
      'LOW',
      '2026-06-02',
      'Approved with COE and OFAC re-check conditions.',
    ],
    [
      'loan_011',
      'FINAL',
      'user_034',
      null,
      'APPROVED',
      'LOW',
      '2026-06-26',
      'Final approval after mandatory OFAC re-check.',
    ],
  ]
  table(
    {
      path: '08-underwriting/underwriting-reviews.json',
      module: 'Underwriting',
      entity: 'UnderwritingReview',
      description:
        'Underwriting decisions: internal underwriter reviews (direct lender tenant) or lender UW outcomes recorded by broker staff. Decisions are human - AI is guard-railed from underwriting decisions.',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        underwriterUserId: 'User?',
        lenderId: 'Lender?',
        aiExecutionLogId: 'AiExecutionLog?',
      },
      enums: {
        reviewType: ['INITIAL', 'RESUBMISSION', 'FINAL'],
        decision: ['PENDING', 'APPROVED', 'CONDITIONALLY_APPROVED', 'SUSPENDED', 'DENIED'],
        riskLevel: ['LOW', 'MEDIUM', 'HIGH'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: [
        '5.1 Loan Processing & Underwriting',
        '4.6 AI for Direct Lender',
        '1.3 Rate & Underwriting Guardrails',
      ],
    },
    reviews.map(([loanId, reviewType, uw, lenderId, decision, risk, date, summary], i) => {
      const loan = loans.find((l) => l.id === loanId)
      const logId = uw
        ? aiLog({
            tenantId: loan.tenantId,
            feature: 'AI_UNDERWRITING_ASSISTANT',
            modelId: 'ai_model_003',
            entityType: 'MORTGAGE_LOAN',
            entityId: loanId,
            decisionType: 'FILE_RISK_SUMMARY',
            inputs: 'Loan file, AUS findings, verification and fraud reports',
            reasoning: 'Summarized risk factors; decision deferred to human underwriter per guardrail.',
            output: `Risk summary: ${risk}`,
            createdAt: at(date || '2026-10-19', '14:00'),
            tokens: 3100,
          })
        : null
      return {
        id: `uw_review_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        reviewType,
        underwriterUserId: uw,
        lenderId,
        decision,
        riskLevel: risk,
        decisionAt: date ? at(date, '19:30') : null,
        summary,
        aiAssisted: !!uw,
        aiExecutionLogId: logId,
        startedAt: at(addDays(date || '2026-10-14', -3), '14:00'),
      }
    }),
  )

  table(
    {
      path: '08-underwriting/los-decisions.json',
      module: 'Underwriting',
      entity: 'LosDecision',
      description:
        'Manual input of LOS decisions (Approve / Deny / Suspend) for the direct lender layer and broker LOS sync.',
      fk: { loanId: 'MortgageLoan^', tenantId: 'Tenant', enteredByUserId: 'User' },
      enums: {
        decision: ['APPROVE', 'DENY', 'SUSPEND'],
        losSystem: ['ENCOMPASS', 'ARIVE', 'LENDINGPAD', 'CALYX', 'BYTE', 'BLEND'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.1 LOS Integration Layer - Manual input of LOS decisions'],
    },
    [
      ['loan_009', 'SUSPEND', 'user_034', '2026-10-08'],
      ['loan_010', 'DENY', 'user_033', '2026-09-25'],
      ['loan_011', 'APPROVE', 'user_034', '2026-06-26'],
      ['loan_005', 'APPROVE', 'user_014', '2026-08-05'],
      ['loan_003', 'APPROVE', 'user_014', '2026-10-16'],
    ].map(([loanId, decision, by, date], i) => {
      const loan = loans.find((l) => l.id === loanId)
      return {
        id: `los_decision_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        losSystem: loan.losSystem,
        losLoanNumber: loan.losLoanNumber,
        decision,
        enteredByUserId: by,
        decidedAt: at(date, '20:00'),
        notes: decision === 'DENY' ? 'Adverse action notice generated in LOS (mock)' : null,
      }
    }),
  )

  const vrDefs = [
    [
      'loan_008',
      'VOE',
      'WORK_NUMBER',
      'RECEIVED',
      { employerName: 'Buckeye Analytics (Mock)', employmentStatus: 'ACTIVE', monthlyIncome: 10200 },
    ],
    [
      'loan_008',
      'VOA',
      'PLAID',
      'RECEIVED',
      { accountsCount: 2, totalBalance: 142500, averageBalance60Days: 131200 },
    ],
    ['loan_008', 'VOD', 'ACCOUNTCHEK', 'MISSING', null],
    [
      'loan_009',
      'VOE',
      'WORK_NUMBER',
      'MISMATCH',
      { employerName: 'Olentangy Media Holdings (Mock)', employmentStatus: 'ACTIVE', monthlyIncome: 6100 },
    ],
    [
      'loan_009',
      'VOI',
      'FINICITY',
      'RECEIVED',
      { verifiedMonthlyIncome: 6100, statedMonthlyIncome: 7400, varianceAmount: 1300 },
    ],
    [
      'loan_010',
      'VOD',
      'MX',
      'RECEIVED',
      { accountsCount: 1, totalBalance: 9800, monthlyDebtsVerified: 1450 },
    ],
    [
      'loan_011',
      'VOE',
      'WORK_NUMBER',
      'RECEIVED',
      { employerName: 'Ohio Valley Rail (Mock)', employmentStatus: 'ACTIVE', monthlyIncome: 8900 },
    ],
    ['loan_011', 'VOA', 'FINICITY', 'RECEIVED', { accountsCount: 3, totalBalance: 61200 }],
    [
      'loan_002',
      'VOE',
      'WORK_NUMBER',
      'RECEIVED',
      { employerName: 'Lone Star Logistics (Mock)', employmentStatus: 'ACTIVE', monthlyIncome: 11500 },
    ],
  ]
  const vrs = table(
    {
      path: '08-underwriting/verification-reports.json',
      module: 'Underwriting',
      entity: 'VerificationReport',
      description:
        'Manually imported verification reports (VOE / VOI / VOA / VOD) from Work Number, Plaid, Finicity, MX, AccountChek with alerts for missing verifications.',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        borrowerId: 'Borrower',
        importedByUserId: 'User',
        documentId: 'LoanDocument?',
      },
      enums: {
        verificationType: ['VOE', 'VOI', 'VOA', 'VOD'],
        provider: ['WORK_NUMBER', 'PLAID', 'FINICITY', 'MX', 'ACCOUNTCHEK'],
        status: ['RECEIVED', 'MISSING', 'MISMATCH'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.1 Verification Systems (VOE / VOI / VOA / VOD)'],
    },
    vrDefs.map(([loanId, type, provider, status, data], i) => {
      const loan = loans.find((l) => l.id === loanId)
      return {
        id: `verification_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        borrowerId: loan.primaryBorrowerId,
        verificationType: type,
        provider,
        status,
        data,
        missingAlertRaised: status === 'MISSING',
        importedByUserId: loan.processorId,
        documentId: type === 'VOE' ? docOf(loanId, 'VOE_REPORT') : null,
        importedAt: status === 'MISSING' ? null : at(addDays(dateOf(loan.createdAt), 18 + i), '15:00'),
        requestedAt: at(addDays(dateOf(loan.createdAt), 12), '15:00'),
      }
    }),
  )

  const frDefs = [
    [
      'loan_008',
      'FRAUD_GUARD',
      'LOW',
      [{ code: 'ADDRESS_VARIANCE', severity: 'LOW', description: 'Prior address formatting variance' }],
    ],
    [
      'loan_009',
      'DATAVERIFY',
      'HIGH',
      [
        {
          code: 'EMPLOYER_MISMATCH',
          severity: 'HIGH',
          description: 'Employer on application differs from VOE',
        },
        {
          code: 'INCOME_VARIANCE',
          severity: 'MEDIUM',
          description: 'Stated income 21% above verified income',
        },
      ],
    ],
    ['loan_010', 'FRAUD_GUARD', 'LOW', []],
    ['loan_011', 'DATAVERIFY', 'LOW', []],
  ]
  const frs = table(
    {
      path: '08-underwriting/fraud-reports.json',
      module: 'Underwriting',
      entity: 'FraudReport',
      description:
        'Fraud Guard / DataVerify reports uploaded manually; suspicious alerts are auto-flagged and trigger underwriter tasks on mismatches.',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        documentId: 'LoanDocument?',
        uploadedByUserId: 'User',
        triggeredTaskId: 'Task?',
      },
      enums: { provider: ['FRAUD_GUARD', 'DATAVERIFY'], overallRisk: ['LOW', 'MEDIUM', 'HIGH'] },
      sourceType: 'PDF',
      pdfRefs: ['5.1 Fraud & Compliance Tools - Fraud Guard / DataVerify'],
    },
    frDefs.map(([loanId, provider, risk, alerts], i) => {
      const loan = loans.find((l) => l.id === loanId)
      const up = at(addDays(dateOf(loan.createdAt), 25), '16:00')
      const tk =
        risk === 'HIGH'
          ? task({
              tenantId: loan.tenantId,
              title: 'Review fraud alerts: employer mismatch & income variance',
              taskTypeId: 'tasktype_underwriting',
              origin: 'SYSTEM_GENERATED',
              status: 'IN_PROGRESS',
              priorityLabel: 'URGENT',
              dueAt: at('2026-10-21', '20:00'),
              assignedUserId: loan.underwriterId,
              assignedTeamId: 'team_007',
              createdBy: 'SYSTEM',
              relatedModule: 'MORTGAGE',
              relatedEntityType: 'MORTGAGE_LOAN',
              relatedEntityId: loanId,
              createdAt: up,
            })
          : null
      return {
        id: `fraud_report_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        provider,
        overallRisk: risk,
        alerts,
        alertsCount: alerts.length,
        autoFlagged: alerts.some((a) => a.severity !== 'LOW'),
        documentId: docOf(loanId, 'FRAUD_REPORT'),
        uploadedByUserId: loan.processorId,
        triggeredTaskId: tk ? tk.id : null,
        uploadedAt: up,
      }
    }),
  )

  const ofacDefs = [
    ['loan_008', 'borrower', 'INITIAL', 'CLEAR', '2026-09-20', false],
    ['loan_009', 'borrower', 'INITIAL', 'POTENTIAL_MATCH', '2026-09-18', true],
    ['loan_009', 'borrower', 'RE_REVIEW', 'CLEARED_FALSE_POSITIVE', '2026-10-04', false],
    ['loan_010', 'borrower', 'INITIAL', 'CLEAR', '2026-08-20', false],
    ['loan_011', 'borrower', 'INITIAL', 'CLEAR', '2026-05-10', false],
    ['loan_011', 'borrower', 'PRE_FINAL_APPROVAL_RECHECK', 'CLEAR', '2026-06-25', false],
    ['loan_011', 'co', 'PRE_FINAL_APPROVAL_RECHECK', 'CLEAR', '2026-06-25', false],
  ]
  const ofacs = table(
    {
      path: '08-underwriting/ofac-screenings.json',
      module: 'Underwriting',
      entity: 'OfacScreening',
      description:
        'OFAC / sanctions screening entries; mandatory re-check before final approval; automatic block while flagged.',
      fk: { loanId: 'MortgageLoan^', tenantId: 'Tenant', checkedByUserId: 'User' },
      poly: [{ type: 'subjectType', id: 'subjectId' }],
      enums: {
        checkType: ['INITIAL', 'RE_REVIEW', 'PRE_FINAL_APPROVAL_RECHECK'],
        result: ['CLEAR', 'POTENTIAL_MATCH', 'CLEARED_FALSE_POSITIVE', 'CONFIRMED_MATCH'],
        subjectType: ['BORROWER', 'CO_BORROWER'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.1 OFAC / Sanctions Screening'],
    },
    ofacDefs.map(([loanId, who, checkType, result, date, block], i) => {
      const loan = loans.find((l) => l.id === loanId)
      return {
        id: `ofac_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        subjectType: who === 'co' ? 'CO_BORROWER' : 'BORROWER',
        subjectId: who === 'co' ? loan.coBorrowerIds[0] : loan.primaryBorrowerId,
        checkType,
        result,
        entryMethod: 'MANUAL',
        blockApplied: block,
        blockReleasedAt: block ? at('2026-10-04', '18:00') : null,
        checkedByUserId: loan.underwriterId,
        checkedAt: at(date, '15:00'),
      }
    }),
  )

  const amls = table(
    {
      path: '08-underwriting/aml-kyc-checks.json',
      module: 'Underwriting',
      entity: 'AmlKycCheck',
      description:
        'AML / KYC identity verification results, PEP and adverse media review fields, risk score and compliance flags.',
      fk: { loanId: 'MortgageLoan^', tenantId: 'Tenant', borrowerId: 'Borrower', reviewedByUserId: 'User' },
      enums: {
        identityVerificationResult: ['PASS', 'FAIL', 'REVIEW'],
        adverseMedia: ['NONE', 'FOUND_NOT_RELEVANT', 'FOUND_RELEVANT'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.1 AML / KYC'],
    },
    ['loan_008', 'loan_009', 'loan_010', 'loan_011'].map((loanId, i) => {
      const loan = loans.find((l) => l.id === loanId)
      const risky = loanId === 'loan_009'
      return {
        id: `aml_kyc_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        borrowerId: loan.primaryBorrowerId,
        identityVerificationResult: risky ? 'REVIEW' : 'PASS',
        pepMatch: false,
        adverseMedia: risky ? 'FOUND_NOT_RELEVANT' : 'NONE',
        riskScore: risky ? 72 : 12 + i * 5,
        complianceFlags: risky ? ['INCOME_SOURCE_REVIEW'] : [],
        reviewedByUserId: loan.underwriterId,
        reviewedAt: at(addDays(dateOf(loan.createdAt), 20), '17:00'),
      }
    }),
  )

  const flags = [
    [
      'loan_009',
      'FRAUD_REPORT',
      'FRAUD_REPORT',
      frs[1].id,
      'HIGH',
      'Employer mismatch between application and VOE',
      'OPEN',
    ],
    ['loan_009', 'VERIFICATION', 'VERIFICATION_REPORT', vrs[3].id, 'HIGH', 'VOE status MISMATCH', 'OPEN'],
    [
      'loan_009',
      'OFAC',
      'OFAC_SCREENING',
      ofacs[1].id,
      'HIGH',
      'OFAC potential match (later cleared as false positive)',
      'RESOLVED',
    ],
    [
      'loan_009',
      'AML_KYC',
      'AML_KYC_CHECK',
      amls[1].id,
      'MEDIUM',
      'Identity verification requires review',
      'ACKNOWLEDGED',
    ],
    [
      'loan_009',
      'AI_DOCUMENT_ANALYSIS',
      'DOCUMENT_EXTRACTION',
      null,
      'MEDIUM',
      'Round-dollar deposits detected on bank statement',
      'OPEN',
    ],
    [
      'loan_008',
      'VERIFICATION',
      'VERIFICATION_REPORT',
      vrs[2].id,
      'MEDIUM',
      'Missing VOD for reserves account',
      'OPEN',
    ],
    [
      'loan_010',
      'DTI_THRESHOLD',
      'MORTGAGE_LOAN',
      'loan_010',
      'HIGH',
      'Back-end DTI above program maximum',
      'RESOLVED',
    ],
    [
      'loan_006',
      'DTI_THRESHOLD',
      'MORTGAGE_LOAN',
      'loan_006',
      'HIGH',
      'Back-end DTI above program maximum',
      'RESOLVED',
    ],
    [
      'loan_002',
      'AI_DOCUMENT_ANALYSIS',
      'DOCUMENT_EXTRACTION',
      null,
      'LOW',
      'Large deposit requires explanation',
      'ACKNOWLEDGED',
    ],
    [
      'loan_001',
      'MISSING_DOCS',
      'MORTGAGE_LOAN',
      'loan_001',
      'MEDIUM',
      'Outstanding borrower documents beyond 7 days',
      'OPEN',
    ],
    [
      'loan_012',
      'MISSING_DOCS',
      'MORTGAGE_LOAN',
      'loan_012',
      'LOW',
      'Earnest money verification outstanding',
      'OPEN',
    ],
  ]
  const extractionRows = all('DocumentExtraction')
  table(
    {
      path: '08-underwriting/risk-flags.json',
      module: 'Underwriting',
      entity: 'RiskFlag',
      description:
        'Consolidated risk / compliance flags raised from fraud reports, verifications, OFAC, AML/KYC, AI document analysis, DTI thresholds and missing documents.',
      fk: { loanId: 'MortgageLoan^', tenantId: 'Tenant', resolvedByUserId: 'User?' },
      poly: [{ type: 'sourceEntityType', id: 'sourceEntityId' }],
      enums: {
        flagSource: [
          'FRAUD_REPORT',
          'VERIFICATION',
          'OFAC',
          'AML_KYC',
          'AI_DOCUMENT_ANALYSIS',
          'DTI_THRESHOLD',
          'MISSING_DOCS',
          'AUS',
        ],
        severity: ['LOW', 'MEDIUM', 'HIGH'],
        status: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['4.5 A Flag issues', '4.6 C Risk & Compliance Monitoring', '5.1 Fraud & Compliance Tools'],
    },
    flags.map(([loanId, flagSource, stype, sid, severity, description, status], i) => {
      const loan = loans.find((l) => l.id === loanId)
      const sourceId = sid || extractionRows.find((e) => e.loanId === loanId && e.fraudSignals.length)?.id
      return {
        id: `risk_flag_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        flagSource,
        sourceEntityType: stype,
        sourceEntityId: sourceId,
        severity,
        description,
        status,
        raisedAt: at(addDays(dateOf(loan.createdAt), 26), '15:00'),
        resolvedByUserId: status === 'RESOLVED' ? loan.underwriterId || loan.loanOfficerId : null,
        resolvedAt:
          status === 'RESOLVED' ? loan.deniedAt || loan.withdrawnAt || at('2026-10-04', '18:00') : null,
      }
    }),
  )

  table(
    {
      path: '08-underwriting/financial-assessments.json',
      module: 'Underwriting',
      entity: 'FinancialAssessment',
      description:
        'Income & scenario calculation snapshot per loan (DTI, LTV/CLTV, eligibility) with AI deal-improvement suggestions. Mock calculation - not financial advice.',
      fk: { loanId: 'MortgageLoan1^', tenantId: 'Tenant', aiExecutionLogId: 'AiExecutionLog' },
      enums: { eligibility: ['ELIGIBLE', 'REVIEW', 'INELIGIBLE'] },
      sourceType: 'PDF',
      pdfRefs: ['4.5 C Income & Scenario Calculation', '4.6 B Deal Structuring & Scenario Optimization'],
    },
    loans.map((loan, i) => {
      const th = THRESHOLDS[loan.loanType]
      const ltvUsed = loan.loanType === 'HELOC' ? loan.cltv : loan.ltv
      const elig =
        loan.backEndDti <= th.dti && ltvUsed <= th.ltv
          ? 'ELIGIBLE'
          : loan.backEndDti <= th.dti + 5 && ltvUsed <= th.ltv + 5
            ? 'REVIEW'
            : 'INELIGIBLE'
      const sugg =
        elig === 'INELIGIBLE'
          ? [
              'Pay down revolving debt to reduce back-end DTI',
              'Consider a lower loan amount or larger down payment',
              'Add an income-earning co-borrower',
            ]
          : loan.ltv > 80 && loan.loanType === 'CONVENTIONAL'
            ? ['Increase down payment to 20% to remove mortgage insurance']
            : ['No structural changes recommended']
      const logId = aiLog({
        tenantId: loan.tenantId,
        feature: 'AI_SCENARIO_CALCULATION',
        modelId: 'ai_model_003',
        entityType: 'MORTGAGE_LOAN',
        entityId: loan.id,
        decisionType: 'DEAL_STRUCTURING',
        inputs: `income ${loan.combinedMonthlyIncome}, debts ${loan.monthlyDebtObligations}, housing ${loan.totalMonthlyHousingPayment}`,
        reasoning: `Back-end DTI ${loan.backEndDti}% vs ${th.dti}% guideline; ${loan.loanType === 'HELOC' ? 'CLTV' : 'LTV'} ${ltvUsed}% vs ${th.ltv}%.`,
        output: `${elig}; ${sugg.length} suggestion(s)`,
        createdAt: addHours(loan.createdAt, 26),
        tokens: 1500,
      })
      return {
        id: `fin_assessment_${String(i + 1).padStart(3, '0')}`,
        loanId: loan.id,
        tenantId: loan.tenantId,
        totalMonthlyIncome: loan.combinedMonthlyIncome,
        monthlyDebtObligations: loan.monthlyDebtObligations,
        proposedHousingPayment: loan.totalMonthlyHousingPayment,
        frontEndDti: loan.frontEndDti,
        backEndDti: loan.backEndDti,
        ltv: loan.ltv,
        cltv: loan.cltv,
        guidelineMaxDti: th.dti,
        guidelineMaxLtv: th.ltv,
        eligibility: elig,
        improvementSuggestions: sugg,
        formulas: {
          ltv: 'loanAmount / propertyValue x 100',
          cltv: '(loanAmount + existingLienBalance) / propertyValue x 100',
          frontEndDti: 'totalMonthlyHousingPayment / combinedMonthlyIncome x 100',
          backEndDti: '(totalMonthlyHousingPayment + monthlyDebtObligations) / combinedMonthlyIncome x 100',
        },
        disclaimer: 'Mock calculation for UI testing only - not a credit decision or financial advice.',
        aiExecutionLogId: logId,
        calculatedAt: addHours(loan.createdAt, 26),
      }
    }),
  )

  // ---------------- loan entities (after lender assignment) ----------------
  for (const loan of loans)
    loan.updatedAt =
      loan.closedAt ||
      loan.withdrawnAt ||
      loan.deniedAt ||
      at('2026-10-' + String(14 + (Number(loan.id.slice(-2)) % 6)).padStart(2, '0'), '18:00')
  table(
    {
      path: '06-mortgage-crm/mortgage-loans.json',
      module: 'Mortgage CRM',
      entity: 'MortgageLoan',
      description:
        'Loan files (loan-file-centric processing OS). Calculated fields (LTV, CLTV, P&I, DTI) follow the formulas in DATA_RELATIONSHIPS.md. Rates are illustrative only.',
      fk: {
        tenantId: 'Tenant^',
        leadId: 'Lead1^',
        contactId: 'Contact',
        primaryBorrowerId: 'Borrower1^',
        coBorrowerIds: '[CoBorrower]',
        loanOfficerId: 'User^',
        processorId: 'User?',
        underwriterId: 'User?',
        teamId: 'Team',
        referralPartnerId: 'ReferralPartner?',
        pipelineId: 'Pipeline',
        pipelineStageId: 'PipelineStage',
        propertyId: 'Property?',
        transactionId: 'Transaction?',
        assignedLenderId: 'Lender?^',
        assignedLenderProductId: 'LenderProduct?',
      },
      enums: {
        status: [
          'PRE_QUALIFICATION',
          'PRE_APPROVED',
          'SCENARIO_ANALYSIS',
          'APPLICATION',
          'PROCESSING',
          'UNDERWRITING',
          'CONDITIONALLY_APPROVED',
          'SUSPENDED',
          'CLEAR_TO_CLOSE',
          'FUNDED',
          'CLOSED',
          'DENIED',
          'WITHDRAWN',
        ],
        currentMilestone: MILESTONES,
        loanPurpose: ['PURCHASE', 'REFINANCE', 'HELOC'],
        loanType: ['CONVENTIONAL', 'FHA', 'VA', 'HELOC', 'COMMERCIAL', 'JUMBO', 'NON_QM'],
        occupancy: ['PRIMARY_RESIDENCE', 'SECOND_HOME', 'INVESTMENT'],
        propertyType: ['SINGLE_FAMILY', 'CONDO', 'TOWNHOUSE', 'MULTI_FAMILY', 'MIXED_USE'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['5.1 Loan-file centric workflow', '2.2 Mortgage CRM Loan Milestones', '4.5 C DTI/LTV'],
    },
    loans,
  )
  table(
    {
      path: '06-mortgage-crm/borrowers.json',
      module: 'Mortgage CRM',
      entity: 'Borrower',
      description:
        'Primary borrower per loan (linked to the Contact master). Financial values are fictional.',
      fk: { tenantId: 'Tenant^', loanId: 'MortgageLoan1^', contactId: 'Contact^' },
      enums: {
        borrowerType: ['PRIMARY'],
        employmentType: ['W2_EMPLOYED', 'SELF_EMPLOYED', 'RETIRED', 'NOT_EMPLOYED'],
      },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['6.1 Borrower Portal', '4.5 A Extract income, employer, assets, liabilities'],
    },
    borrowers,
  )
  table(
    {
      path: '06-mortgage-crm/co-borrowers.json',
      module: 'Mortgage CRM',
      entity: 'CoBorrower',
      description:
        'Co-borrowers (co-customers). The PDF allows up to 4 people per portal; dataset caps at 3 co-borrowers + 1 primary.',
      fk: {
        tenantId: 'Tenant^',
        loanId: 'MortgageLoan^',
        primaryBorrowerId: 'Borrower^',
        contactId: 'Contact^',
      },
      enums: {
        relationshipToPrimary: ['SPOUSE', 'PARENT', 'SIBLING', 'PARTNER', 'OTHER'],
        employmentType: ['W2_EMPLOYED', 'SELF_EMPLOYED', 'RETIRED', 'NOT_EMPLOYED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['Layer 6 - Co Borrower Portal up to 4 person'],
    },
    coBorrowers,
  )
  table(
    {
      path: '06-mortgage-crm/loan-milestones.json',
      module: 'Mortgage CRM',
      entity: 'LoanMilestone',
      description:
        'Seven PDF loan milestones per loan (auto/manual trigger) with completion timestamps and the auto-trigger flags (borrower messaging, realtor update, internal tasks).',
      fk: { loanId: 'MortgageLoan^', tenantId: 'Tenant', completedByUserId: 'User?' },
      enums: {
        milestoneKey: MILESTONES,
        status: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED', 'STOPPED', 'CANCELLED'],
        triggerMode: ['AUTO', 'MANUAL'],
      },
      sourceType: 'PDF',
      pdfRefs: ['2.2 Mortgage CRM - Loan Milestones (Auto/Manual Trigger)'],
    },
    milestones.map((m, i) => ({ id: `loan_milestone_${String(i + 1).padStart(3, '0')}`, ...m })),
  )

  table(
    {
      path: '09-lender-management/lender-matches.json',
      module: 'Lender Management',
      entity: 'LenderMatch',
      description:
        'Lender Matching Engine results per loan x lender (best product), auto-populated filters, eligibility, failed rules, rank and assignment status.',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        lenderId: 'Lender^',
        lenderProductId: 'LenderProduct^',
        assignedByUserId: 'User?',
      },
      enums: {
        status: [
          'SUGGESTED',
          'ELIGIBLE',
          'INELIGIBLE',
          'SUBMITTED',
          'APPROVED',
          'DECLINED',
          'REMOVED_BY_PROCESSOR',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.2 Lender Matching Engine', '4.5 A AI suggest Lenders - Processor can modify'],
    },
    matches.map((m, i) => ({ id: `lender_match_${String(i + 1).padStart(3, '0')}`, ...m })),
  )

  const subs = [
    ['loan_001', 'lender_002', '2026-10-02', 'PENDING', null],
    ['loan_002', 'lender_001', '2026-09-12', 'CONDITIONALLY_APPROVED', '2026-09-24'],
    ['loan_003', 'lender_004', '2026-08-28', 'APPROVED', '2026-09-08'],
    ['loan_005', 'lender_002', '2026-06-30', 'WITHDRAWN', '2026-07-02'],
    ['loan_005', 'lender_003', '2026-07-03', 'APPROVED', '2026-07-15'],
    ['loan_012', 'lender_009', '2026-10-08', 'PENDING', null],
    ['loan_013', 'lender_007', '2026-10-15', 'PRE_APPROVAL_ISSUED', '2026-10-16'],
  ]
  const submissions = table(
    {
      path: '09-lender-management/lender-submissions.json',
      module: 'Lender Management',
      entity: 'LenderSubmission',
      description:
        'Lender submissions with outcome and turnaround - the basis of the lender submission/success report and lender performance ranking.',
      fk: { loanId: 'MortgageLoan^', tenantId: 'Tenant', lenderId: 'Lender^', submittedByUserId: 'User' },
      enums: {
        outcome: [
          'PENDING',
          'APPROVED',
          'CONDITIONALLY_APPROVED',
          'DECLINED',
          'WITHDRAWN',
          'PRE_APPROVAL_ISSUED',
        ],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.2 Lender submission/success report', '4.5 F Lender Performance Intelligence'],
    },
    subs.map(([loanId, lenderId, date, outcome, resp], i) => {
      const loan = loans.find((l) => l.id === loanId)
      return {
        id: `lender_submission_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        lenderId,
        submittedByUserId: loan.processorId || loan.loanOfficerId,
        submittedAt: at(date, '16:00'),
        outcome,
        respondedAt: resp ? at(resp, '19:00') : null,
        turnaroundDays: resp ? daysBetween(at(date, '16:00'), at(resp, '19:00')) : null,
        notes: outcome === 'WITHDRAWN' ? 'Withdrawn by processor - turn times exceeded closing date' : null,
      }
    }),
  )
  table(
    {
      path: '09-lender-management/lender-performance-scores.json',
      module: 'Lender Management',
      entity: 'LenderPerformanceScore',
      description:
        'Lender relation scoring and AI ranking by deal type, computed from lender-submissions.json in this dataset.',
      fk: { lenderId: 'Lender1^', tenantId: 'Tenant', aiExecutionLogId: 'AiExecutionLog' },
      sourceType: 'PDF',
      pdfRefs: ['5.2 Lender relation scoring', '4.5 F Rank lenders by deal type and efficiency'],
    },
    LENDERS.map(([lid, tenantId, , , , , rel], i) => {
      const s = submissions.filter((x) => x.lenderId === lid)
      const approved = s.filter((x) =>
        ['APPROVED', 'CONDITIONALLY_APPROVED', 'PRE_APPROVAL_ISSUED'].includes(x.outcome),
      ).length
      const decided = s.filter((x) => x.outcome !== 'PENDING').length
      const tat = s.filter((x) => x.turnaroundDays !== null)
      const logId = aiLog({
        tenantId,
        feature: 'AI_LENDER_RANKING',
        modelId: 'ai_model_004',
        entityType: 'LENDER',
        entityId: lid,
        decisionType: 'LENDER_RANKING',
        inputs: `${s.length} submissions`,
        reasoning: 'Weighted approval rate, turnaround and relation score.',
        output: `Relation score ${rel}`,
        createdAt: at('2026-10-01', '06:00'),
        tokens: 600,
      })
      return {
        id: `lender_score_${String(i + 1).padStart(3, '0')}`,
        lenderId: lid,
        tenantId,
        period: '2026-YTD',
        submissions: s.length,
        approvals: approved,
        approvalRatePercent: decided ? pct(approved, decided) : null,
        avgTurnaroundDays: tat.length ? r2(tat.reduce((a, b) => a + b.turnaroundDays, 0) / tat.length) : null,
        relationScore: rel,
        aiRankByDealType: { PURCHASE: (i % 3) + 1, REFINANCE: ((i + 1) % 3) + 1 },
        aiExecutionLogId: logId,
        computedAt: at('2026-10-01', '06:00'),
      }
    }),
  )
  table(
    {
      path: '09-lender-management/lender-ae-contacts.json',
      module: 'Lender Management',
      entity: 'LenderAeContact',
      description: 'Account Executive (AE) contacts at each lender.',
      fk: { lenderId: 'Lender^', tenantId: 'Tenant' },
      sourceType: 'PDF',
      pdfRefs: ['5.2 AE Contact'],
    },
    LENDERS.flatMap(([lid, tenantId, name], i) =>
      [
        ['Jamie', 'Lowell'],
        ['Priyanka', 'Sethi'],
        ['Tom', 'Becker'],
        ['Ana', 'Ruiz'],
        ['Chris', 'Doyle'],
        ['Mei', 'Tanaka'],
        ['Rob', 'Ellison'],
        ['Kara', 'Voss'],
        ['Luis', 'Aranda'],
        ['Dee', 'Morgan'],
        ['Sam', 'Ochoa'],
      ]
        .slice(i, i + 1)
        .map(([f, l]) => ({
          id: `lender_ae_${String(i + 1).padStart(3, '0')}`,
          lenderId: lid,
          tenantId,
          fullName: `${f} ${l}`,
          title: 'Account Executive',
          email: mail(f, l, `${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`),
          phone: phone(),
          territory: (LENDERS[i][5] || []).join(', '),
          isPrimary: true,
        })),
    ),
  )
  table(
    {
      path: '09-lender-management/lender-guidelines.json',
      module: 'Lender Management',
      entity: 'LenderGuideline',
      description: 'Underwriting guideline documents and summaries per lender.',
      fk: { lenderId: 'Lender^', tenantId: 'Tenant', uploadedByUserId: 'User' },
      enums: { category: ['CREDIT', 'INCOME', 'ASSETS', 'PROPERTY', 'PROGRAM_OVERLAYS'] },
      sourceType: 'PDF',
      pdfRefs: ['5.2 Underwriting guidelines'],
    },
    LENDERS.map(([lid, tenantId, name], i) => ({
      id: `lender_guideline_${String(i + 1).padStart(3, '0')}`,
      lenderId: lid,
      tenantId,
      title: `${name} - ${['Credit overlays', 'Self-employed income', 'Gift funds policy', 'Condo review', 'Program overlays'][i % 5]} (mock)`,
      category: ['CREDIT', 'INCOME', 'ASSETS', 'PROPERTY', 'PROGRAM_OVERLAYS'][i % 5],
      documentUrl: fileUrl(`guidelines/${lid}.pdf`),
      effectiveDate: addDays('2026-01-01', i * 21),
      summary: 'Fictional guideline summary used for UI testing.',
      uploadedByUserId: { tenant_001: 'user_014', tenant_004: 'user_043', tenant_006: 'user_060' }[tenantId],
    })),
  )
  table(
    {
      path: '09-lender-management/lender-filter-presets.json',
      module: 'Lender Management',
      entity: 'LenderFilterPreset',
      description: 'Saved Lender Matching Engine filter presets per user.',
      fk: { userId: 'User^', tenantId: 'Tenant' },
      sourceType: 'PDF',
      pdfRefs: ['5.2 Saved Presets'],
    },
    [
      [
        'user_012',
        'tenant_001',
        'CO conventional 80% LTV',
        { loanType: 'CONVENTIONAL', state: 'CO', maxLtv: 80, minCreditScore: 700 },
      ],
      [
        'user_013',
        'tenant_001',
        'FHA first-time buyers',
        { loanType: 'FHA', occupancy: 'PRIMARY_RESIDENCE', minCreditScore: 600 },
      ],
      [
        'user_014',
        'tenant_001',
        'HELOC up to 85% CLTV',
        { loanType: 'HELOC', transactionType: 'HELOC', maxLtv: 85 },
      ],
      ['user_041', 'tenant_004', 'IL condos', { propertyType: 'CONDO', state: 'IL' }],
      [
        'user_061',
        'tenant_006',
        'AZ purchase standard',
        { state: 'AZ', transactionType: 'PURCHASE', loanType: 'CONVENTIONAL' },
      ],
    ].map(([userId, tenantId, name, filters], i) => ({
      id: `lender_preset_${String(i + 1).padStart(3, '0')}`,
      userId,
      tenantId,
      name,
      filters,
      isShared: i === 2,
      createdAt: at(addDays('2026-05-01', i * 15), '15:00'),
    })),
  )

  // LO profiles
  table(
    {
      path: '06-mortgage-crm/loan-officer-profiles.json',
      module: 'Mortgage CRM',
      entity: 'LoanOfficerProfile',
      description:
        'Loan officer profile data (licensing, routing weight, capacity) used by routing and performance views.',
      fk: { userId: 'User1^', tenantId: 'Tenant' },
      sourceType: 'INFERRED',
      pdfRefs: ['2.1 Lead Routing Logic (performance-based)', '7.3 Team performance dashboards'],
    },
    ['user_012', 'user_013', 'user_031', 'user_041', 'user_061', 'user_071'].map((uid, i) => {
      const u = users.find((x) => x.id === uid)
      const mine = loans.filter((l) => l.loanOfficerId === uid)
      return {
        id: `lo_profile_${String(i + 1).padStart(3, '0')}`,
        userId: uid,
        tenantId: u.tenantId,
        nmlsId: `MOCK-NMLS-${55500 + i}`,
        licensedStates: [
          {
            tenant_001: ['CO', 'TX', 'GA'],
            tenant_003: ['OH', 'KY'],
            tenant_004: ['IL', 'WI'],
            tenant_006: ['AZ'],
            tenant_007: ['NH', 'MA'],
          }[u.tenantId],
        ].flat(),
        routingWeight: [1.2, 1.0, 1.0, 1.0, 1.0, 1.0][i],
        maxActiveLeads: 40,
        isAcceptingLeads: u.tenantId !== 'tenant_007',
        activeLoanCount: mine.filter((l) => !l.closedAt && !l.withdrawnAt && !l.deniedAt).length,
        closedLoanCountYtd: mine.filter((l) => l.closedAt).length,
        avgSpeedToLeadMinutes: [4, 7, 6, 9, 12, 15][i],
      }
    }),
  )

  // scenarios
  const scen = [
    ['loan_001', '30-year fixed (selected)', 360000, 6.625, 360, true],
    ['loan_001', '15-year fixed', 360000, 5.875, 180, false],
    ['loan_004', 'HELOC $80k, 20-year draw/repay (selected)', 80000, 8.5, 240, true],
    ['loan_004', 'Cash-out refinance alternative $392k', 392000, 6.75, 360, false],
    ['loan_007', '25-year amortization (selected)', 840000, 7.25, 300, true],
    ['loan_007', '20-year amortization', 840000, 7.0, 240, false],
    ['loan_013', 'FHA 3.5% down (selected)', 270200, 6.125, 360, true],
    ['loan_013', 'Conventional 97 (3% down)', 271600, 6.5, 360, false],
  ]
  table(
    {
      path: '06-mortgage-crm/loan-scenarios.json',
      module: 'Mortgage CRM',
      entity: 'LoanScenario',
      description:
        'Loan Selection & Scenario Analysis options with calculated P&I for comparison. Illustrative only - no rate quotes.',
      fk: { loanId: 'MortgageLoan^', tenantId: 'Tenant', createdByUserId: 'User' },
      sourceType: 'PDF_AND_INFERRED',
      pdfRefs: ['2.2 Loan Selection & Scenario Analysis', '4.5 C Recommend better loan structuring options'],
    },
    scen.map(([loanId, name, amount, rate, term, selected], i) => {
      const loan = loans.find((l) => l.id === loanId)
      return {
        id: `loan_scenario_${String(i + 1).padStart(3, '0')}`,
        loanId,
        tenantId: loan.tenantId,
        name,
        loanAmount: amount,
        illustrativeRatePercent: rate,
        termMonths: term,
        monthlyPrincipalAndInterest: pmt(amount, rate, term),
        totalInterestOverTerm: r2(pmt(amount, rate, term) * term - amount),
        isSelected: selected,
        createdByUserId: loan.loanOfficerId,
        createdAt: addHours(loan.createdAt, 4 + i),
      }
    }),
  )

  const ret = []
  for (const [loanId, closed] of [
    ['loan_005', '2026-08-14'],
    ['loan_011', '2026-06-30'],
  ]) {
    const loan = loans.find((l) => l.id === loanId)
    ;[
      ['REFI_CHECK_IN', 60],
      ['REFERRAL_ASK', 30],
      ['ANNUAL_REVIEW', 365],
    ].forEach(([type, d]) => {
      const due = addDays(closed, d)
      const doneRefi = loanId === 'loan_005' && type === 'REFI_CHECK_IN'
      const status = doneRefi ? 'COMPLETED' : due < '2026-10-20' ? 'COMPLETED' : 'SCHEDULED'
      const tk = task({
        tenantId: loan.tenantId,
        title: `Post-close: ${type.replace(/_/g, ' ').toLowerCase()} - ${loan.loanNumber}`,
        taskTypeId: 'tasktype_follow_up_call',
        origin: 'MORTGAGE',
        status: status === 'COMPLETED' ? 'COMPLETED' : 'NEW',
        priorityLabel: 'LOW',
        dueAt: at(due, '16:00'),
        assignedUserId: loan.loanOfficerId,
        assignedTeamId: loan.teamId,
        createdBy: 'WORKFLOW',
        relatedModule: 'MORTGAGE',
        relatedEntityType: 'MORTGAGE_LOAN',
        relatedEntityId: loanId,
        createdAt: loan.closedAt,
        completedAt: status === 'COMPLETED' ? at(due, '17:00') : null,
        visibleFrom: at(addDays(due, -3), '00:00'),
        completionNote: doneRefi
          ? 'Borrower interested in rate review - created refinance lead lead_015'
          : null,
      })
      ret.push({
        loanId,
        tenantId: loan.tenantId,
        playbookStep: type,
        scheduledFor: due,
        status,
        taskId: tk.id,
        resultingLeadId: doneRefi ? 'lead_015' : null,
        ownerUserId: loan.loanOfficerId,
      })
    })
  }
  table(
    {
      path: '06-mortgage-crm/retention-schedules.json',
      module: 'Mortgage CRM',
      entity: 'RetentionSchedule',
      description:
        'Post-close retention playbook (annual review, refi check-in, referral ask scheduling) for closed loans.',
      fk: {
        loanId: 'MortgageLoan^',
        tenantId: 'Tenant',
        taskId: 'Task1',
        resultingLeadId: 'Lead?',
        ownerUserId: 'User',
      },
      enums: {
        playbookStep: ['ANNUAL_REVIEW', 'REFI_CHECK_IN', 'REFERRAL_ASK'],
        status: ['SCHEDULED', 'COMPLETED', 'SKIPPED'],
      },
      sourceType: 'PDF',
      pdfRefs: ['5.1 Post-close retention playbook'],
    },
    ret.map((r, i) => ({ id: `retention_${String(i + 1).padStart(3, '0')}`, ...r })),
  )

  // audit + notifications for key mortgage events
  for (const m of matches.filter((x) => x.assignedByUserId))
    audit({
      tenantId: m.tenantId,
      actorUserId: m.assignedByUserId,
      action: 'LENDER_ASSIGNED',
      entityType: 'MORTGAGE_LOAN',
      entityId: m.loanId,
      changes: [{ field: 'assignedLenderId', oldValue: null, newValue: m.lenderId }],
      occurredAt: m.assignedAt,
    })
  audit({
    tenantId: 'tenant_001',
    actorUserId: 'user_014',
    action: 'LENDER_MATCH_REMOVED',
    entityType: 'MORTGAGE_LOAN',
    entityId: 'loan_001',
    changes: [{ field: 'lenderShortlist', oldValue: 'lender_005', newValue: null }],
    occurredAt: at('2026-09-20', '15:30'),
  })
  for (const d of docs.filter((x) => x.uploadedAt && x.loanId === 'loan_001'))
    audit({
      tenantId: d.tenantId,
      actorType: d.uploadedByType === 'USER' ? 'USER' : 'PORTAL_ACCOUNT',
      actorUserId: d.uploadedByType === 'USER' ? d.uploadedById : null,
      action: 'DOCUMENT_UPLOADED',
      entityType: 'LOAN_DOCUMENT',
      entityId: d.id,
      changes: [{ field: 'status', oldValue: 'REQUESTED', newValue: 'UPLOADED' }],
      occurredAt: d.uploadedAt,
    })
  for (const loan of loans.filter((l) => ['loan_009', 'loan_010', 'loan_003'].includes(l.id))) {
    const nst = { loan_009: 'SUSPENDED', loan_010: 'DENIED', loan_003: 'CLEAR_TO_CLOSE' }[loan.id]
    audit({
      tenantId: loan.tenantId,
      actorUserId: loan.underwriterId || loan.processorId,
      action: 'LOAN_STATUS_CHANGED',
      entityType: 'MORTGAGE_LOAN',
      entityId: loan.id,
      changes: [{ field: 'status', oldValue: 'UNDERWRITING', newValue: nst }],
      occurredAt: loan.deniedAt || at(loan.id === 'loan_003' ? '2026-10-16' : '2026-10-08', '19:35'),
    })
    notify({
      tenantId: loan.tenantId,
      recipientId: loan.loanOfficerId,
      priority: nst === 'CLEAR_TO_CLOSE' ? 'NORMAL' : 'HIGH',
      type: 'LOAN_STATUS_CHANGED',
      title: `${loan.loanNumber} is now ${nst.replace(/_/g, ' ')}`,
      body: 'Open the loan file for details.',
      sourceEntityType: 'MORTGAGE_LOAN',
      sourceEntityId: loan.id,
      createdAt: at(
        loan.id === 'loan_003' ? '2026-10-16' : loan.id === 'loan_009' ? '2026-10-08' : '2026-09-25',
        '19:40',
      ),
      readAt: loan.id === 'loan_009' ? null : at('2026-10-17', '13:00'),
    })
  }
}
