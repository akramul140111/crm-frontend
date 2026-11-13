'use client'

import { notify } from '@/components/admin/notify'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import type { Campaign, CampaignStatus } from '@/mocks/communication/types'
import {
  activationProblem,
  campaignDuplicated,
  campaignStatusChanged,
} from '@/redux/communication/communication-slice'

const STATUS_WORDS: Partial<Record<CampaignStatus, string>> = {
  ACTIVE: 'activated',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  ARCHIVED: 'archived',
  DRAFT: 'moved to draft',
}

/**
 * What can be done to a campaign besides editing it: move it to another status, and make a draft copy. The campaigns list
 * and a campaign's own page both use this, so they follow the same rules: a campaign cannot be activated while one of its
 * steps uses a template that is not active, and nothing is sent.
 */
export function useCampaignActions(crm: CrmModule) {
  const { data, dispatch, stamp } = useCommunication(crm)
  return {
    change(c: Campaign, status: CampaignStatus) {
      if (status === 'ACTIVE') {
        const problem = activationProblem(data, c.steps)
        if (problem) {
          notify.error('Cannot activate this campaign', problem)
          return
        }
      }
      dispatch(campaignStatusChanged({ crm, id: c.id, status, at: stamp().at }))
      notify.success(
        `Campaign ${STATUS_WORDS[status] ?? 'changed'}`,
        `${c.name} was changed in this session only. Nothing is sent.`,
      )
    },
    duplicate(c: Campaign) {
      dispatch(campaignDuplicated({ crm, id: c.id, ...stamp() }))
      notify.success('Campaign duplicated', 'The copy is a draft with no results.')
    },
  }
}
