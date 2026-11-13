'use client'

import { useCallback, useMemo } from 'react'
import { useCommunicationScope } from '@/features/super-admin/communication/shared/scope'
import { dataOfTenant } from '@/features/super-admin/communication/shared/tenant-data'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import type { CrmModule } from '@/lib/crm-module'
import type { Contact } from '@/mocks/communication/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { communicationNowIso } from '@/redux/communication/clock'
import { selectCommunication } from '@/redux/communication/communication-slice'

/**
 * What every Communication page needs: the data of the CRM on screen, a way to look a contact up, and the
 * time and user to stamp a change with. A page only ever sees one CRM's data.
 */
export function useCommunication(crm: CrmModule) {
  const all = useAppSelector((state) => selectCommunication(state, crm))
  const { tenantId } = useCommunicationScope()
  // In the Team Admin the pages see one organization's data; in the Super Admin, the whole CRM.
  const data = useMemo(() => (tenantId ? dataOfTenant(all, tenantId) : all), [all, tenantId])
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const contactMap = useMemo(() => new Map(data.contacts.map((c) => [c.id, c])), [data.contacts])
  const contactOf = useCallback((id: string): Contact | undefined => contactMap.get(id), [contactMap])
  const contactName = useCallback(
    (id: string) => contactMap.get(id)?.fullName ?? 'Unknown contact',
    [contactMap],
  )
  /** The time and user a change is recorded with. */
  const stamp = useCallback(() => ({ at: communicationNowIso(), byUserId: actingUserId }), [actingUserId])
  return { data, dispatch, actingUserId, contactOf, contactName, stamp }
}
