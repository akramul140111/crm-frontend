import { FileQuestionIcon } from 'lucide-react'
import { EmptyResults } from '@/components/admin/empty-results'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { formatDate, humanize } from '@/features/super-admin/platform-control/shared/format'
import { addressLine, type LeadDetail } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import {
  FieldGrid,
  MiniTable,
  SectionCard,
  Status,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { useLoanLender } from '@/features/team-admin/leads-crm/lead-detail/use-loan-lender'
import { loanFactsOf, matchProduct } from '@/features/team-admin/partners/lender-matching'
import { usd } from '@/features/team-admin/people/users/format'
import { useAppSelector } from '@/redux/hooks'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'

const percent = (value: number | null | undefined) => (value == null ? null : `${value}%`)

/**
 * The parts of a loan, one for each tab of the lead page: the loan itself, the lenders and the underwriting, the documents
 * and the checks on them, and the milestones.
 */
export type MortgageGroup = 'loan' | 'lenders' | 'documents' | 'milestones'

const MORTGAGE_GROUP: Record<string, MortgageGroup> = {
  'loan-requirements': 'loan',
  'subject-property': 'loan',
  borrowers: 'loan',
  scenarios: 'loan',
  conditions: 'lenders',
  lenders: 'lenders',
  underwriting: 'lenders',
  documents: 'documents',
  verification: 'documents',
  compliance: 'documents',
  milestones: 'milestones',
}

/** What a tab says when the lead has no loan file yet, so a tab is never blank. */
const NO_LOAN: Record<Exclude<MortgageGroup, 'loan'>, string> = {
  lenders: 'Lender matches, conditions and the underwriting result appear once there is a loan file.',
  documents: 'The documents, verifications and compliance checks appear once there is a loan file.',
  milestones: 'The loan milestones appear once there is a loan file.',
}

/**
 * The Mortgage side of a lead's page: what the borrower is asking for, the property, the people on the loan, the scenarios
 * and lender matches, conditions, documents, verifications, compliance checks and the underwriting result. A lead that has
 * not become a loan yet shows only what is known so far.
 */
export function MortgageSections({
  lead,
  detail,
  nameOf,
  group,
  only,
  scope,
}: {
  group: MortgageGroup
  /** Shows exactly these sections (by id) instead of the sections of the group: the loan file page picks its own. */
  only?: readonly string[]
  scope: TenantLeads
  lead: LeadRecord
  detail: LeadDetail
  nameOf: (userId: string | null | undefined) => string
}) {
  const m = detail.mortgage
  // The lender chosen on this page (or already given to the loan), not only the one in the sample file.
  const partners = useAppSelector(selectPartnersState)
  const { canAssign, current, currentLender, assign } = useLoanLender(lead, scope, m?.loan.id ?? null)
  if (!m && group !== 'loan') {
    return <EmptyResults icon={FileQuestionIcon} title="No loan file yet" description={NO_LOAN[group]} />
  }
  if (!m) {
    return (
      <SectionCard
        id="loan-requirements"
        title="Loan requirements"
        description="There is no loan file for this lead yet. It starts when the borrower applies."
      >
        <FieldGrid
          items={[
            { label: 'Looking to', value: humanize(lead.intent) },
            {
              label: 'Estimated loan amount',
              value: lead.estimatedValue == null ? null : usd(lead.estimatedValue),
            },
            {
              label: 'Expected revenue',
              value: lead.estimatedRevenue == null ? null : usd(lead.estimatedRevenue),
            },
            { label: 'Credit score', value: null },
          ]}
        />
      </SectionCard>
    )
  }
  const { loan, borrower } = m
  const show = (id: string) => (only ? only.includes(id) : MORTGAGE_GROUP[id] === group)
  const openConditions = m.conditions.filter((c) =>
    ['OPEN', 'REQUESTED', 'SUBMITTED', 'REJECTED'].includes(c.status),
  )
  const compliance = [
    ...m.kyc.map((k) => ({
      id: k.id,
      check: 'KYC verification',
      status: k.identityVerificationResult,
      when: k.reviewedAt,
      detail: `Risk score ${k.riskScore}`,
    })),
    ...m.ofac.map((o) => ({
      id: o.id,
      check: `OFAC screening (${humanize(o.checkType)})`,
      status: o.result,
      when: o.checkedAt,
      detail: o.blockApplied ? 'Block applied' : 'No block',
    })),
    ...m.fraud.map((f) => ({
      id: f.id,
      check: 'Fraud report',
      status: f.overallRisk,
      when: f.uploadedAt,
      detail: `${f.alertsCount} ${f.alertsCount === 1 ? 'alert' : 'alerts'}`,
    })),
  ]

  return (
    <>
      {show('loan-requirements') && (
        <SectionCard
          id="loan-requirements"
          title="Loan requirements"
          description={`${loan.loanNumber} · ${humanize(loan.status)}`}
        >
          <FieldGrid
            items={[
              { label: 'Loan amount requested', value: usd(loan.loanAmount) },
              { label: 'Purpose', value: humanize(loan.loanPurpose) },
              { label: 'Loan type', value: humanize(loan.loanType) },
              { label: 'Loan program', value: humanize(loan.loanProgram) },
              {
                label: 'Rate (illustrative)',
                value:
                  loan.interestRatePercent == null
                    ? null
                    : `${loan.interestRatePercent}% ${humanize(loan.rateType).toLowerCase()}`,
              },
              { label: 'Term', value: loan.termMonths ? `${loan.termMonths / 12} years` : null },
              { label: 'LTV (loan to value)', value: percent(loan.ltv) },
              { label: 'DTI (debt to income)', value: percent(loan.backEndDti) },
              { label: 'Credit score', value: loan.qualifyingCreditScore },
              { label: 'Monthly income', value: usd(loan.combinedMonthlyIncome) },
              { label: 'Monthly debts', value: usd(loan.monthlyDebtObligations) },
              { label: 'Monthly housing payment', value: usd(loan.totalMonthlyHousingPayment) },
            ]}
          />
        </SectionCard>
      )}

      {show('subject-property') && (
        <SectionCard id="subject-property" title="Property">
          <FieldGrid
            items={[
              { label: 'Address', value: addressLine(loan.subjectPropertyAddress) },
              { label: 'Property type', value: humanize(loan.propertyType) },
              { label: 'Occupancy', value: humanize(loan.occupancy) },
              { label: 'Property value', value: usd(loan.propertyValue) },
              { label: 'Purchase price', value: loan.purchasePrice == null ? null : usd(loan.purchasePrice) },
              {
                label: 'Down payment',
                value:
                  loan.downPayment == null ? null : `${usd(loan.downPayment)} (${loan.downPaymentPercent}%)`,
              },
              { label: 'Estimated closing costs', value: usd(loan.estimatedClosingCosts) },
              { label: 'Cash to close', value: usd(loan.estimatedCashToClose) },
              {
                label: 'Application date',
                value: loan.applicationDate ? formatDate(loan.applicationDate) : null,
              },
              {
                label: 'Expected closing',
                value: loan.expectedClosingDate ? formatDate(loan.expectedClosingDate) : null,
              },
              { label: 'Loan officer', value: nameOf(loan.loanOfficerId) },
              { label: 'Processor', value: nameOf(loan.processorId) },
            ]}
          />
        </SectionCard>
      )}

      {show('borrowers') && (
        <SectionCard id="borrowers" title="Borrowers">
          <MiniTable
            caption="Borrowers"
            rows={[
              ...(borrower
                ? [{ id: borrower.id, name: borrower.fullName, role: 'Primary borrower', b: borrower }]
                : []),
              ...m.coBorrowers.map((c) => ({
                id: c.id,
                name: c.fullName,
                role: humanize(c.relationshipToPrimary),
                b: c,
              })),
            ]}
            getKey={(r) => r.id}
            empty="No borrowers on this loan."
            columns={[
              { header: 'Name', cell: (r) => <span className="font-medium">{r.name}</span> },
              { header: 'Role', cell: (r) => r.role },
              { header: 'Employment', cell: (r) => `${humanize(r.b.employmentType)}, ${r.b.employerName}` },
              { header: 'Monthly income', cell: (r) => usd(r.b.monthlyIncome), className: 'tabular-nums' },
              { header: 'Credit score', cell: (r) => r.b.creditScore, className: 'tabular-nums' },
            ]}
          />
          {borrower && (
            <p className="text-muted-foreground text-xs">
              {borrower.isFirstTimeBuyer ? 'First-time buyer. ' : ''}
              {borrower.isVeteran ? 'Veteran. ' : ''}
              Credit score source: {humanize(borrower.creditScoreSource)}.
            </p>
          )}
        </SectionCard>
      )}

      {show('scenarios') && (
        <SectionCard id="scenarios" title="Loan scenarios">
          <MiniTable
            caption="Loan scenarios"
            rows={m.scenarios}
            getKey={(s) => s.id}
            empty="No scenarios have been run."
            columns={[
              {
                header: 'Scenario',
                cell: (s) => (
                  <span className="font-medium">
                    {s.name}
                    {s.isSelected && <span className="text-success ml-2 text-xs font-normal">Selected</span>}
                  </span>
                ),
              },
              { header: 'Amount', cell: (s) => usd(s.loanAmount), className: 'tabular-nums' },
              { header: 'Rate', cell: (s) => `${s.illustrativeRatePercent}%`, className: 'tabular-nums' },
              { header: 'Term', cell: (s) => `${s.termMonths / 12} years` },
              {
                header: 'Monthly P&I',
                cell: (s) => usd(s.monthlyPrincipalAndInterest),
                className: 'tabular-nums',
              },
            ]}
          />
        </SectionCard>
      )}

      {show('conditions') && (
        <SectionCard
          id="conditions"
          title="Condition tracking"
          description={
            m.conditions.length === 0 ? undefined : `${openConditions.length} open of ${m.conditions.length}`
          }
        >
          <MiniTable
            caption="Conditions"
            rows={m.conditions}
            getKey={(c) => c.id}
            empty="No conditions on this loan."
            columns={[
              { header: 'Condition', cell: (c) => <span className="font-medium">{c.description}</span> },
              { header: 'Category', cell: (c) => humanize(c.category) },
              { header: 'Status', cell: (c) => <Status value={c.status} /> },
              { header: 'Due', cell: (c) => (c.dueDate ? formatDate(c.dueDate) : 'No date') },
              { header: 'Assigned to', cell: (c) => nameOf(c.ownerUserId) },
            ]}
          />
        </SectionCard>
      )}

      {show('lenders') && (
        <SectionCard
          id="lenders"
          title="AI recommended lenders"
          description="Lenders that fit the loan, best match first. A match is a suggestion, not an approval."
        >
          <MiniTable
            caption="Recommended lenders"
            rows={m.matches}
            getKey={(r) => r.id}
            empty="No lender matches yet."
            columns={[
              { header: 'Lender', cell: (r) => <span className="font-medium">{r.lender}</span> },
              { header: 'Match score', cell: (r) => `${r.score}%`, className: 'tabular-nums' },
              { header: 'Program', cell: (r) => r.program ?? 'Not set' },
              {
                header: 'Fit',
                cell: (r) => (r.eligible ? <Status value="ELIGIBLE" /> : <Status value="FAILED" />),
              },
              { header: 'Status', cell: (r) => <Status value={r.status} /> },
              {
                header: 'Action',
                cell: (r) => {
                  if (current?.productId === r.productId) return <Badge variant="secondary">Assigned</Badge>
                  const lender = partners.lenders.find(
                    (l) => l.id === r.lenderId && l.tenantId === lead.tenantId,
                  )
                  const product = partners.products.find(
                    (p) => p.id === r.productId && p.lenderId === r.lenderId,
                  )
                  // The loan is checked again against the lender and product as they are now.
                  const fits =
                    lender && product && matchProduct(loanFactsOf(m.loan), product, lender).eligible
                  if (!fits) return <span className="text-muted-foreground text-xs">Not eligible</span>
                  if (!canAssign) return null
                  return (
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Assign ${lender.name}, ${product.name}`}
                      onClick={() => assign(lender, product)}
                    >
                      {current ? 'Reassign' : 'Assign'}
                    </Button>
                  )
                },
              },
            ]}
          />
          {currentLender && (
            <p className="text-muted-foreground text-xs">Assigned lender: {currentLender.name}.</p>
          )}
        </SectionCard>
      )}

      {show('documents') && (
        <SectionCard
          id="documents"
          title="Documents vault"
          description={
            m.checklist.total > 0
              ? `${m.checklist.completed} of ${m.checklist.total} checklist items received`
              : undefined
          }
        >
          {m.checklist.total > 0 && (
            <div className="flex flex-col gap-1.5">
              <Progress value={m.checklist.percent} aria-label="Document checklist progress" />
              {m.checklist.nextStep && (
                <p className="text-muted-foreground text-xs">
                  Next step for the borrower: {m.checklist.nextStep}.
                </p>
              )}
            </div>
          )}
          <MiniTable
            caption="Documents"
            rows={m.documents}
            getKey={(d) => d.id}
            empty="No documents yet."
            columns={[
              { header: 'Document', cell: (d) => <span className="font-medium">{d.title}</span> },
              { header: 'Status', cell: (d) => <Status value={d.status} /> },
              {
                header: 'OCR',
                cell: (d) =>
                  d.extraction
                    ? `${Math.round(d.extraction.completenessScore * 100)}% extracted`
                    : 'Not read',
              },
              { header: 'Classification', cell: (d) => humanize(d.type) },
              { header: 'Added', cell: (d) => (d.uploadedAt ? formatDate(d.uploadedAt) : 'Requested') },
            ]}
          />
        </SectionCard>
      )}

      {show('verification') && (
        <SectionCard id="verification" title="Income, employment & asset verification">
          <MiniTable
            caption="Verifications"
            rows={m.verifications}
            getKey={(v) => v.id}
            empty="No verifications have been ordered."
            columns={[
              {
                header: 'Verification',
                cell: (v) => <span className="font-medium">{v.verificationType}</span>,
              },
              { header: 'Status', cell: (v) => <Status value={v.status} /> },
              { header: 'Provider', cell: (v) => humanize(v.provider) },
              { header: 'Last updated', cell: (v) => formatDate(v.importedAt ?? v.requestedAt) },
            ]}
          />
        </SectionCard>
      )}

      {show('compliance') && (
        <SectionCard id="compliance" title="Fraud & compliance">
          <MiniTable
            caption="Fraud and compliance checks"
            rows={compliance}
            getKey={(c) => c.id}
            empty="No fraud or compliance checks have run yet."
            columns={[
              { header: 'Check', cell: (c) => <span className="font-medium">{c.check}</span> },
              { header: 'Status', cell: (c) => <Status value={c.status} /> },
              { header: 'Detail', cell: (c) => c.detail },
              { header: 'Last checked', cell: (c) => formatDate(c.when) },
            ]}
          />
        </SectionCard>
      )}

      {show('underwriting') && (
        <SectionCard
          id="underwriting"
          title="AUS result"
          description="The automated underwriting findings and how the loan sits against the guidelines."
        >
          <MiniTable
            caption="AUS findings"
            rows={m.aus}
            getKey={(a) => a.id}
            empty="No automated underwriting has run yet."
            columns={[
              { header: 'System', cell: (a) => <span className="font-medium">{a.ausSystem}</span> },
              { header: 'Result', cell: (a) => <Status value={a.recommendation} /> },
              { header: 'Submission', cell: (a) => `#${a.submissionNumber}`, className: 'tabular-nums' },
              { header: 'Conditions', cell: (a) => a.conditionsListedCount, className: 'tabular-nums' },
              { header: 'Last synced', cell: (a) => formatDate(a.findingsDate) },
            ]}
          />
          {m.assessment && (
            <FieldGrid
              items={[
                { label: 'Eligibility', value: <Status value={m.assessment.eligibility} /> },
                { label: 'Front-end DTI', value: percent(m.assessment.frontEndDti) },
                {
                  label: 'Back-end DTI',
                  value: `${m.assessment.backEndDti}% (limit ${m.assessment.guidelineMaxDti}%)`,
                },
                { label: 'LTV', value: `${m.assessment.ltv}% (limit ${m.assessment.guidelineMaxLtv}%)` },
              ]}
            />
          )}
        </SectionCard>
      )}

      {show('milestones') && (
        <SectionCard id="milestones" title="Loan milestones & post-close retention">
          <MiniTable
            caption="Loan milestones"
            rows={m.milestones}
            getKey={(x) => x.id}
            empty="No milestones recorded."
            columns={[
              {
                header: 'Milestone',
                cell: (x) => <span className="font-medium">{`${x.milestoneNumber}. ${x.name}`}</span>,
              },
              { header: 'Status', cell: (x) => <Status value={x.status} /> },
              { header: 'Completed', cell: (x) => (x.completedAt ? formatDate(x.completedAt) : 'Not yet') },
            ]}
          />
          {m.retention.length > 0 && (
            <MiniTable
              caption="Post-close retention"
              rows={m.retention}
              getKey={(r) => r.id}
              empty=""
              columns={[
                {
                  header: 'Follow-up',
                  cell: (r) => <span className="font-medium">{humanize(r.playbookStep)}</span>,
                },
                { header: 'Scheduled', cell: (r) => formatDate(r.scheduledFor) },
                { header: 'Status', cell: (r) => <Status value={r.status} /> },
                { header: 'Owner', cell: (r) => nameOf(r.ownerUserId) },
              ]}
            />
          )}
        </SectionCard>
      )}
    </>
  )
}
