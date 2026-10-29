import type { CrmModule } from '@/lib/crm-module'
import { mortgageRoutingEvents, realtorRoutingEvents } from '@/mocks/platform-control/call-routing'
import { mortgageRateLimitEvents, realtorRateLimitEvents } from '@/mocks/platform-control/rate-limits'
import type { RateLimitEvent, RoutingEvent } from '@/mocks/platform-control/types'

/** The rate-limit events of one CRM. The two CRMs have separate lists. */
export const rateLimitEventsFor = (crm: CrmModule): readonly RateLimitEvent[] =>
  crm === 'mortgage' ? mortgageRateLimitEvents : realtorRateLimitEvents

/** The call-routing events of one CRM. The two CRMs have separate lists. */
export const routingEventsFor = (crm: CrmModule): readonly RoutingEvent[] =>
  crm === 'mortgage' ? mortgageRoutingEvents : realtorRoutingEvents
