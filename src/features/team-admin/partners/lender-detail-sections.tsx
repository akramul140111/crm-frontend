'use client'

import {
  ExternalLinkIcon,
  FilePlusIcon,
  ListChecksIcon,
  MailIcon,
  PencilIcon,
  PhoneIcon,
  PowerIcon,
  SendIcon,
  Trash2Icon,
  UserPlusIcon,
} from 'lucide-react'
import Link from 'next/link'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { formatDate, initials } from '@/features/super-admin/platform-control/shared/format'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { loanFileHref } from '@/features/team-admin/leads-crm/loan-files/loan-file-href'
import {
  assignedLoans,
  eligibilityText,
  outcomeMix,
  rankText,
  type AssignedLoan,
} from '@/features/team-admin/partners/lender-detail-data'
import {
  BROKER_COMP_LABEL,
  GUIDELINE_LABEL,
  SUBMISSION_LABEL,
  SUBMISSION_TONE,
  isApproval,
  usd,
  type LenderMetrics,
} from '@/features/team-admin/partners/partner-model'
import type {
  Lender,
  LenderContact,
  LenderGuideline,
  LenderProduct,
  LenderSubmission,
  LoanLenderAssignment,
} from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { cn } from '@/lib/utils'
import { useAppDispatch } from '@/redux/hooks'
import { productToggled } from '@/redux/team-admin/partners-slice'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// --- Overview -----------------------------------------------------------------------------------------------------

/** How the loans sent to the lender were answered, as bars. */
function ResultsCard({ submissions }: { submissions: readonly LenderSubmission[] }) {
  const mix = outcomeMix(submissions)
  return (
    <SectionCard
      id="lender-results"
      title="Submission results"
      description="How the loans your team sent to this lender were answered."
    >
      {mix.length === 0 ? (
        <p className="text-muted-foreground text-sm">No loan has been sent to this lender yet.</p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Submissions by answer">
          {mix.map((m) => (
            <li key={m.outcome} className="grid grid-cols-[9.5rem_minmax(0,1fr)_2rem] items-center gap-3">
              <span className="text-sm">{SUBMISSION_LABEL[m.outcome]}</span>
              <span aria-hidden className="bg-muted h-2 overflow-hidden rounded-full">
                <span
                  className={cn(
                    'bg-primary block h-full rounded-full',
                    isApproval(m.outcome) && 'bg-success',
                    m.outcome === 'DECLINED' && 'bg-destructive',
                    m.outcome === 'PENDING' && 'bg-warning',
                  )}
                  style={{ width: `${Math.max(m.share * 100, 6)}%` }}
                />
              </span>
              <span className="text-right text-sm font-medium tabular-nums">{m.count}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

/** The relationship score, the figures worked out from the submissions and the ranks the sample gives. */
function PerformanceCard({
  lender,
  metrics,
  ranks,
}: {
  lender: Lender
  metrics: LenderMetrics
  ranks: Record<string, number> | undefined
}) {
  return (
    <SectionCard
      id="lender-performance"
      title="Performance"
      description="Worked out from your submissions. The relationship score is how your team rates the lender."
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium">Relationship score</span>
          <span className="text-lg font-semibold tabular-nums">{lender.relationScore}</span>
        </div>
        <Progress
          value={lender.relationScore}
          aria-label={`Relationship score ${lender.relationScore}`}
          className="gap-0"
        />
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          ['Submissions', String(metrics.submissions)],
          [
            'Approved',
            metrics.approvalRate === null
              ? 'None answered'
              : `${metrics.approvals} (${metrics.approvalRate}%)`,
          ],
          ['Answer takes', metrics.avgTurnaround === null ? 'No time yet' : `${metrics.avgTurnaround} days`],
          ['Rank: purchase', rankText(ranks, 'PURCHASE')],
          ['Rank: refinance', rankText(ranks, 'REFINANCE')],
        ].map(([label, value]) => (
          <div key={label} className="bg-muted/50 rounded-lg p-3">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  )
}

export function OverviewTab({
  scope,
  lender,
  metrics,
  ranks,
  contacts,
  submissions,
  onGoToLoans,
}: {
  scope: TenantPartners
  lender: Lender
  metrics: LenderMetrics
  ranks: Record<string, number> | undefined
  contacts: readonly LenderContact[]
  submissions: readonly LenderSubmission[]
  onGoToLoans: () => void
}) {
  const primary = contacts.find((c) => c.isPrimary) ?? contacts[0]
  const recent = submissions.slice(0, 5)
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <PerformanceCard lender={lender} metrics={metrics} ranks={ranks} />
        <ResultsCard submissions={submissions} />
        <SectionCard
          id="lender-recent"
          title="Recent submissions"
          description="The latest loans sent to this lender."
          action={
            submissions.length > recent.length ? (
              <Button size="sm" variant="outline" onClick={onGoToLoans}>
                See all {submissions.length}
              </Button>
            ) : undefined
          }
        >
          <MiniTable
            caption="Recent submissions"
            rows={recent}
            getKey={(s) => s.id}
            empty="No loan has been sent to this lender."
            columns={[
              {
                header: 'Loan',
                cell: (s) => <span className="font-medium">{scope.loanName(s.loanId)}</span>,
              },
              { header: 'Sent', cell: (s) => formatDate(s.submittedAt) },
              {
                header: 'Answer',
                cell: (s) => (
                  <StatusBadge tone={SUBMISSION_TONE[s.outcome]}>{SUBMISSION_LABEL[s.outcome]}</StatusBadge>
                ),
              },
            ]}
          />
        </SectionCard>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <SectionCard id="lender-profile" title="Profile">
          <FieldGrid
            className="sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-1"
            items={[
              { label: 'NMLS ID', value: lender.nmlsId },
              {
                label: 'Website',
                value: lender.website ? (
                  <a
                    className="text-primary inline-flex items-center gap-1 underline-offset-4 hover:underline"
                    href={lender.website}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {lender.website.replace(/^https?:\/\//, '')}
                    <ExternalLinkIcon className="size-3" aria-hidden />
                  </a>
                ) : null,
              },
              {
                label: 'Licensed in',
                value: (
                  <span className="flex flex-wrap gap-1">
                    {lender.licensedStates.map((s) => (
                      <Badge key={s} variant="secondary" className="font-normal">
                        {s}
                      </Badge>
                    ))}
                  </span>
                ),
              },
              {
                label: 'Broker pay',
                value:
                  BROKER_COMP_LABEL[lender.businessRequirements.brokerCompPlan] ??
                  lender.businessRequirements.brokerCompPlan,
              },
              {
                label: 'Loans a quarter',
                value:
                  lender.businessRequirements.minUnitsPerQuarter > 0
                    ? `At least ${lender.businessRequirements.minUnitsPerQuarter}`
                    : 'No minimum',
              },
              { label: 'Added', value: formatDate(lender.createdAt) },
              { label: 'Notes', value: lender.notes },
            ]}
          />
        </SectionCard>

        <SectionCard id="lender-primary" title="Primary account executive">
          {primary ? (
            <div className="flex items-start gap-3">
              <Avatar size="lg">
                <AvatarFallback className="bg-secondary text-secondary-foreground text-sm font-semibold">
                  {initials(primary.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="font-medium">{primary.fullName}</span>
                <span className="text-muted-foreground text-xs">{primary.title}</span>
                <a
                  href={`mailto:${primary.email}`}
                  className="text-primary mt-1 text-xs break-all underline-offset-4 hover:underline"
                >
                  {primary.email}
                </a>
                <a
                  href={`tel:${primary.phone}`}
                  className="text-muted-foreground text-xs underline-offset-4 hover:underline"
                >
                  {primary.phone}
                </a>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No account executive is listed.</p>
          )}
        </SectionCard>
      </div>
    </div>
  )
}

// --- Products -----------------------------------------------------------------------------------------------------

function Chips({
  label,
  accessibleLabel,
  items,
  raw = false,
}: {
  label: string
  accessibleLabel: string
  items: readonly string[]
  /** Show the values as they are (state codes) instead of as words. */
  raw?: boolean
}) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      <p aria-hidden className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      <ul className="flex flex-wrap gap-1" aria-label={accessibleLabel}>
        {items.map((i) => (
          <li key={i}>
            <Badge variant="secondary" className="font-normal">
              {raw ? i : i.charAt(0) + i.slice(1).toLowerCase().replace(/_/g, ' ')}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Each loan product of the lender as a card with what a loan must meet, and a switch for whether it is offered. */
export function ProductsTab({
  scope,
  lender,
  products,
  canUpdate,
}: {
  scope: TenantPartners
  lender: Lender
  products: readonly LenderProduct[]
  canUpdate: boolean
}) {
  const dispatch = useAppDispatch()
  return (
    <SectionCard
      id="lender-products"
      title="Products"
      description={`What ${lender.name} lends on. A loan is matched against a product that is on.`}
    >
      {products.length === 0 ? (
        <p className="text-muted-foreground text-sm">No product is listed.</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2" aria-label="Lender products">
          {products.map((p) => (
            <li key={p.id}>
              <Card className="h-full gap-0 py-0" data-slot="product-card">
                <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
                  <div className="flex min-w-0 flex-col">
                    <h3 className="font-heading truncate text-base">{p.name}</h3>
                    <span className="text-muted-foreground text-xs">{p.loanProgram}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge tone={p.isActive ? 'success' : 'neutral'}>
                      {p.isActive ? 'On' : 'Off'}
                    </StatusBadge>
                    {canUpdate && (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`${p.isActive ? 'Switch off' : 'Switch on'} ${p.name}`}
                        onClick={() => {
                          dispatch(productToggled({ id: p.id, tenantId: scope.leads.people.tenantId }))
                          notify.success(p.isActive ? 'Product switched off' : 'Product switched on', p.name)
                        }}
                      >
                        <PowerIcon data-icon="inline-start" aria-hidden />
                        {p.isActive ? 'Switch off' : 'Switch on'}
                      </Button>
                    )}
                  </div>
                </div>
                <CardContent className="flex flex-col gap-4 py-4">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                    {[
                      ['Min credit', String(p.eligibility.minCreditScore)],
                      ['Max LTV', `${p.eligibility.maxLtv}%`],
                      ['Max DTI', `${p.eligibility.maxDti}%`],
                      [
                        'Loan size',
                        `${usd(p.eligibility.minLoanAmount)} – ${usd(p.eligibility.maxLoanAmount)}`,
                      ],
                    ].map(([label, value]) => (
                      <div key={label} className="flex min-w-0 flex-col gap-0.5">
                        <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                          {label}
                        </dt>
                        <dd className="text-sm font-medium tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <Chips
                    label="Loan types"
                    accessibleLabel={`Loan types of ${p.name}`}
                    items={p.eligibility.loanTypes}
                  />
                  <Chips
                    label="Transactions"
                    accessibleLabel={`Transactions of ${p.name}`}
                    items={p.eligibility.transactionTypes}
                  />
                  <Chips
                    label="Properties"
                    accessibleLabel={`Properties of ${p.name}`}
                    items={p.eligibility.propertyTypes}
                  />
                  <Chips
                    label="Occupancy"
                    accessibleLabel={`Occupancy of ${p.name}`}
                    items={p.eligibility.occupancyTypes}
                  />
                  <Chips
                    label="States"
                    accessibleLabel={`States of ${p.name}`}
                    items={p.eligibility.states}
                    raw
                  />
                  <p className="sr-only">{eligibilityText(p)}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

// --- Guidelines ---------------------------------------------------------------------------------------------------

/** The underwriting guidelines of the lender, each a link to its document. */
export function GuidelinesTab({
  guidelines,
  canUpdate,
  onAdd,
  onEdit,
  onDelete,
}: {
  guidelines: readonly LenderGuideline[]
  canUpdate: boolean
  onAdd: () => void
  onEdit: (g: LenderGuideline) => void
  onDelete: (g: LenderGuideline) => void
}) {
  return (
    <SectionCard
      id="lender-guidelines"
      title="Underwriting guidelines"
      description="The lender's rules your team works to. Each one links to its document."
      action={
        canUpdate && (
          <Button size="sm" onClick={onAdd}>
            <FilePlusIcon data-icon="inline-start" aria-hidden />
            Add guideline
          </Button>
        )
      }
    >
      <MiniTable
        caption="Guidelines"
        rows={guidelines}
        getKey={(g) => g.id}
        empty="No guideline has been added."
        columns={[
          {
            header: 'Guideline',
            cell: (g) => (
              <span className="flex flex-col">
                <a
                  className="text-primary inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                  href={g.documentUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {g.title}
                  <ExternalLinkIcon className="size-3" aria-hidden />
                </a>
                <span className="text-muted-foreground text-xs">{g.summary}</span>
              </span>
            ),
          },
          { header: 'Category', cell: (g) => <Badge variant="outline">{GUIDELINE_LABEL[g.category]}</Badge> },
          { header: 'From', cell: (g) => formatDate(`${g.effectiveDate}T00:00:00Z`) },
          ...(canUpdate
            ? [
                {
                  header: 'Action',
                  cell: (g: LenderGuideline) => (
                    <RowActionsMenu
                      label={g.title}
                      actions={[
                        { label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(g) },
                        {
                          label: 'Delete',
                          icon: Trash2Icon,
                          destructive: true,
                          separated: true,
                          onSelect: () => onDelete(g),
                        },
                      ]}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
    </SectionCard>
  )
}

// --- Contacts -----------------------------------------------------------------------------------------------------

/** The lender's account executives as cards, the primary one first. */
export function ContactsTab({
  contacts,
  canUpdate,
  onAdd,
  onEdit,
  onDelete,
}: {
  contacts: readonly LenderContact[]
  canUpdate: boolean
  onAdd: () => void
  onEdit: (c: LenderContact) => void
  onDelete: (c: LenderContact) => void
}) {
  return (
    <SectionCard
      id="lender-contacts"
      title="Account executives"
      description="Your contacts at the lender. They have no login."
      action={
        canUpdate && (
          <Button size="sm" onClick={onAdd}>
            <UserPlusIcon data-icon="inline-start" aria-hidden />
            Add contact
          </Button>
        )
      }
    >
      {contacts.length === 0 ? (
        <p className="text-muted-foreground text-sm">No account executive is listed.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-label="Account executive cards">
          {contacts.map((c) => (
            <li key={c.id}>
              <Card className="h-full py-0" data-slot="contact-card">
                <CardContent className="flex flex-col gap-3 py-4">
                  <div className="flex items-start gap-3">
                    <Avatar size="lg">
                      <AvatarFallback className="bg-secondary text-secondary-foreground text-sm font-semibold">
                        {initials(c.fullName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="flex flex-wrap items-center gap-1.5 font-medium">
                        {c.fullName}
                        {c.isPrimary && <Badge variant="secondary">Primary</Badge>}
                      </span>
                      <span className="text-muted-foreground text-xs">{c.title}</span>
                    </div>
                    {canUpdate && (
                      <RowActionsMenu
                        label={c.fullName}
                        actions={[
                          { label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(c) },
                          {
                            label: 'Delete',
                            icon: Trash2Icon,
                            destructive: true,
                            separated: true,
                            onSelect: () => onDelete(c),
                          },
                        ]}
                      />
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5 text-sm">
                    <a
                      href={`mailto:${c.email}`}
                      className="text-primary flex items-center gap-2 break-all underline-offset-4 hover:underline"
                    >
                      <MailIcon aria-hidden className="size-4 shrink-0" />
                      {c.email}
                    </a>
                    <a
                      href={`tel:${c.phone}`}
                      className="text-muted-foreground hover:text-foreground flex items-center gap-2"
                    >
                      <PhoneIcon aria-hidden className="size-4 shrink-0" />
                      {c.phone}
                    </a>
                  </div>
                  {c.territory && (
                    <p className="text-muted-foreground text-xs">
                      <span className="font-medium">Territory:</span> {c.territory}
                    </p>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

// --- Loans --------------------------------------------------------------------------------------------------------

/** The loans given to the lender and the loans sent to it, with a way to record or change an answer. */
export function LoansTab({
  scope,
  lender,
  assignments,
  submissions,
  canUpdate,
  onSubmit,
  onAnswer,
}: {
  scope: TenantPartners
  lender: Lender
  assignments: readonly LoanLenderAssignment[]
  submissions: readonly LenderSubmission[]
  canUpdate: boolean
  onSubmit: () => void
  onAnswer: (s: LenderSubmission) => void
}) {
  const crm = scope.leads.people.crm
  const assigned: AssignedLoan[] = assignedLoans(
    assignments,
    scope.leads.people.tenantId,
    lender.id,
    scope.products,
  )
  return (
    <div className="flex flex-col gap-6">
      <SectionCard
        id="lender-assigned"
        title="Loans given to this lender"
        description="Loans whose lender was chosen on the loan file or the lead page."
      >
        <MiniTable
          caption="Loans given to the lender"
          rows={assigned}
          getKey={(a) => a.assignment.loanId}
          empty="No loan has been given to this lender."
          columns={[
            {
              header: 'Loan',
              cell: (a) => (
                <Link
                  href={loanFileHref(crm, a.assignment.loanId)}
                  className="text-primary font-medium underline-offset-4 hover:underline"
                >
                  {scope.loanName(a.assignment.loanId)}
                </Link>
              ),
            },
            { header: 'Product', cell: (a) => a.product?.name ?? 'Not chosen' },
            {
              header: 'Given by',
              cell: (a) =>
                a.assignment.assignedByUserId ? scope.nameOf(a.assignment.assignedByUserId) : 'Sample data',
            },
            {
              header: 'When',
              cell: (a) => (a.assignment.assignedAt ? formatDate(a.assignment.assignedAt) : '—'),
            },
          ]}
        />
      </SectionCard>

      <SectionCard
        id="lender-submissions"
        title="Loans sent to this lender"
        description="Each submission and what the lender answered."
        action={
          canUpdate &&
          lender.status === 'ACTIVE' && (
            <Button size="sm" onClick={onSubmit}>
              <SendIcon data-icon="inline-start" aria-hidden />
              Record a submission
            </Button>
          )
        }
      >
        <MiniTable
          caption="Submissions to the lender"
          rows={submissions}
          getKey={(s) => s.id}
          empty="No loan has been sent to this lender."
          columns={[
            {
              header: 'Loan',
              cell: (s) => (
                <Link
                  href={loanFileHref(crm, s.loanId)}
                  className="text-primary font-medium underline-offset-4 hover:underline"
                >
                  {scope.loanName(s.loanId)}
                </Link>
              ),
            },
            {
              header: 'Sent',
              cell: (s) => `${formatDate(s.submittedAt)} · ${scope.nameOf(s.submittedByUserId)}`,
            },
            {
              header: 'Answer',
              cell: (s) => (
                <StatusBadge tone={SUBMISSION_TONE[s.outcome]}>{SUBMISSION_LABEL[s.outcome]}</StatusBadge>
              ),
            },
            { header: 'Days', cell: (s) => s.turnaroundDays ?? '—', className: 'tabular-nums' },
            { header: 'Notes', cell: (s) => s.notes ?? '—' },
            ...(canUpdate
              ? [
                  {
                    header: 'Action',
                    cell: (s: LenderSubmission) => (
                      <RowActionsMenu
                        label={`submission of ${scope.loanName(s.loanId)}`}
                        actions={[
                          {
                            label: s.outcome === 'PENDING' ? 'Record the answer' : 'Change the answer',
                            icon: ListChecksIcon,
                            onSelect: () => onAnswer(s),
                          },
                        ]}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
        <p className="text-muted-foreground text-xs">{plural(submissions.length, 'submission')} in all.</p>
      </SectionCard>
    </div>
  )
}
