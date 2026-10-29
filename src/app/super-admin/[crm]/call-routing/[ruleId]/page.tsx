import type { Metadata } from 'next'
import { CrmPage } from '@/features/super-admin/pages/crm-page'
import { RuleDetailPage } from '@/features/super-admin/platform-control/call-routing/rule-detail-page'
import { CRM_MODULES } from '@/lib/crm-module'
import { mortgageRoutingRules, realtorRoutingRules } from '@/mocks/platform-control/call-routing'

export const metadata: Metadata = { title: 'Routing rule' }

/** The sample rules are built ahead of time; a rule created in the browser is rendered when it is opened. */
export function generateStaticParams() {
  return CRM_MODULES.flatMap((crm) =>
    (crm === 'mortgage' ? mortgageRoutingRules : realtorRoutingRules).map((rule) => ({
      crm,
      ruleId: rule.id,
    })),
  )
}

type Props = PageProps<'/super-admin/[crm]/call-routing/[ruleId]'>

export default function RoutingRule({ params }: Props) {
  return (
    <CrmPage params={params} slug={['call-routing']}>
      {(crm) => <Details params={params} crm={crm} />}
    </CrmPage>
  )
}

async function Details({ params, crm }: { params: Props['params']; crm: (typeof CRM_MODULES)[number] }) {
  const { ruleId } = await params
  return <RuleDetailPage crm={crm} ruleId={ruleId} />
}
