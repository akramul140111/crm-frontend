'use client'

import { ArrowLeftIcon, UserSearchIcon } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyResults } from '@/components/admin/empty-results'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { buttonVariants } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { computeLeadDetail } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import {
  ArchiveLeadDialog,
  FollowUpDialog,
  ManageAgentsDialog,
  TimelineEntryDialog,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-dialogs'
import {
  LeadDetailsCard,
  ReferralCard,
  TasksCard,
  TimelineCard,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-common'
import { leadTabsFor, startTab } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-tabs'
import { LeadRecordsPanel } from '@/features/team-admin/leads-crm/records/lead-records-panel'
import { LenderMatchingCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-lender-matching'
import { LeadDetailHeader } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-header'
import { MortgageSections } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-mortgage'
import { RealtorSections } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-realtor'
import {
  LeadDetailSidebar,
  type SidebarAction,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-sidebar'
import { SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import {
  AssignLeadsDialog,
  MoveStageDialog,
  TagLeadsDialog,
} from '@/features/team-admin/leads-crm/leads/lead-dialogs'
import { LeadPhasePanel } from '@/features/team-admin/leads-crm/leads/lead-phase-panel'
import { useLeadMove } from '@/features/team-admin/leads-crm/leads/use-lead-move'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { useLeadDetailLive } from '@/features/team-admin/leads-crm/lead-detail/use-lead-detail-live'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { useAppDispatch } from '@/redux/hooks'
import { communicationNowIso } from '@/redux/communication/clock'
import { consentRequested, leadDeleted, leadNoteAdded } from '@/redux/team-admin/leads-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'
import { NO_RECORDS } from '@/features/team-admin/leads-crm/records/lead-records'
import { useLeadRecordsIndex } from '@/features/team-admin/leads-crm/records/use-records'

/**
 * One lead's own page, for both CRMs. The header says who the lead is and how to reach them. Under it the page is in tabs
 * (see lead-detail-tabs.ts): the overview has the workflow card, which says where the lead is and what is left in the
 * phase; then come the sections for the CRM (loan details for Mortgage, buyer or seller details for Realtor), the tasks and
 * the timeline, each in a tab of its own. The rail on the right holds the actions and stays beside every tab. It reads
 * the signed-in organization's records only: a lead of another organization or CRM, or one that does not exist, is "not found".
 */
export function LeadDetailPage({ leadId }: { leadId: string }) {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  const lead = scope.leads.find((l) => l.id === leadId)
  if (!lead) return <LeadNotFound scope={scope} />
  return <LeadDetailView scope={scope} lead={lead} />
}

function LeadNotFound({ scope }: { scope: TenantLeads }) {
  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.people.crm}>
      <EmptyResults
        icon={UserSearchIcon}
        title="Lead not found"
        description="This lead does not exist, or does not belong to your organization or this CRM."
        action={
          <Link
            href={crmPath(scope.people.crm, '/team-admin/leads')}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to leads
          </Link>
        }
      />
    </div>
  )
}

function LeadDetailView({ scope, lead }: { scope: TenantLeads; lead: TenantLeads['leads'][number] }) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const live = useLeadDetailLive()
  const detail = useMemo(() => computeLeadDetail(lead, undefined, live), [lead, live])
  const { moveLead, openGate, gateDialog } = useLeadMove(scope)
  const [action, setAction] = useState<SidebarAction | 'entry' | null>(null)
  const close = () => setAction(null)
  const canUpdate = people.can('lead:update')
  const router = useRouter()
  // A lead that has a loan file, listing, offer or deal is kept, so no record loses its lead.
  const related = (useLeadRecordsIndex(scope).get(lead.id) ?? NO_RECORDS).total
  const deleteBlocked =
    related > 0 ? 'This lead has related records, so it cannot be deleted. Archive it instead.' : null
  const deleteLead = () => {
    if (!people.can('lead:delete') || deleteBlocked) return
    dispatch(leadDeleted({ leadId: lead.id, byUserId: people.actorId }))
    dispatch(
      auditLogged({
        tenantId: people.tenantId,
        action: 'LEAD_DELETED',
        category: 'USER_ACTION',
        entityType: 'LEAD',
        entityId: lead.id,
        changes: [{ field: 'contactName', oldValue: lead.contactName, newValue: null }],
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success('Lead deleted', `${lead.contactName} was removed.`)
    router.push(crmPath(people.crm, '/team-admin/leads'))
  }
  const nameOf = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Not assigned'
  }
  const pending = detail.mortgage?.checklist.pending ?? []
  const mortgage = lead.vertical === 'MORTGAGE'
  const tabs = leadTabsFor(lead.vertical)
  // A link such as ?tab=documents opens that tab when the lead has it.
  const asked = useSearchParams().get('tab')
  const [tab, setTab] = useState(() => startTab(tabs, asked))
  // The tab follows the address when it changes, so a link to ?tab=records opens it on a lead page that was open before.
  const [followed, setFollowed] = useState(asked)
  if (followed !== asked) {
    setFollowed(asked)
    setTab(startTab(tabs, asked))
  }

  return (
    <div className="flex w-full flex-col gap-4" data-crm={people.crm}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(people.crm, '/team-admin/dashboard')} />}>
              Team Admin
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Leads &amp; CRM</BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(people.crm, '/team-admin/leads')} />}>
              Leads
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{lead.contactName}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <LeadDetailHeader lead={lead} scope={scope} detail={detail} />
          {lead.dispositionReason && (
            <Alert>
              <AlertDescription>
                This lead is out of the line. Reopen it from the actions on the right to work it again.
              </AlertDescription>
            </Alert>
          )}
          <Tabs value={tab} onValueChange={setTab} className="gap-6">
            <TabsList aria-label="Lead sections" className="max-w-full">
              {tabs.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  <t.icon aria-hidden className="size-4" />
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="overview" className="flex flex-col gap-6">
              <SectionCard
                id="workflow-phase"
                title="Workflow phase"
                description="Where the lead is in the workflow and what is left before it can move on."
              >
                <LeadPhasePanel lead={lead} scope={scope} onRequestMove={moveLead} />
              </SectionCard>
              {mortgage && <LenderMatchingCard lead={lead} scope={scope} detail={detail} />}
              <LeadDetailsCard
                lead={lead}
                scope={scope}
                detail={detail}
                onAskPermission={
                  canUpdate
                    ? () => {
                        dispatch(consentRequested({ leadId: lead.id, byUserId: people.actorId }))
                        notify.success(
                          'Permission requested',
                          `${lead.contactName} was asked for permission.`,
                        )
                      }
                    : undefined
                }
              />
              <ReferralCard detail={detail} nameOf={nameOf} />
            </TabsContent>

            <TabsContent value="records" className="flex flex-col gap-6">
              <LeadRecordsPanel lead={lead} scope={scope} nameOf={nameOf} />
            </TabsContent>

            {mortgage ? (
              <>
                <TabsContent value="loan" className="flex flex-col gap-6">
                  <MortgageSections group="loan" scope={scope} lead={lead} detail={detail} nameOf={nameOf} />
                </TabsContent>
                <TabsContent value="lenders" className="flex flex-col gap-6">
                  <MortgageSections
                    group="lenders"
                    scope={scope}
                    lead={lead}
                    detail={detail}
                    nameOf={nameOf}
                  />
                </TabsContent>
                <TabsContent value="documents" className="flex flex-col gap-6">
                  <MortgageSections
                    group="documents"
                    scope={scope}
                    lead={lead}
                    detail={detail}
                    nameOf={nameOf}
                  />
                </TabsContent>
                <TabsContent value="tasks" className="flex flex-col gap-6">
                  <TasksCard detail={detail} nameOf={nameOf} />
                  <MortgageSections
                    group="milestones"
                    scope={scope}
                    lead={lead}
                    detail={detail}
                    nameOf={nameOf}
                  />
                </TabsContent>
              </>
            ) : (
              <>
                <TabsContent value="client" className="flex flex-col gap-6">
                  <RealtorSections group="client" lead={lead} detail={detail} nameOf={nameOf} />
                </TabsContent>
                <TabsContent value="deal" className="flex flex-col gap-6">
                  <RealtorSections group="deal" lead={lead} detail={detail} nameOf={nameOf} />
                </TabsContent>
                <TabsContent value="tasks" className="flex flex-col gap-6">
                  <TasksCard detail={detail} nameOf={nameOf} />
                </TabsContent>
              </>
            )}

            <TabsContent value="timeline" className="flex flex-col gap-6">
              <TimelineCard
                scope={scope}
                lead={lead}
                detail={detail}
                nameOf={nameOf}
                onAdd={canUpdate ? () => setAction('entry') : undefined}
              />
            </TabsContent>
          </Tabs>
        </div>

        <LeadDetailSidebar
          lead={lead}
          scope={scope}
          detail={detail}
          deleteBlocked={deleteBlocked}
          onAction={setAction}
          onRequestDocs={() => {
            const list = pending.map((p) => p.title).join(', ')
            dispatch(
              leadNoteAdded({
                leadId: lead.id,
                kind: 'NOTE',
                text: list ? `Asked the borrower for documents: ${list}` : 'Asked the borrower for documents',
                byUserId: people.actorId,
              }),
            )
            notify.success('Documents requested', 'The request is on the timeline.')
          }}
        />
      </div>

      <AssignLeadsDialog
        open={action === 'assign'}
        onOpenChange={(o) => !o && close()}
        scope={scope}
        leadIds={[lead.id]}
      />
      <TagLeadsDialog
        open={action === 'tag'}
        onOpenChange={(o) => !o && close()}
        scope={scope}
        leadIds={[lead.id]}
      />
      <MoveStageDialog
        open={action === 'move'}
        onOpenChange={(o) => !o && close()}
        scope={scope}
        leadIds={[lead.id]}
        onBlocked={openGate}
      />
      <ManageAgentsDialog
        open={action === 'agents'}
        onOpenChange={(o) => !o && close()}
        scope={scope}
        lead={lead}
      />
      <FollowUpDialog
        open={action === 'follow-up'}
        onOpenChange={(o) => !o && close()}
        scope={scope}
        lead={lead}
      />
      <ArchiveLeadDialog
        open={action === 'archive'}
        onOpenChange={(o) => !o && close()}
        scope={scope}
        lead={lead}
      />
      <ConfirmDialog
        open={action === 'delete'}
        onOpenChange={(o) => !o && close()}
        title={`Delete ${lead.contactName}?`}
        description="The lead and its timeline, tags and agents are removed for good. This cannot be undone. To keep the lead out of the line without losing it, archive it instead."
        confirmLabel="Delete lead"
        destructive
        onConfirm={deleteLead}
      />
      <TimelineEntryDialog
        open={action === 'entry'}
        onOpenChange={(o) => !o && close()}
        scope={scope}
        lead={lead}
      />
      {gateDialog}
    </div>
  )
}
