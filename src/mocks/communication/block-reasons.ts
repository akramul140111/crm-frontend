import type { BlockReason } from '@/mocks/communication/types'

/** Why a message or call was stopped before it was sent, in words. */
export const BLOCK_REASON_LABEL: Record<BlockReason, string> = {
  NO_VALID_CONSENT: 'No valid consent on record for this channel',
  NO_EMAIL_ADDRESS: 'The contact has no email address',
  INTERNAL_DNC: 'Contact is on the internal do-not-contact list',
  FEDERAL_DNC: 'Number is on the federal do-not-call list',
  STATE_DNC: 'Number is on a state do-not-call list',
  EMAIL_SUPPRESSED: 'Email address is suppressed (bounce, unsubscribe or complaint)',
}
