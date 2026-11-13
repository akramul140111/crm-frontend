import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** The address of an AI draft's own page: `/team-admin/<crm>/ai-draft-approvals/<id>`. */
export const draftHref = (crm: CrmModule, draftId: string) =>
  crmPath(crm, `/team-admin/ai-draft-approvals/${draftId}`)
