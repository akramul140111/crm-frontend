'use client'

import {
  ArrowLeftIcon,
  CalendarClockIcon,
  CheckCheckIcon,
  CopyIcon,
  FileSearchIcon,
  MailIcon,
  MailOpenIcon,
  MegaphoneIcon,
  MessageSquareTextIcon,
  MessageSquareReplyIcon,
  PencilIcon,
  PlayIcon,
  SendIcon,
  ShieldCheckIcon,
  UsersIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { CampaignFormDialog } from '@/features/super-admin/communication/campaigns/campaign-form-dialog'
import { CAMPAIGN_TYPES } from '@/features/super-admin/communication/campaigns/campaign-form'
import { useCampaignActions } from '@/features/super-admin/communication/campaigns/use-campaign-actions'
import { useCommunicationScope } from '@/features/super-admin/communication/shared/scope'
import { formatDate, formatNumber } from '@/features/super-admin/communication/shared/format'
import { CampaignStatusBadge } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { FieldGrid, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import {
  campaignFunnel,
  campaignLosses,
  campaignRates,
  hasResults,
  scheduleWords,
  statusActions,
  stepTimeline,
} from '@/features/team-admin/outreach/campaign-detail-model'
import { Kpi, ShareBar } from '@/features/team-admin/outreach/detail-ui'
import { TeamAdminCommunicationScope } from '@/features/team-admin/communications/communication-scope'
import { useTenantPeople } from '@/features/team-admin/people/use-tenant-people'
import type { CrmModule } from '@/lib/crm-module'
import type { Campaign } from '@/mocks/communication/types'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'results', label: 'Results' },
  { value: 'steps', label: 'Message steps' },
] as const

const dash = (value: number | null, suffix = '%') => (value === null ? '–' : `${value}${suffix}`)

/**
 * One campaign's own page, `/team-admin/<crm>/campaigns/<id>`: who it goes to and when, how it has done, and the messages
 * it sends. A person who may update campaigns can edit it and move it between statuses; one who may create can copy it.
 * Nothing is sent from here: the numbers are sample data.
 */
export function CampaignDetailPage({ campaignId }: { campaignId: string }) {
  const people = useTenantPeople()
  if (!people) return <ComingSoonSkeleton />
  return (
    <TeamAdminCommunicationScope people={people}>
      <CampaignDetail crm={people.crm} campaignId={campaignId} />
    </TeamAdminCommunicationScope>
  )
}

function Crumbs({ crm, last }: { crm: CrmModule; last: string }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/dashboard')} />}>
            Team Admin
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>Outreach &amp; Compliance</BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/campaigns')} />}>
            Campaigns
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{last}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

function CampaignDetail({ crm, campaignId }: { crm: CrmModule; campaignId: string }) {
  const { data } = useCommunication(crm)
  const campaign = data.campaigns.find((c) => c.id === campaignId)
  if (!campaign) {
    return (
      <div className="flex w-full flex-col gap-6" data-crm={crm}>
        <EmptyResults
          icon={FileSearchIcon}
          title="Campaign not found"
          description="This campaign does not exist in this CRM."
          action={
            <Link
              href={crmPath(crm, '/team-admin/campaigns')}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Back to campaigns
            </Link>
          }
        />
      </div>
    )
  }
  return <CampaignView crm={crm} campaign={campaign} />
}

function CampaignView({ crm, campaign }: { crm: CrmModule; campaign: Campaign }) {
  const { data } = useCommunication(crm)
  const { can } = useCommunicationScope()
  const { change, duplicate } = useCampaignActions(crm)
  const [editing, setEditing] = useState(false)
  const asked = useSearchParams().get('tab')
  const [tab, setTab] = useState<string>(() => TABS.find((t) => t.value === asked)?.value ?? 'overview')

  const canUpdate = can('marketing_campaign:update')
  const canCreate = can('marketing_campaign:create')
  const email = campaign.channel === 'EMAIL'
  const rates = campaignRates(campaign)
  const results = hasResults(campaign)
  const actions = canUpdate ? statusActions(campaign.status) : []
  const main = actions.find((a) => a.primary)
  const more: RowAction[] = [
    ...(canCreate ? [{ label: 'Duplicate', icon: CopyIcon, onSelect: () => duplicate(campaign) }] : []),
    ...actions
      .filter((a) => !a.primary)
      .map((a, i) => ({
        label: a.label,
        onSelect: () => change(campaign, a.to),
        separated: i === 0 && canCreate,
        destructive: false,
      })),
  ]
  const steps = stepTimeline(campaign, data.templates)
  const ChannelIcon = email ? MailIcon : MessageSquareTextIcon

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <Crumbs crm={crm} last={campaign.name} />

      <Card className="overflow-hidden py-0" data-slot="campaign-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              <MegaphoneIcon aria-hidden className="size-7" />
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">{campaign.name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <CampaignStatusBadge status={campaign.status} />
                <Badge variant="outline">{CAMPAIGN_TYPES[campaign.campaignType]}</Badge>
                <Badge variant="secondary">
                  <ChannelIcon aria-hidden data-icon="inline-start" />
                  {email ? 'Email' : 'Text'}
                </Badge>
              </div>
              <p className="text-muted-foreground max-w-prose text-sm">
                To {campaign.audience} ({formatNumber(campaign.audienceSize)} people) ·{' '}
                {scheduleWords(campaign, formatDate)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={crmPath(crm, '/team-admin/campaigns')}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ArrowLeftIcon data-icon="inline-start" aria-hidden />
              Back to campaigns
            </Link>
            {canUpdate && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit campaign
              </Button>
            )}
            {main && (
              <Button size="sm" onClick={() => change(campaign, main.to)}>
                {main.to === 'ACTIVE' ? (
                  <PlayIcon data-icon="inline-start" aria-hidden />
                ) : (
                  <CalendarClockIcon data-icon="inline-start" aria-hidden />
                )}
                {main.label}
              </Button>
            )}
            {more.length > 0 && <RowActionsMenu label={campaign.name} actions={more} />}
          </div>
        </div>
        <div
          role="group"
          aria-label="How the campaign has done"
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5"
        >
          <Kpi
            icon={UsersIcon}
            label="Audience"
            value={formatNumber(campaign.audienceSize)}
            note="People it is meant for"
          />
          <Kpi
            icon={SendIcon}
            label="Sent"
            value={formatNumber(campaign.metrics.sent)}
            note={results ? `${formatNumber(campaign.metrics.recipients)} recipients` : 'Nothing sent yet'}
          />
          <Kpi
            icon={CheckCheckIcon}
            label="Delivered"
            value={dash(rates.delivery)}
            note={results ? `${formatNumber(campaign.metrics.delivered)} messages` : undefined}
          />
          <Kpi
            icon={MailOpenIcon}
            label="Open rate"
            value={dash(rates.open)}
            note={email ? 'Of delivered emails' : 'Not tracked for text'}
          />
          <Kpi
            icon={MessageSquareReplyIcon}
            label="Reply rate"
            value={dash(rates.reply)}
            note={results ? `${formatNumber(campaign.metrics.replied)} replies` : undefined}
          />
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Campaign sections" className="max-w-full">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
              {t.value === 'steps' && ` (${steps.length})`}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="grid gap-6 lg:grid-cols-3">
          <SectionCard
            id="campaign-details"
            title="Campaign details"
            description="What this campaign is and who set it up."
            className="lg:col-span-2"
          >
            <FieldGrid
              className="xl:grid-cols-3"
              items={[
                { label: 'Campaign ID', value: <span className="font-mono text-xs">{campaign.id}</span> },
                { label: 'Type', value: CAMPAIGN_TYPES[campaign.campaignType] },
                { label: 'Channel', value: email ? 'Email' : 'Text message' },
                { label: 'Audience', value: campaign.audience },
                { label: 'Audience size', value: `${formatNumber(campaign.audienceSize)} people` },
                { label: 'Steps', value: `${campaign.steps.length}` },
                { label: 'Starts', value: campaign.startAt ? formatDate(campaign.startAt) : 'Not set' },
                { label: 'Ends', value: campaign.endAt ? formatDate(campaign.endAt) : 'No end date' },
                { label: 'Created', value: formatDate(campaign.createdAt) },
                { label: 'Created by', value: staffName(campaign.createdByUserId) },
              ]}
            />
          </SectionCard>

          <SectionCard
            id="campaign-consent"
            title="Who it reaches"
            description="Consent is checked for every send."
          >
            <p className="text-sm">
              Contacts without consent for {email ? 'email' : 'text messages'}, and suppressed addresses, are
              left out when the campaign runs.
            </p>
            <p className="text-sm">
              <span className="text-2xl font-semibold tabular-nums">
                {formatNumber(campaign.metrics.suppressed)}
              </span>{' '}
              <span className="text-muted-foreground">left out so far</span>
            </p>
            <Link
              href={crmPath(crm, '/team-admin/consent-dnc')}
              className={buttonVariants({ variant: 'outline', size: 'sm', className: 'w-fit' })}
            >
              <ShieldCheckIcon data-icon="inline-start" aria-hidden />
              Open Consent &amp; DNC
            </Link>
          </SectionCard>
        </TabsContent>

        <TabsContent value="results" className="grid gap-6 lg:grid-cols-3">
          <SectionCard
            id="campaign-funnel"
            title="Delivery funnel"
            description="Each step as a share of the people the campaign was meant for."
            className="lg:col-span-2"
          >
            {!results && (
              <Alert>
                <AlertDescription>
                  This campaign has not sent anything yet, so there are no results to show.
                </AlertDescription>
              </Alert>
            )}
            <ol className="flex flex-col gap-4" aria-label="Delivery funnel">
              {campaignFunnel(campaign).map((stage) => (
                <li key={stage.key} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{stage.label}</span>
                    <span className="tabular-nums">
                      <span className="font-semibold">{formatNumber(stage.count)}</span>
                      <span className="text-muted-foreground">
                        {' '}
                        · {dash(stage.ofRecipients)} of recipients
                        {stage.ofPrevious !== null && ` · ${stage.ofPrevious}% of the step before`}
                      </span>
                    </span>
                  </div>
                  <ShareBar value={stage.ofRecipients} />
                </li>
              ))}
            </ol>
          </SectionCard>

          <div className="flex flex-col gap-6">
            <SectionCard
              id="campaign-rates"
              title="Rates"
              description="Worked out from the numbers on the left."
            >
              <dl className="grid grid-cols-2 gap-4">
                {[
                  ['Delivered', rates.delivery, 'Of sent'],
                  ['Opened', rates.open, 'Of delivered'],
                  ['Clicked', rates.click, 'Of delivered'],
                  ['Bounced', rates.bounce, 'Of sent'],
                ].map(([label, value, note]) => (
                  <div key={label as string} className="flex flex-col">
                    <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                      {label}
                    </dt>
                    <dd className="text-xl font-semibold tabular-nums">{dash(value as number | null)}</dd>
                    <dd className="text-muted-foreground text-xs">{note}</dd>
                  </div>
                ))}
              </dl>
            </SectionCard>
            <SectionCard
              id="campaign-losses"
              title="Not reached or opted out"
              description="People who did not get the message, or asked to stop."
            >
              <ul className="flex flex-col gap-3">
                {campaignLosses(campaign).map((loss) => (
                  <li key={loss.key} className="flex items-start justify-between gap-3 text-sm">
                    <span className="flex flex-col">
                      <span className="font-medium">{loss.label}</span>
                      <span className="text-muted-foreground text-xs">{loss.note}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatNumber(loss.count)}</span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          </div>
          <p className="text-muted-foreground text-xs lg:col-span-3">
            These results are sample data. Nothing is sent from this page.
          </p>
        </TabsContent>

        <TabsContent value="steps">
          <SectionCard
            id="campaign-steps"
            title="Message steps"
            description="What the campaign sends, in the order it runs."
          >
            <ol className="flex flex-col" aria-label="Campaign steps">
              {steps.map((step, index) => (
                <li key={step.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {index < steps.length - 1 && (
                    <span aria-hidden className="bg-border absolute top-9 bottom-0 left-4 w-px" />
                  )}
                  <span className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold">
                    {step.order}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-xl border p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{step.when}</p>
                      <Badge variant="secondary">
                        <ChannelIcon aria-hidden data-icon="inline-start" />
                        {email ? 'Email' : 'Text'}
                      </Badge>
                      {step.condition && <Badge variant="outline">Only if: {step.condition}</Badge>}
                    </div>
                    {step.template ? (
                      <>
                        <p className="text-sm font-medium">{step.template.name}</p>
                        {step.template.subject && (
                          <p className="text-muted-foreground text-sm">Subject: {step.template.subject}</p>
                        )}
                        <p className="bg-muted/50 line-clamp-4 rounded-lg p-3 text-sm whitespace-pre-line">
                          {step.template.body}
                        </p>
                        {step.template.status !== 'ACTIVE' && (
                          <p className="text-warning-foreground text-xs">
                            This template is {step.template.status.toLowerCase()}, so the campaign cannot be
                            activated until it is replaced.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-muted-foreground text-sm">No template chosen for this step.</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </SectionCard>
        </TabsContent>
      </Tabs>

      <CampaignFormDialog crm={crm} campaign={campaign} open={editing} onOpenChange={setEditing} />
    </div>
  )
}
