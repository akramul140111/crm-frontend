'use client'

import { useCallback, useMemo } from 'react'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  recordAdded,
  recordPatched,
  selectAdded,
  selectPatches,
  type OpsRecord,
} from '@/redux/admin-ops/admin-ops-slice'

/**
 * The rows of one collection: the sample rows with the changes made in this session laid on top, then the rows added
 * in this session. `base` must be a stable array (a module constant), so the result only changes when a change is made.
 */
export function useCollection<T extends { id: string }>(collection: string, base: readonly T[]) {
  const dispatch = useAppDispatch()
  const actingUserId = useActingUserId()
  const patches = useAppSelector((state) => selectPatches(state, collection))
  const added = useAppSelector((state) => selectAdded(state, collection))

  const rows = useMemo(() => {
    const merged = base.map((row) => (patches?.[row.id] ? ({ ...row, ...patches[row.id] } as T) : row))
    return added ? [...merged, ...(added as unknown as T[])] : merged
  }, [base, patches, added])

  const patch = useCallback(
    (id: string, changes: Partial<T>) =>
      dispatch(recordPatched({ collection, id, changes: changes as OpsRecord })),
    [dispatch, collection],
  )
  const add = useCallback(
    (record: T) => dispatch(recordAdded({ collection, record: record as unknown as OpsRecord })),
    [dispatch, collection],
  )
  /** The next id for a record added here: a prefix and a number that no row has used. */
  const nextId = useCallback(
    (prefix: string) => {
      let n = rows.length + 1
      while (rows.some((r) => r.id === `${prefix}_${n}`)) n += 1
      return `${prefix}_${n}`
    },
    [rows],
  )
  return { rows, patch, add, nextId, actingUserId, now: () => new Date().toISOString() }
}
