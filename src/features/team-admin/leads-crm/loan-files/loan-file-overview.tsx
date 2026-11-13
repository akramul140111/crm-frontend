import { BadgeCheckIcon, HomeIcon, ShieldCheckIcon, UsersIcon } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { formatDate, humanize, initials } from '@/features/super-admin/platform-control/shared/format'
import { addressLine, type LeadDetail } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { LoanPhase } from '@/features/team-admin/leads-crm/loan-files/loan-phase'
import type { LoanFileRow } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { usd } from '@/features/team-admin/people/users/format'

type Mortgage = NonNullable<LeadDetail['mortgage']>

const money = (value: number | null | undefined) => (value == null ? null : usd(value))
const percent = (value: number | null | undefined) => (value == null ? null : `${value}%`)

/** A person on the loan: a round set of initials, the name, and what they do on it. */
function PersonRow({ name, role, note }: { name: string; role: string; note?: string }) {
  return (
    <li className="flex items-center gap-3">
      <Avatar>
        <AvatarFallback className="bg-secondary text-secondary-foreground text-xs font-semibold">
          {initials(name)}
        </AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-muted-foreground text-xs">
          {role}
          {note ? ` · ${note}` : ''}
        </span>
      </span>
    </li>
  )
}

/** The loan itself, the property, the phase it is in, the people on it, the dates and the referral. */
export function LoanOverview({
  file,
  m,
  detail,
  scope,
}: {
  file: LoanFileRow
  m: Mortgage
  detail: LeadDetail
  scope: TenantLeads
}) {
  const { loan } = m
  const people = scope.people
  const userName = (id: string | null | undefined) => {
    const u = people.users.find((x) => x.id === id)
    return u ? `${u.firstName} ${u.lastName}` : null
  }
  const team = people.teams.find((t) => t.id === loan.teamId)
  const staff = [
    { role: 'Loan officer', name: userName(loan.loanOfficerId) },
    { role: 'Processor', name: userName(loan.processorId) },
    { role: 'Underwriter', name: userName(loan.underwriterId) },
  ]
  const dates = [
    { label: 'Application', value: loan.applicationDate },
    { label: 'Expected closing', value: loan.expectedClosingDate },
    { label: 'Closed', value: loan.closedAt },
    { label: 'Funded', value: loan.fundedAt },
    { label: 'Withdrawn', value: loan.withdrawnAt },
    { label: 'Denied', value: loan.deniedAt },
    { label: 'Last updated', value: loan.updatedAt },
  ].filter((d) => d.value)
  const partner = detail.referral.partner
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <SectionCard
          id="loan-terms"
          title="Loan terms"
          description="What was asked for and what it costs each month."
        >
          <FieldGrid
            items={[
              { label: 'Loan amount', value: usd(loan.loanAmount) },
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
              { label: 'Principal & interest', value: money(loan.monthlyPrincipalAndInterest) },
              { label: 'Escrow', value: money(loan.monthlyEscrow) },
              { label: 'Monthly housing payment', value: money(loan.totalMonthlyHousingPayment) },
              { label: 'Estimated closing costs', value: money(loan.estimatedClosingCosts) },
              { label: 'Estimated cash to close', value: money(loan.estimatedCashToClose) },
              { label: 'Estimated revenue', value: money(loan.estimatedRevenue) },
            ]}
          />
        </SectionCard>

        <SectionCard id="loan-property" title="Subject property" description="The home the loan is for.">
          <FieldGrid
            items={[
              { label: 'Address', value: addressLine(loan.subjectPropertyAddress) },
              {
                label: 'State and ZIP',
                value: loan.subjectPropertyAddress
                  ? `${loan.subjectPropertyAddress.state} ${loan.subjectPropertyAddress.zip}`
                  : null,
              },
              { label: 'Property type', value: humanize(loan.propertyType) },
              { label: 'Occupancy', value: humanize(loan.occupancy) },
              { label: 'Property value', value: money(loan.propertyValue) },
              { label: 'Purchase price', value: money(loan.purchasePrice) },
              {
                label: 'Down payment',
                value:
                  loan.downPayment == null
                    ? null
                    : `${usd(loan.downPayment)}${loan.downPaymentPercent == null ? '' : ` (${loan.downPaymentPercent}%)`}`,
              },
              { label: 'Existing lien balance', value: money(loan.existingLienBalance) },
              { label: 'LTV', value: percent(loan.ltv) },
              { label: 'CLTV', value: percent(loan.cltv) },
            ]}
          />
        </SectionCard>

        <SectionCard
          id="loan-phase"
          title="Workflow phase"
          description="Where the file is in the Mortgage workflow and what is left to finish the phase."
        >
          <LoanPhase file={file} scope={scope} />
        </SectionCard>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <SectionCard id="loan-team" title="Loan team" description={team ? team.name : undefined}>
          <ul className="flex flex-col gap-3" aria-label="People on this loan">
            {staff.map((p) =>
              p.name ? (
                <PersonRow key={p.role} name={p.name} role={p.role} />
              ) : (
                <li key={p.role} className="text-muted-foreground flex items-center gap-3 text-sm">
                  <Avatar>
                    <AvatarFallback className="bg-muted text-xs">–</AvatarFallback>
                  </Avatar>
                  {p.role}: not assigned
                </li>
              ),
            )}
          </ul>
          <p className="text-muted-foreground text-xs">Pipeline stage: {file.stage}</p>
        </SectionCard>

        <SectionCard id="loan-dates" title="Key dates">
          <ol className="flex flex-col divide-y" aria-label="Key dates">
            {dates.map((d) => (
              <li
                key={d.label}
                className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0"
              >
                <span className="text-muted-foreground">{d.label}</span>
                <span className="font-medium tabular-nums">{formatDate(d.value)}</span>
              </li>
            ))}
          </ol>
        </SectionCard>

        <SectionCard id="loan-referral" title="Referral partner">
          {partner ? (
            <div className="flex flex-col gap-3">
              <PersonRow
                name={`${partner.firstName} ${partner.lastName}`}
                role="Sent this loan"
                note={partner.companyName ?? undefined}
              />
              <MiniTable
                caption="Referral fees"
                rows={m.fees}
                getKey={(f) => f.id}
                empty="No referral fee on this loan."
                columns={[
                  { header: 'Fee', cell: (f) => usd(f.amount), className: 'tabular-nums' },
                  { header: 'Status', cell: (f) => <Badge variant="secondary">{humanize(f.status)}</Badge> },
                ]}
              />
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">This loan did not come from a referral partner.</p>
          )}
        </SectionCard>
      </div>
    </div>
  )
}

/** One borrower as a card: who they are, what they earn and owe, and the flags that matter to a lender. */
function BorrowerCard({
  name,
  role,
  b,
  flags,
}: {
  name: string
  role: string
  b: {
    employmentType: string
    employerName: string | null
    monthlyIncome: number
    monthlyDebts: number
    creditScore: number
  }
  flags: string[]
}) {
  return (
    <li
      className="bg-card flex flex-col gap-4 rounded-xl border p-5 shadow-xs"
      aria-label={name}
      data-slot="borrower-card"
    >
      <div className="flex items-start gap-3">
        <Avatar size="lg">
          <AvatarFallback className="bg-primary/10 text-primary font-semibold">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="truncate text-base font-semibold">{name}</h3>
          <p className="text-muted-foreground text-sm">{role}</p>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-2xl leading-none font-semibold tabular-nums">{b.creditScore}</span>
          <span className="text-muted-foreground text-xs">Credit score</span>
        </div>
      </div>
      <FieldGrid
        className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
        items={[
          { label: 'Employment', value: humanize(b.employmentType) },
          { label: 'Employer', value: b.employerName },
          { label: 'Monthly income', value: usd(b.monthlyIncome) },
          { label: 'Monthly debts', value: usd(b.monthlyDebts) },
        ]}
      />
      {flags.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`About ${name}`}>
          {flags.map((f) => (
            <li key={f}>
              <Badge variant="secondary">{f}</Badge>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

function Tile({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof UsersIcon
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="bg-card flex items-center gap-3 rounded-xl border p-4 shadow-xs">
      <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</span>
        <span className="text-lg font-semibold tabular-nums">{value}</span>
      </div>
    </div>
  )
}

/** Everyone on the loan, with the household's income and debts added up above them. */
export function LoanBorrowers({ m }: { m: Mortgage }) {
  const { loan, borrower } = m
  const people = [
    ...(borrower
      ? [
          {
            id: borrower.id,
            name: borrower.fullName,
            role: 'Primary borrower',
            b: borrower,
            flags: [
              ...(borrower.isFirstTimeBuyer ? ['First-time buyer'] : []),
              ...(borrower.isVeteran ? ['Veteran'] : []),
              `Score from ${humanize(borrower.creditScoreSource).toLowerCase()}`,
            ],
          },
        ]
      : []),
    ...m.coBorrowers.map((c) => ({
      id: c.id,
      name: c.fullName,
      role: humanize(c.relationshipToPrimary),
      b: c,
      flags: [
        ...(c.isOccupyingCoBorrower ? ['Lives in the home'] : []),
        ...(c.isOnTitle ? ['On title'] : []),
      ],
    })),
  ]
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={UsersIcon} label="Borrowers" value={people.length} />
        <Tile
          icon={BadgeCheckIcon}
          label="Monthly income"
          value={money(loan.combinedMonthlyIncome) ?? 'Not set'}
        />
        <Tile icon={HomeIcon} label="Monthly debts" value={money(loan.monthlyDebtObligations) ?? 'Not set'} />
        <Tile
          icon={ShieldCheckIcon}
          label="Qualifying score"
          value={loan.qualifyingCreditScore ?? 'Not set'}
        />
      </div>
      {people.length === 0 ? (
        <p className="text-muted-foreground text-sm">No borrowers on this loan.</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2" aria-label="Borrowers">
          {people.map((p) => (
            <BorrowerCard key={p.id} name={p.name} role={p.role} b={p.b} flags={p.flags} />
          ))}
        </ul>
      )}
    </div>
  )
}
