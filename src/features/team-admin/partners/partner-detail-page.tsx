'use client'

import {
  ArrowLeftIcon,
  BadgeDollarSignIcon,
  BriefcaseBusinessIcon,
  HandshakeIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  MailIcon,
  NotebookPenIcon,
  PencilIcon,
  PhoneIcon,
  ReceiptTextIcon,
  SendIcon,
  TrendingUpIcon,
  UsersRoundIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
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
import { initials } from '@/features/super-admin/platform-control/shared/format'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { AgreementDialog, PartnerFormDialog } from '@/features/team-admin/partners/partner-form-dialog'
import {
  ActivityTab,
  DealsTab,
  FeesTab,
  LeadsTab,
  OverviewTab,
  ReferredOutTab,
} from '@/features/team-admin/partners/partner-detail-sections'
import {
  PARTNER_STATUS_LABEL,
  PARTNER_STATUS_TONE,
  PARTNER_TYPE_LABEL,
  PORTAL_LABEL,
  feeText,
  partnerStats,
  usd,
} from '@/features/team-admin/partners/partner-model'
import { PartnerNoteDialog } from '@/features/team-admin/partners/partner-note-dialog'
import type { ReferralPartner } from '@/features/team-admin/partners/partner-types'
import {
  PartnerConfirmDialog,
  usePartnerActions,
  type PartnerConfirm,
} from '@/features/team-admin/partners/use-partner-actions'
import { useTenantPartners, type TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'

const PARTNERS_PATH = '/team-admin/referral-partners'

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
    <div className="flex min-w-0 items-start gap-3 px-4 py-3" data-slot="partner-kpi">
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
 * One referral partner's own page, `/team-admin/<crm>/referral-partners/<id>`, for both CRMs: who they are and how to reach
 * them, how their leads, deals and fees are going, the leads the team sent to them, their notes and everything that happened
 * on their account. A person with permission can edit them, change their fee agreement, add a note, activate, deactivate or
 * suspend them and give or take away portal access. A partner of another organization, or one that does not exist, is "not found".
 */
export function PartnerDetailPage({ partnerId }: { partnerId: string }) {
  const scope = useTenantPartners()
  if (!scope) return <ComingSoonSkeleton />
  const partner = scope.partners.find((p) => p.id === partnerId)
  if (!partner) return <PartnerNotFound scope={scope} />
  return <PartnerDetailView scope={scope} partner={partner} />
}

function PartnerNotFound({ scope }: { scope: TenantPartners }) {
  const crm = scope.leads.people.crm
  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <EmptyResults
        icon={HandshakeIcon}
        title="Referral partner not found"
        description="This partner does not exist, or does not belong to your organization."
        action={
          <Link
            href={crmPath(crm, PARTNERS_PATH)}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to Referral Partners
          </Link>
        }
      />
    </div>
  )
}

function PartnerDetailView({ scope, partner }: { scope: TenantPartners; partner: ReferralPartner }) {
  const { people } = scope.leads
  const crm = people.crm
  const actions = usePartnerActions(scope)
  const [editing, setEditing] = useState(false)
  const [agreement, setAgreement] = useState(false)
  const [noting, setNoting] = useState(false)
  const [confirm, setConfirm] = useState<PartnerConfirm | null>(null)
  const canUpdate = people.can('referral_partner:update')
  const canFee = people.can('referral_fee:update')

  const leads = useMemo(() => scope.leadsOf(partner.id), [scope, partner.id])
  const stats = useMemo(
    () => partnerStats(partner.id, leads, scope.fees, scope.outbound),
    [partner.id, leads, scope.fees, scope.outbound],
  )
  const fees = useMemo(() => scope.fees.filter((f) => f.partnerId === partner.id), [scope.fees, partner.id])
  const dealCount = scope.deals.filter((d) => d.partnerId === partner.id).length
  const outboundCount = scope.outbound.filter((o) => o.partnerId === partner.id).length
  const activity = useMemo(
    () =>
      scope.activity
        .filter((a) => a.partnerId === partner.id)
        .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)),
    [scope.activity, partner.id],
  )
  const standing = actions.standingItems(partner, setConfirm)

  const tabs = [
    { value: 'overview', label: 'Overview', icon: LayoutDashboardIcon },
    { value: 'leads', label: `Leads (${stats.leads})`, icon: UsersRoundIcon },
    {
      value: 'deals',
      label: `${crm === 'mortgage' ? 'Loan files' : 'Deals'} (${dealCount})`,
      icon: BriefcaseBusinessIcon,
    },
    { value: 'fees', label: `Fees (${fees.length})`, icon: ReceiptTextIcon },
    { value: 'outbound', label: `Referred out (${outboundCount})`, icon: SendIcon },
    { value: 'activity', label: `Activity (${activity.length})`, icon: HistoryIcon },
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
            <BreadcrumbLink render={<Link href={crmPath(crm, PARTNERS_PATH)} />}>
              Referral Partners
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{partner.fullName}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="overflow-hidden py-0" data-slot="partner-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <Avatar className="size-14 rounded-xl after:rounded-xl">
              <AvatarFallback className="bg-primary text-primary-foreground rounded-xl text-lg font-semibold">
                {initials(partner.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex min-w-0 flex-col">
                <h1 className="text-2xl leading-tight font-semibold break-words">{partner.fullName}</h1>
                {partner.companyName && (
                  <p className="text-muted-foreground text-sm">{partner.companyName}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={PARTNER_STATUS_TONE[partner.status]}>
                  {PARTNER_STATUS_LABEL[partner.status]}
                </StatusBadge>
                <Badge variant="outline">{PARTNER_TYPE_LABEL[partner.partnerType]}</Badge>
                <Badge variant="secondary">Portal: {PORTAL_LABEL[partner.portalAccessStatus]}</Badge>
                <Badge variant="secondary">{feeText(partner)}</Badge>
              </div>
              <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <a
                  href={`mailto:${partner.email}`}
                  className="hover:text-foreground flex items-center gap-1.5 break-words"
                >
                  <MailIcon aria-hidden className="size-4 shrink-0" />
                  {partner.email}
                </a>
                <a href={`tel:${partner.phone}`} className="hover:text-foreground flex items-center gap-1.5">
                  <PhoneIcon aria-hidden className="size-4 shrink-0" />
                  {partner.phone}
                </a>
                {partner.licenseNumber && <span>License {partner.licenseNumber}</span>}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={crmPath(crm, PARTNERS_PATH)}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to Referral Partners
            </Link>
            {canUpdate && (
              <Button size="sm" onClick={() => setEditing(true)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit partner
              </Button>
            )}
            {canFee && (
              <Button size="sm" variant="outline" onClick={() => setAgreement(true)}>
                <BadgeDollarSignIcon data-icon="inline-start" aria-hidden />
                Fee agreement
              </Button>
            )}
            {canUpdate && (
              <Button size="sm" variant="outline" onClick={() => setNoting(true)}>
                <NotebookPenIcon data-icon="inline-start" aria-hidden />
                Add a note
              </Button>
            )}
            {standing.length > 0 && <RowActionsMenu label={partner.fullName} actions={standing} />}
          </div>
        </div>
        <div
          role="group"
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5"
          aria-label="Key numbers of the partner"
        >
          <Kpi icon={UsersRoundIcon} label="Leads sent" value={stats.leads} note="By this partner" />
          <Kpi
            icon={TrendingUpIcon}
            label="Converted"
            value={stats.conversion === null ? '—' : `${stats.conversion}%`}
            note={`${stats.converted} of ${stats.leads} leads`}
          />
          <Kpi icon={SendIcon} label="Referred out" value={stats.outbound} note="Sent to this partner" />
          <Kpi icon={WalletIcon} label="Fees paid" value={usd(stats.feesPaid)} />
          <Kpi icon={ReceiptTextIcon} label="Fees pending" value={usd(stats.feesPending)} />
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Partner sections" className="max-w-full">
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
            partner={partner}
            leads={leads}
            stats={stats}
            fees={fees}
            activity={activity}
            onNote={canUpdate ? () => setNoting(true) : undefined}
            onAgreement={canFee ? () => setAgreement(true) : undefined}
          />
        </TabsContent>
        <TabsContent value="leads">
          <LeadsTab scope={scope} leads={leads} />
        </TabsContent>
        <TabsContent value="deals">
          <DealsTab scope={scope} partner={partner} />
        </TabsContent>
        <TabsContent value="fees">
          <FeesTab scope={scope} fees={fees} />
        </TabsContent>
        <TabsContent value="outbound">
          <ReferredOutTab scope={scope} partner={partner} />
        </TabsContent>
        <TabsContent value="activity">
          <ActivityTab scope={scope} activity={activity} />
        </TabsContent>
      </Tabs>

      <PartnerFormDialog scope={scope} partner={partner} open={editing} onOpenChange={setEditing} />
      {agreement && <AgreementDialog scope={scope} partner={partner} open onOpenChange={setAgreement} />}
      <PartnerNoteDialog scope={scope} partner={partner} open={noting} onOpenChange={setNoting} />
      <PartnerConfirmDialog
        confirm={confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        actions={actions}
      />
    </div>
  )
}
