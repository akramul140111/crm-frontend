import { isAction, type Middleware } from '@reduxjs/toolkit'
import { permissionKeysFor } from '@/features/team-admin/navigation/access'
import type { ActorState } from '@/redux/team-admin/actor-slice'

/**
 * The permission each lead and record change needs, by action type. A list means any one of them is enough: a lead is added
 * by a person who may create leads or import them, and a note is written on the timeline by a person who may update the
 * lead or who just made a record or chose a lender for it.
 *
 * The screens already hide what a person may not do; this is the second check, in the store, so a change that reaches it
 * some other way is refused too.
 */
export const REQUIRED_PERMISSION: Readonly<Record<string, string | readonly string[]>> = {
  // leads
  'teamAdminLeads/leadsAdded': ['lead:create', 'lead:import'],
  'teamAdminLeads/leadsAssigned': 'lead:assign',
  'teamAdminLeads/leadsStageMoved': 'lead:update',
  'teamAdminLeads/criterionConfirmed': 'lead:update',
  'teamAdminLeads/leadDispositioned': 'lead:update',
  'teamAdminLeads/leadNoteAdded': [
    'lead:update',
    'lender:update',
    'mortgage_loan:create',
    'listing:create',
    'offer:create',
    'offer:update',
    'transaction:create',
  ],
  'teamAdminLeads/followUpScheduled': 'lead:update',
  'teamAdminLeads/consentRequested': 'lead:update',
  'teamAdminLeads/leadsTagged': 'lead:update',
  'teamAdminLeads/tagCreated': 'lead:update',
  'teamAdminLeads/collaboratorAdded': 'lead:update',
  'teamAdminLeads/collaboratorRemoved': 'lead:update',
  'teamAdminLeads/duplicateResolved': 'lead:update',
  'teamAdminLeads/flagResolved': 'lead:update',
  'teamAdminLeads/leadDeleted': 'lead:delete',
  // leave applications
  'teamAdminAttendance/leaveApplied': 'attendance:create',
  'teamAdminAttendance/leaveRequestEdited': 'attendance:update',
  'teamAdminAttendance/leaveRequestDecided': 'attendance:approve',
  'teamAdminAttendance/leaveRequestCancelled': 'attendance:update',
  'teamAdminAttendance/leaveAllowancesSet': 'attendance:update',
  // consent disclosure versions
  'teamAdminCompliance/disclosureAdded': 'consent_disclosure:create',
  'teamAdminCompliance/disclosureUpdated': 'consent_disclosure:update',
  // records made from a lead
  'teamAdminRecords/loanCreated': 'mortgage_loan:create',
  'teamAdminRecords/loanUpdated': 'mortgage_loan:update',
  'teamAdminRecords/listingCreated': 'listing:create',
  'teamAdminRecords/offerCreated': 'offer:create',
  'teamAdminRecords/offerAccepted': 'offer:update',
  'teamAdminRecords/transactionCreated': 'transaction:create',
}

const cache = new Map<string, ReadonlySet<string>>()
const permissionsOf = (actor: NonNullable<ActorState>) => {
  const key = `${actor.roleId}|${actor.tenantId}`
  let found = cache.get(key)
  if (!found) {
    found = permissionKeysFor(actor.roleId, actor.tenantId)
    cache.set(key, found)
  }
  return found
}

/** Whether the acting person may make this change. A change that needs no permission is always allowed. */
export function actorMay(actor: ActorState, actionType: string): boolean {
  const needed = REQUIRED_PERMISSION[actionType]
  if (needed === undefined) return true
  if (!actor) return false
  const held = permissionsOf(actor)
  return typeof needed === 'string' ? held.has(needed) : needed.some((p) => held.has(p))
}

/**
 * Stops a lead or record change that the acting person's role does not allow before it reaches a reducer. Nothing is
 * changed and nothing is thrown: the screens say why a thing cannot be done; this only makes sure it is not done.
 */
export const permissionGuard: Middleware<object, { teamAdminActor: ActorState }> =
  (api) => (next) => (action) => {
    if (isAction(action) && !actorMay(api.getState().teamAdminActor, action.type)) return undefined
    return next(action)
  }
