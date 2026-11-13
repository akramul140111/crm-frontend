'use client'

import { useMemo } from 'react'
import { notify } from '@/components/admin/notify'
import {
  CREATE_DISCLOSURE_PERMISSION,
  UPDATE_DISCLOSURE_PERMISSION,
  buildDisclosure,
  disclosureChanges,
  lockedFields,
  mergeDisclosures,
  nextDisclosureId,
  ownsVersion,
  usageOf,
  versionNameTaken,
  versionsOfTenant,
  type Disclosure,
  type DisclosureValues,
} from '@/features/team-admin/outreach/disclosure-model'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  disclosureAdded,
  disclosureUpdated,
  selectComplianceState,
} from '@/redux/team-admin/compliance-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'

/** What saving says when it works, or why it did not (and which field, when it is one field's fault). */
export type DisclosureResult = { ok: true; changed: number } | { ok: false; error: string; field?: 'version' }

const TAKEN = 'A version with this name already exists. Use another name.'

/**
 * The consent disclosure versions of the signed-in organization, and adding or changing one. A person needs
 * `consent_disclosure:create` to add and `consent_disclosure:update` to change; only a version of their own organization can
 * change, never a platform one; and a version that consent records agreed to keeps its name, text, channels and validity.
 * Each change is written to the audit log. Nothing is sent: it lasts for this browser tab.
 */
export function useDisclosures(scope: TenantLeads) {
  const dispatch = useAppDispatch()
  const state = useAppSelector(selectComplianceState)
  const { people } = scope
  const all = useMemo(() => mergeDisclosures(state), [state])

  return useMemo(() => {
    const audit = (
      action: string,
      id: string,
      changes: { field: string; oldValue: unknown; newValue: unknown }[],
    ) =>
      dispatch(
        auditLogged({
          tenantId: people.tenantId,
          action,
          category: 'CONFIGURATION',
          entityType: 'CONSENT_DISCLOSURE_VERSION',
          entityId: id,
          changes,
          byUserId: people.actorId,
          at: communicationNowIso(),
        }),
      )
    return {
      /** Every version, the platform's and every organization's, so a name can be checked against them. */
      all,
      /** The versions this organization can use, newest first. */
      versions: versionsOfTenant(all, people.tenantId),
      mayCreate: people.can(CREATE_DISCLOSURE_PERMISSION),
      mayUpdate: people.can(UPDATE_DISCLOSURE_PERMISSION),

      add(values: DisclosureValues): DisclosureResult {
        if (!people.can(CREATE_DISCLOSURE_PERMISSION))
          return { ok: false, error: 'You may not add disclosure versions.' }
        if (versionNameTaken(values.version, people.tenantId, all))
          return { ok: false, error: TAKEN, field: 'version' }
        const version = buildDisclosure({
          values,
          id: nextDisclosureId(all),
          tenantId: people.tenantId,
          userId: people.actorId,
        })
        dispatch(disclosureAdded(version))
        audit('DISCLOSURE_VERSION_CREATED', version.id, [
          { field: 'version', oldValue: null, newValue: version.version },
        ])
        notify.success('Disclosure version added', `${version.version} is on the list.`)
        return { ok: true, changed: 1 }
      },

      update(version: Disclosure, values: DisclosureValues): DisclosureResult {
        if (!people.can(UPDATE_DISCLOSURE_PERMISSION))
          return { ok: false, error: 'You may not change disclosure versions.' }
        if (!ownsVersion(version, people.tenantId))
          return { ok: false, error: 'This version belongs to the platform, so it cannot be changed here.' }
        const { changes, list } = disclosureChanges(version, values, lockedFields(usageOf(version.id).total))
        if (
          changes.version !== undefined &&
          versionNameTaken(changes.version, people.tenantId, all, version.id)
        )
          return { ok: false, error: TAKEN, field: 'version' }
        if (list.length === 0) {
          notify.success('Nothing to save', `${version.version} is as it was.`)
          return { ok: true, changed: 0 }
        }
        dispatch(disclosureUpdated({ id: version.id, changes }))
        audit('DISCLOSURE_VERSION_UPDATED', version.id, list)
        notify.success('Disclosure version updated', `${changes.version ?? version.version} was saved.`)
        return { ok: true, changed: list.length }
      },
    }
  }, [dispatch, people, all])
}

export type Disclosures = ReturnType<typeof useDisclosures>
