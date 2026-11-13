'use client'

import {
  ArrowLeftIcon,
  BookOpenCheckIcon,
  BoxesIcon,
  CheckCheckIcon,
  ContactRoundIcon,
  ExternalLinkIcon,
  GaugeIcon,
  HourglassIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  PencilIcon,
  SendIcon,
  TruckIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyResults } from '@/components/admin/empty-results'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { productCounts } from '@/features/team-admin/partners/lender-detail-data'
import {
  ContactDialog,
  GuidelineDialog,
  LenderFormDialog,
  OutcomeDialog,
  SubmissionDialog,
} from '@/features/team-admin/partners/lender-dialogs'
import {
  ContactsTab,
  GuidelinesTab,
  LoansTab,
  OverviewTab,
  ProductsTab,
} from '@/features/team-admin/partners/lender-detail-sections'
import {
  BROKER_COMP_LABEL,
  LENDER_STATUS_LABEL,
  LENDER_STATUS_TONE,
  LENDER_TYPE_LABEL,
  lenderMetrics,
} from '@/features/team-admin/partners/partner-model'
import type {
  Lender,
  LenderContact,
  LenderGuideline,
  LenderSubmission,
} from '@/features/team-admin/partners/partner-types'
import {
  LenderStatusConfirmDialog,
  useLenderActions,
  type LenderStatusAsk,
} from '@/features/team-admin/partners/use-lender-actions'
import { useTenantPartners, type TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { lenderPerformanceScores } from '@/mocks/modules/lender-management'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { contactDeleted, guidelineDeleted, selectPartnersState } from '@/redux/team-admin/partners-slice'

const LENDERS_PATH = '/team-admin/lenders'

function Kpi({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: LucideIcon
  label: string
  value: React.ReactNode
  note?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="lender-kpi">
      <span className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
        <p className="text-xl leading-tight font-semibold tabular-nums">{value}</p>
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
    </div>
  )
}

/**
 * One lender's own page, `/team-admin/mortgage/lenders/<id>` (only the Mortgage CRM has lenders): its profile, how it has
 * performed, its products with what a loan must meet, its underwriting guidelines, its account executives, and the loans given
 * and sent to it. A person with permission can edit it, put it on hold, deactivate or activate it, switch products on and off,
 * add, change and delete guidelines and contacts, record a submission and record or change a lender's answer. A lender of
 * another organization, or one that does not exist, is "not found".
 */
export function LenderDetailPage({ lenderId }: { lenderId: string }) {
  const scope = useTenantPartners()
  if (!scope) return <ComingSoonSkeleton />
  const lender = scope.lenders.find((l) => l.id === lenderId)
  if (!lender) return <LenderNotFound scope={scope} />
  return <LenderDetailView scope={scope} lender={lender} />
}

function LenderNotFound({ scope }: { scope: TenantPartners }) {
  const crm = scope.leads.people.crm
  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <EmptyResults
        icon={LandmarkIcon}
        title="Lender not found"
        description="This lender does not exist, or does not belong to your organization."
        action={
          <Link
            href={crmPath(crm, LENDERS_PATH)}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to Lenders
          </Link>
        }
      />
    </div>
  )
}

function LenderDetailView({ scope, lender }: { scope: TenantPartners; lender: Lender }) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const crm = people.crm
  const actions = useLenderActions(scope)
  const canUpdate = actions.canUpdate
  const assignments = useAppSelector(selectPartnersState).assignments
  const [editing, setEditing] = useState(false)
  const [guideline, setGuideline] = useState<{ item: LenderGuideline | null } | null>(null)
  const [contact, setContact] = useState<{ item: LenderContact | null } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [answering, setAnswering] = useState<LenderSubmission | null>(null)
  const [statusAsk, setStatusAsk] = useState<LenderStatusAsk | null>(null)
  const [toDelete, setToDelete] = useState<{
    kind: 'guideline' | 'contact'
    id: string
    name: string
  } | null>(null)

  const metrics = useMemo(() => lenderMetrics(lender.id, scope.submissions), [lender.id, scope.submissions])
  const guidelines = useMemo(
    () => scope.guidelines.filter((g) => g.lenderId === lender.id),
    [scope.guidelines, lender.id],
  )
  const contacts = useMemo(
    () =>
      scope.contacts
        .filter((c) => c.lenderId === lender.id)
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
    [scope.contacts, lender.id],
  )
  const products = useMemo(
    () => scope.products.filter((p) => p.lenderId === lender.id),
    [scope.products, lender.id],
  )
  const submissions = useMemo(
    () =>
      scope.submissions
        .filter((s) => s.lenderId === lender.id)
        .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt)),
    [scope.submissions, lender.id],
  )
  const ranks = lenderPerformanceScores.find((s) => s.lenderId === lender.id)?.aiRankByDealType as
    Record<string, number> | undefined
  const counts = productCounts(products)
  const waiting = submissions.filter((s) => s.outcome === 'PENDING').length
  const loansGiven = assignments.filter(
    (a) => a.tenantId === people.tenantId && a.lenderId === lender.id,
  ).length
  const standing = actions.standingItems(lender, setStatusAsk)

  const tabs = [
    { value: 'overview', label: 'Overview', icon: LayoutDashboardIcon },
    { value: 'products', label: `Products (${counts.total})`, icon: BoxesIcon },
    { value: 'guidelines', label: `Guidelines (${guidelines.length})`, icon: BookOpenCheckIcon },
    { value: 'contacts', label: `Contacts (${contacts.length})`, icon: ContactRoundIcon },
    { value: 'loans', label: `Loans (${submissions.length + loansGiven})`, icon: TruckIcon },
  ] as const
  const asked = useSearchParams().get('tab')
  const [tab, setTab] = useState<string>(() => tabs.find((t) => t.value === asked)?.value ?? 'overview')

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/dashboard')} />}>
              Team Admin
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Partners &amp; Lenders</BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(crm, LENDERS_PATH)} />}>Lenders</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{lender.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="overflow-hidden py-0" data-slot="lender-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              <LandmarkIcon aria-hidden className="size-7" />
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">{lender.name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={LENDER_STATUS_TONE[lender.status]}>
                  {LENDER_STATUS_LABEL[lender.status]}
                </StatusBadge>
                <Badge variant="outline">{LENDER_TYPE_LABEL[lender.lenderType]}</Badge>
                <Badge variant="secondary">
                  {BROKER_COMP_LABEL[lender.businessRequirements.brokerCompPlan] ??
                    lender.businessRequirements.brokerCompPlan}
                </Badge>
              </div>
              <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span>Licensed in {lender.licensedStates.join(', ')}</span>
                {lender.nmlsId && <span>NMLS {lender.nmlsId}</span>}
                {lender.website && (
                  <a
                    href={lender.website}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-foreground inline-flex items-center gap-1"
                  >
                    {lender.website.replace(/^https?:\/\//, '')}
                    <ExternalLinkIcon className="size-3" aria-hidden />
                  </a>
                )}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={crmPath(crm, LENDERS_PATH)}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to Lenders
            </Link>
            {canUpdate && (
              <Button size="sm" onClick={() => setEditing(true)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit lender
              </Button>
            )}
            {canUpdate && lender.status === 'ACTIVE' && (
              <Button size="sm" variant="outline" onClick={() => setSubmitting(true)}>
                <SendIcon data-icon="inline-start" aria-hidden />
                Record a submission
              </Button>
            )}
            {standing.length > 0 && <RowActionsMenu label={lender.name} actions={standing} />}
          </div>
        </div>
        <div
          role="group"
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5"
          aria-label="Key numbers of the lender"
        >
          <Kpi icon={GaugeIcon} label="Relationship" value={lender.relationScore} note="Score, 0 to 100" />
          <Kpi
            icon={SendIcon}
            label="Submissions"
            value={metrics.submissions}
            note={`${waiting} waiting for an answer`}
          />
          <Kpi
            icon={CheckCheckIcon}
            label="Approved"
            value={metrics.approvalRate === null ? '—' : `${metrics.approvalRate}%`}
            note={`${metrics.approvals} approved`}
          />
          <Kpi
            icon={HourglassIcon}
            label="Answer takes"
            value={metrics.avgTurnaround === null ? '—' : `${metrics.avgTurnaround} days`}
            note="On average"
          />
          <Kpi
            icon={BoxesIcon}
            label="Products on"
            value={`${counts.active} of ${counts.total}`}
            note="Offered for matching"
          />
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Lender sections" className="max-w-full">
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              <t.icon aria-hidden className="size-4" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <OverviewTab
            scope={scope}
            lender={lender}
            metrics={metrics}
            ranks={ranks}
            contacts={contacts}
            submissions={submissions}
            onGoToLoans={() => setTab('loans')}
          />
        </TabsContent>
        <TabsContent value="products">
          <ProductsTab scope={scope} lender={lender} products={products} canUpdate={canUpdate} />
        </TabsContent>
        <TabsContent value="guidelines">
          <GuidelinesTab
            guidelines={guidelines}
            canUpdate={canUpdate}
            onAdd={() => setGuideline({ item: null })}
            onEdit={(g) => setGuideline({ item: g })}
            onDelete={(g) => setToDelete({ kind: 'guideline', id: g.id, name: g.title })}
          />
        </TabsContent>
        <TabsContent value="contacts">
          <ContactsTab
            contacts={contacts}
            canUpdate={canUpdate}
            onAdd={() => setContact({ item: null })}
            onEdit={(c) => setContact({ item: c })}
            onDelete={(c) => setToDelete({ kind: 'contact', id: c.id, name: c.fullName })}
          />
        </TabsContent>
        <TabsContent value="loans">
          <LoansTab
            scope={scope}
            lender={lender}
            assignments={assignments}
            submissions={submissions}
            canUpdate={canUpdate}
            onSubmit={() => setSubmitting(true)}
            onAnswer={setAnswering}
          />
        </TabsContent>
      </Tabs>

      <LenderFormDialog scope={scope} lender={lender} open={editing} onOpenChange={setEditing} />
      {guideline && (
        <GuidelineDialog
          scope={scope}
          lender={lender}
          guideline={guideline.item}
          open
          onOpenChange={(o) => !o && setGuideline(null)}
        />
      )}
      {contact && (
        <ContactDialog
          scope={scope}
          lender={lender}
          contact={contact.item}
          open
          onOpenChange={(o) => !o && setContact(null)}
        />
      )}
      <SubmissionDialog scope={scope} lenderId={lender.id} open={submitting} onOpenChange={setSubmitting} />
      {answering && (
        <OutcomeDialog
          scope={scope}
          submission={answering}
          open
          onOpenChange={(o) => !o && setAnswering(null)}
        />
      )}
      <LenderStatusConfirmDialog
        ask={statusAsk}
        onOpenChange={(o) => !o && setStatusAsk(null)}
        actions={actions}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={toDelete?.kind === 'contact' ? 'Delete this contact?' : 'Delete this guideline?'}
        description={
          toDelete?.kind === 'contact'
            ? `${toDelete.name} is removed from ${lender.name}. If they were the primary contact, the next one takes over.`
            : `${toDelete?.name ?? ''} is removed from ${lender.name}.`
        }
        confirmLabel={toDelete?.kind === 'contact' ? 'Delete contact' : 'Delete guideline'}
        destructive
        onConfirm={() => {
          if (!toDelete) return
          if (toDelete.kind === 'contact')
            dispatch(contactDeleted({ id: toDelete.id, tenantId: people.tenantId }))
          else dispatch(guidelineDeleted({ id: toDelete.id, tenantId: people.tenantId }))
          notify.success('Deleted', `${toDelete.name} is gone from this session.`)
        }}
      />
    </div>
  )
}
