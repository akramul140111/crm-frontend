import { describe, expect, it } from 'vitest'
import { makeStore } from '@/redux/store'
import { CRM_MODULES } from '@/lib/crm-module'
import { initialWorkspaceState, setCrm, workspaceReducer } from '@/redux/workspace/workspace-slice'

describe('workspace slice', () => {
  it('starts in the Mortgage CRM', () => {
    expect(workspaceReducer(undefined, { type: 'unknown' })).toEqual({ crm: 'mortgage' })
    expect(initialWorkspaceState.crm).toBe('mortgage')
  })

  it('switches CRM with setCrm, both ways', () => {
    const realtor = workspaceReducer(initialWorkspaceState, setCrm('realtor'))
    expect(realtor.crm).toBe('realtor')
    expect(workspaceReducer(realtor, setCrm('mortgage')).crm).toBe('mortgage')
  })

  it('does not mutate the previous state', () => {
    const before = { crm: 'mortgage' as const }
    workspaceReducer(before, setCrm('realtor'))
    expect(before.crm).toBe('mortgage')
  })

  it('lists exactly the two CRMs', () => {
    expect([...CRM_MODULES]).toEqual(['mortgage', 'realtor'])
  })
})

describe('makeStore', () => {
  it('registers the workspace slice and the API', () => {
    const state = makeStore().getState()
    expect(state.workspace).toEqual({ crm: 'mortgage' })
    expect(state).toHaveProperty('api')
  })

  it('gives every store its own state', () => {
    const a = makeStore()
    const b = makeStore()
    a.dispatch(setCrm('realtor'))
    expect(a.getState().workspace.crm).toBe('realtor')
    expect(b.getState().workspace.crm).toBe('mortgage')
  })
})
