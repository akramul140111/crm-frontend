import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { LoanFileDetailPage } from '@/features/team-admin/leads-crm/loan-files/loan-file-detail-page'
import { resolveTeamAdminPage } from '@/features/team-admin/navigation/route-access'
import { mortgageLoans } from '@/mocks/modules/mortgage-crm'

/** The sample loan files, for the Mortgage CRM, the only CRM that has them. */
export function generateStaticParams() {
  return mortgageLoans.map((loan) => ({ crm: 'mortgage', loanId: loan.id }))
}

type Props = PageProps<'/team-admin/[crm]/loan-files/[loanId]'>

/** A loan file's own page, `/team-admin/mortgage/loan-files/<id>`. The Loan Files page links here; it needs the same permission as the list. */
export default function TeamAdminLoanFilePage({ params }: Props) {
  return (
    <Suspense fallback={<ComingSoonSkeleton />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<Props, 'params'>) {
  const { crm, loanId } = await params
  // The Loan Files page must exist in this CRM (Realtor has none); which file it is, is checked in the browser.
  if (!resolveTeamAdminPage(crm, ['loan-files'])) notFound()
  return <LoanFileDetailPage loanId={loanId} />
}
