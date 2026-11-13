'use client'

import { ArrowLeftIcon, HouseIcon, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import type { StatusTone } from '@/components/admin/status-badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { phaseLabel } from '@/features/team-admin/leads-crm/listings/listings-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { evaluatePhase, leadFacts } from '@/features/team-admin/workflow/evaluate'
import { CriteriaList } from '@/features/team-admin/workflow/phase-checklist'
import { phasesForPipeline } from '@/features/team-admin/workflow/phases'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'

export const LISTING_TONE: Record<string, StatusTone> = {
  ACTIVE: 'success',
  COMING_SOON: 'info',
  UNDER_CONTRACT: 'info',
  PENDING: 'warning',
  SOLD: 'success',
  EXPIRED: 'neutral',
}
export const OFFER_TONE: Record<string, StatusTone> = {
  SUBMITTED: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'neutral',
  DRAFT: 'neutral',
  WITHDRAWN: 'neutral',
  SUPERSEDED: 'neutral',
}
export const DEAL_TONE: Record<string, StatusTone> = {
  UNDER_CONTRACT: 'info',
  CLOSED: 'success',
  CANCELLED: 'neutral',
}
export const MILESTONE_TONE: Record<string, StatusTone> = {
  COMPLETED: 'success',
  PENDING: 'info',
  OVERDUE: 'danger',
  FAILED: 'danger',
  CANCELLED: 'neutral',
}

/** The address of a listing, offer or deal page: `/team-admin/<crm>/listings-transactions/<kind>/<id>`. */
export const recordHref = (crm: CrmModule, kind: 'listings' | 'offers' | 'transactions', id: string) =>
  crmPath(crm, `/team-admin/listings-transactions/${kind}/${id}`)

/** The address of the page the records are listed on. */
export const recordsHref = (crm: CrmModule, tab?: 'listings' | 'offers' | 'transactions') =>
  crmPath(crm, '/team-admin/listings-transactions') + (tab && tab !== 'listings' ? `?tab=${tab}` : '')

/** The tab a link asked for (`?tab=`) when the page has it, else the first. */
export function useTabParam(values: readonly string[]): string {
  const asked = useSearchParams().get('tab')
  return useMemo(() => (asked && values.includes(asked) ? asked : values[0]), [asked, values])
}

/** One figure of the strip under a page's header. */
export interface Figure {
  icon: LucideIcon
  label: string
  value: React.ReactNode
  note?: React.ReactNode
}

/**
 * The top of a listing, offer or deal page: a tile with the kind of record, the title and a line under it, badges, buttons,
 * and a strip of the figures a person looks at first.
 */
export function RecordHero({
  icon: Icon,
  title,
  subtitle,
  badges,
  actions,
  figures,
  label,
}: {
  icon: LucideIcon
  title: string
  subtitle: React.ReactNode
  badges: React.ReactNode
  actions: React.ReactNode
  figures: readonly Figure[]
  label: string
}) {
  return (
    <Card className="overflow-hidden py-0" data-slot="record-hero">
      <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
            <Icon aria-hidden className="size-7" />
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-2xl leading-tight font-semibold break-words">{title}</h1>
            <div className="flex flex-wrap items-center gap-2">{badges}</div>
            <p className="text-muted-foreground text-sm">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      </div>
      <div
        role="group"
        className="divide-border grid grid-cols-2 divide-x divide-y sm:grid-cols-3 sm:divide-y-0 xl:grid-cols-6"
        aria-label={label}
      >
        {figures.map((f) => (
          <div key={f.label} className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="record-figure">
            <span className="bg-primary/10 text-primary mt-0.5 hidden size-9 shrink-0 place-items-center rounded-lg sm:grid">
              <f.icon aria-hidden className="size-4.5" />
            </span>
            <div className="flex min-w-0 flex-col">
              <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{f.label}</p>
              <p className="text-lg leading-tight font-semibold tabular-nums">{f.value}</p>
              {f.note && <p className="text-muted-foreground text-xs">{f.note}</p>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

/** The way back to the records, as a button. */
export function BackButton({
  crm,
  tab,
  children,
}: {
  crm: CrmModule
  tab: 'listings' | 'offers' | 'transactions'
  children: string
}) {
  return (
    <Link href={recordsHref(crm, tab)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
      <ArrowLeftIcon data-icon="inline-start" aria-hidden />
      {children}
    </Link>
  )
}

/** The breadcrumb of a record page: Team Admin, Leads & CRM, Listings & Transactions, the record. */
export function RecordCrumbs({ crm, current }: { crm: CrmModule; current: string }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/dashboard')} />}>
            Team Admin
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>Leads &amp; CRM</BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={recordsHref(crm)} />}>
            Listings &amp; Transactions
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

export function RecordNotFound({ crm, what }: { crm: CrmModule; what: string }) {
  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <EmptyResults
        icon={HouseIcon}
        title={`${what} not found`}
        description={`This ${what.toLowerCase()} does not exist, or does not belong to your organization.`}
        action={
          <BackButton crm={crm} tab="listings">
            Back to Listings & Transactions
          </BackButton>
        }
      />
    </div>
  )
}

/** A bar of parts of a whole, each with its label and share: the commission split, the interest in a property. */
export function ShareBar({
  parts,
  label,
}: {
  parts: ReadonlyArray<{ label: string; percent: number; text: string }>
  label: string
}) {
  const tones = ['bg-primary', 'bg-info', 'bg-warning']
  return (
    <div className="flex flex-col gap-3">
      <div className="bg-muted flex h-3 overflow-hidden rounded-full" role="img" aria-label={label}>
        {parts.map((p, i) => (
          <span
            key={p.label}
            className={cn('h-full', tones[i % tones.length])}
            style={{ width: `${p.percent}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label={label}>
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2.5 rounded-full', tones[i % tones.length])} />
            <span className="text-muted-foreground">{p.label}</span>
            <span className="font-medium tabular-nums">{p.text}</span>
            <span className="text-muted-foreground text-xs tabular-nums">{p.percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The workflow phase of a record, or that it is out of the line. */
export function PhaseLine({ phaseId }: { phaseId: string | null }) {
  const label = phaseLabel(phaseId)
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">Workflow phase: </span>
      <span className="font-medium">{label ?? 'Out of the line'}</span>
    </p>
  )
}

/** A deal's phase and what is left to finish it, to read. The agent works the deal; a Team Admin follows it. */
export function DealPhase({
  side,
  phaseId,
  leadId,
  scope,
}: {
  side: string
  phaseId: string | null
  leadId: string | null
  scope: TenantLeads
}) {
  const phases = phasesForPipeline('REALTOR', side === 'SELLER' ? 'SELLER_LISTING' : 'BUYER') ?? []
  const phase = phases.find((p) => p.id === phaseId)
  const lead: LeadRecord | undefined = scope.allLeads.find((l) => l.id === leadId)
  const results = useMemo(
    () =>
      phase && lead
        ? evaluatePhase(phase, lead, leadFacts(lead, undefined, scope.records), scope.confirmed)
        : [],
    [phase, lead, scope.confirmed, scope.records],
  )
  if (!phase) {
    return (
      <p className="text-muted-foreground text-sm">
        This deal is out of the line, so it has no phase to finish.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        Phase {phase.number}: <span className="font-semibold">{phase.name}</span>
      </p>
      {lead ? (
        <CriteriaList label={`Exit criteria of ${phase.name}`} results={results} />
      ) : (
        <p className="text-muted-foreground text-sm">The lead this deal came from is not in this account.</p>
      )}
    </div>
  )
}
