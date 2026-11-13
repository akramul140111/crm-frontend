'use client'

import {
  ClipboardCheckIcon,
  FileSearchIcon,
  FileStackIcon,
  FlagIcon,
  GavelIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  PencilIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button, buttonVariants } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  computeLeadDetail,
  mortgageOfLoan,
} from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import { MortgageSections } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-mortgage'
import { loanFileRows } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import { LoanFileHero, LoanFileStepper } from '@/features/team-admin/leads-crm/loan-files/loan-file-header'
import { LoanBorrowers, LoanOverview } from '@/features/team-admin/leads-crm/loan-files/loan-file-overview'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { useLeadDetailLive } from '@/features/team-admin/leads-crm/lead-detail/use-lead-detail-live'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { EditLoanDialog } from '@/features/team-admin/leads-crm/records/edit-loan-dialog'
import { useEditLoan } from '@/features/team-admin/leads-crm/records/use-edit-loan'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'

/** One tab of a loan file's page, and the sections of the loan it shows (by the id the lead page gives them). */
export interface LoanFileTab {
  value: string
  label: string
  icon: LucideIcon
  sections: readonly string[]
}

/**
 * The tabs of a loan file. Overview and Borrowers have a design of their own; the others show the tables of the loan:
 * scenarios and lenders, the document vault with the verifications, the conditions with the underwriting result, the
 * fraud and compliance checks, and the milestones with the post-close follow-ups.
 */
export const LOAN_FILE_TABS: readonly LoanFileTab[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboardIcon, sections: [] },
  { value: 'borrowers', label: 'Borrowers', icon: UsersIcon, sections: [] },
  { value: 'lenders', label: 'Scenarios & lenders', icon: LandmarkIcon, sections: ['scenarios', 'lenders'] },
  { value: 'documents', label: 'Documents', icon: FileStackIcon, sections: ['documents', 'verification'] },
  { value: 'underwriting', label: 'Underwriting', icon: GavelIcon, sections: ['conditions', 'underwriting'] },
  { value: 'compliance', label: 'Compliance', icon: ClipboardCheckIcon, sections: ['compliance'] },
  { value: 'milestones', label: 'Milestones', icon: FlagIcon, sections: ['milestones'] },
]

/**
 * One loan file's own page, `/team-admin/<crm>/loan-files/<id>`: the borrower and the figures at the top, the steps the
 * file moves through, and tabs for everything the file holds. A person who may update loan files has **Edit loan file**.
 * It reads the signed-in organization's files only; one of another organization, or that does not exist, is "not found".
 */
export function LoanFileDetailPage({ loanId }: { loanId: string }) {
  const scope = useTenantLeads()
  const records = useRecordsData()
  if (!scope) return <ComingSoonSkeleton />
  const file = loanFileRows(scope.people.tenantId, records).find((f) => f.id === loanId)
  if (!file) return <LoanFileNotFound scope={scope} />
  return <LoanFileView scope={scope} file={file} />
}

function LoanFileNotFound({ scope }: { scope: TenantLeads }) {
  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.people.crm}>
      <EmptyResults
        icon={FileSearchIcon}
        title="Loan file not found"
        description="This loan file does not exist, or does not belong to your organization."
        action={
          <Link
            href={crmPath(scope.people.crm, '/team-admin/loan-files')}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Back to loan files
          </Link>
        }
      />
    </div>
  )
}

function LoanFileView({
  scope,
  file,
}: {
  scope: TenantLeads
  file: ReturnType<typeof loanFileRows>[number]
}) {
  const { people } = scope
  const lead = scope.allLeads.find((l) => l.id === file.leadId) ?? null
  const records = useRecordsData()
  const loanRecord = records.loans.find((l) => l.id === file.id && l.tenantId === people.tenantId)
  const asked = useSearchParams().get('tab')
  const [tab, setTab] = useState(() => LOAN_FILE_TABS.find((t) => t.value === asked)?.value ?? 'overview')
  const live = useLeadDetailLive()
  const editor = useEditLoan(scope)
  const [editing, setEditing] = useState(false)
  const m = useMemo(
    () => (loanRecord ? mortgageOfLoan(loanRecord, live.fees, records) : null),
    [loanRecord, live.fees, records],
  )
  const detail = useMemo(() => (lead ? computeLeadDetail(lead, undefined, live) : null), [lead, live])
  const nameOf = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? `${user.firstName} ${user.lastName}` : 'Not assigned'
  }
  if (!m || !loanRecord) return <LoanFileNotFound scope={scope} />
  const stoppedAt = loanRecord.withdrawnAt ?? loanRecord.deniedAt ?? null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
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
            <BreadcrumbLink render={<Link href={crmPath(people.crm, '/team-admin/loan-files')} />}>
              Loan Files
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{file.loanNumber}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <LoanFileHero
        file={file}
        lead={lead}
        crm={people.crm}
        loan={m.loan}
        action={
          editor.mayEdit ? (
            <Button size="sm" onClick={() => setEditing(true)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit loan file
            </Button>
          ) : undefined
        }
      />
      <EditLoanDialog
        loan={loanRecord}
        borrower={file.borrower}
        scope={scope}
        editor={editor}
        open={editing}
        onOpenChange={setEditing}
      />
      <LoanFileStepper file={file} stoppedAt={stoppedAt} />

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Loan file sections" className="max-w-full">
          {LOAN_FILE_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              <t.icon aria-hidden className="size-4" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          {detail ? (
            <LoanOverview file={file} m={m} detail={detail} scope={scope} />
          ) : (
            <p className="text-muted-foreground text-sm">
              The lead this file came from is not in this account.
            </p>
          )}
        </TabsContent>
        <TabsContent value="borrowers">
          <LoanBorrowers m={m} />
        </TabsContent>
        {LOAN_FILE_TABS.filter((t) => t.sections.length > 0).map((t) => (
          <TabsContent key={t.value} value={t.value} className="flex flex-col gap-6">
            {lead && detail ? (
              <MortgageSections
                group="loan"
                only={t.sections}
                scope={scope}
                lead={lead}
                detail={{ ...detail, mortgage: m }}
                nameOf={nameOf}
              />
            ) : (
              <p className="text-muted-foreground text-sm">
                The lead this file came from is not in this account.
              </p>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
