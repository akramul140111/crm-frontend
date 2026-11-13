import { describe, expect, it } from 'vitest'
import {
  connectSteps,
  connectionState,
  howLeadsArrive,
  integrationOf,
  leadsOfSource,
  maskCredential,
  maskKey,
  sourceActivity,
  syncLogsOf,
} from '@/features/team-admin/leads-crm/sources/source-detail-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'

const lead = (id: string, patch: Partial<LeadRecord> = {}) =>
  ({
    id,
    sourceId: 's1',
    status: 'NEW',
    estimatedValue: 100,
    firstResponseMinutes: null,
    createdAt: '2026-10-01T10:00:00Z',
    ...patch,
  }) as LeadRecord

describe('how a source is connected', () => {
  it('is built in without an integration, connected when its connection works, else needs attention or not connected', () => {
    expect(connectionState({ integrationId: null }, [])).toBe('BUILT_IN')
    expect(connectionState({ integrationId: 'i1' }, [{ integrationId: 'i1', status: 'CONNECTED' }])).toBe(
      'CONNECTED',
    )
    expect(connectionState({ integrationId: 'i1' }, [{ integrationId: 'i1', status: 'ERROR' }])).toBe(
      'ATTENTION',
    )
    expect(connectionState({ integrationId: 'i1' }, [{ integrationId: 'i1', status: 'DISCONNECTED' }])).toBe(
      'ATTENTION',
    )
    expect(connectionState({ integrationId: 'i1' }, [])).toBe('NOT_CONNECTED')
  })

  it('finds the service behind a source, or none for a built-in one', () => {
    expect(integrationOf({ integrationId: 'integration_zillow' })).toMatchObject({
      name: 'Zillow',
      phase1Mode: 'API',
    })
    expect(integrationOf({ integrationId: null })).toBeNull()
    expect(integrationOf({ integrationId: 'integration_nope' })).toBeNull()
  })
})

describe('how leads arrive', () => {
  it('names the service for a connected source', () => {
    expect(howLeadsArrive({ category: 'API_INTAKE', integrationId: 'x' }, 'Zillow')).toContain('Zillow')
  })
  it('explains each built-in kind, and falls back for one it does not know', () => {
    expect(howLeadsArrive({ category: 'SMS', integrationId: null }, null)).toContain('texts a keyword')
    expect(howLeadsArrive({ category: 'EVENT', integrationId: null }, null)).toContain('open house')
    expect(howLeadsArrive({ category: 'REFERRAL', integrationId: null }, null)).toContain('refers')
    expect(howLeadsArrive({ category: 'MYSTERY', integrationId: null }, null)).toContain('Mystery')
  })
})

describe('the steps to connect', () => {
  const base = { provider: 'Zillow', hasSynced: false, on: true }

  it('has no steps for a built-in source', () => {
    expect(connectSteps({ ...base, mode: null, provider: null, state: 'BUILT_IN' })).toEqual([])
  })

  it('has four steps for an API connection, none done before it is connected', () => {
    const steps = connectSteps({ ...base, mode: 'API', state: 'NOT_CONNECTED' })
    expect(steps.map((s) => s.id)).toEqual(['key', 'connect', 'check', 'on'])
    expect(steps.every((s) => !s.done)).toBe(true)
    expect(steps[0].title).toBe('Get your access in Zillow')
  })

  it('marks the steps done as the connection shows them', () => {
    const connected = connectSteps({ ...base, mode: 'API', state: 'CONNECTED' })
    expect(connected.map((s) => s.done)).toEqual([true, true, false, true])
    const synced = connectSteps({ ...base, mode: 'API', state: 'CONNECTED', hasSynced: true })
    expect(synced.every((s) => s.done)).toBe(true)
    const off = connectSteps({ ...base, mode: 'API', state: 'CONNECTED', hasSynced: true, on: false })
    expect(off.at(-1)?.done).toBe(false)
  })

  it('does not call a connection that needs attention connected, but the access step is done', () => {
    const steps = connectSteps({ ...base, mode: 'API', state: 'ATTENTION', hasSynced: true })
    expect(steps.map((s) => s.done)).toEqual([true, false, false, false])
  })

  it('has its own steps for an export and import, and for a manual import', () => {
    expect(connectSteps({ ...base, mode: 'EXPORT_IMPORT', state: 'NOT_CONNECTED' })[0].detail).toContain(
      'export of new leads',
    )
    expect(connectSteps({ ...base, mode: 'MANUAL_IMPORT', state: 'NOT_CONNECTED' })[0].detail).toContain(
      'as a file',
    )
  })
})

describe('masking a secret', () => {
  it('hides the middle of the reference and shows only where it ends', () => {
    expect(maskCredential('vault://mock/tenant_001/zillow')).toBe('vault://…/zillow')
    expect(maskCredential(null)).toBe('None on record')
    expect(maskCredential('plain')).toBe('…/plain')
  })
  it('shows dots and the last four characters of the key, or says there is none', () => {
    expect(maskKey('a1b2')).toBe('•••• •••• a1b2')
    expect(maskKey(null)).toBe('No key on record')
  })
})

describe('the sync history', () => {
  it('lists the runs of one connection of one organization, newest first', () => {
    const logs = syncLogsOf('integration_config_005', 'tenant_001')
    expect(logs.length).toBeGreaterThan(1)
    const times = logs.map((l) => Date.parse(l.startedAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })
  it('is empty for a connection that does not exist, none at all, or another organization', () => {
    expect(syncLogsOf('integration_config_nope', 'tenant_001')).toEqual([])
    expect(syncLogsOf(null, 'tenant_001')).toEqual([])
    expect(syncLogsOf('integration_config_005', 'tenant_002')).toEqual([])
  })
})

describe('how the leads of a source are doing', () => {
  const leads = [
    lead('a', { status: 'CONVERTED', firstResponseMinutes: 10, createdAt: '2026-10-03T10:00:00Z' }),
    lead('b', { status: 'NEW', firstResponseMinutes: 20, createdAt: '2026-10-05T10:00:00Z' }),
    lead('c', { status: 'NEW', createdAt: '2026-10-01T10:00:00Z', estimatedValue: null }),
    lead('d', { status: 'MERGED' }),
    lead('e', { sourceId: 's2' }),
  ]

  it('counts the leads, the conversions, the value, the response and the last lead', () => {
    const a = sourceActivity('s1', leads)
    expect(a).toMatchObject({
      leads: 3,
      converted: 1,
      conversionPct: 33.3,
      value: 200,
      avgFirstResponseMinutes: 15,
      lastLeadAt: '2026-10-05T10:00:00Z',
    })
  })

  it('groups them by status, the biggest group first', () => {
    expect(sourceActivity('s1', leads).byStatus).toEqual([
      { status: 'NEW', label: 'New', count: 2 },
      { status: 'CONVERTED', label: 'Converted', count: 1 },
    ])
  })

  it('has empty figures for a source with no leads', () => {
    expect(sourceActivity('nobody', leads)).toMatchObject({
      leads: 0,
      conversionPct: null,
      avgFirstResponseMinutes: null,
      lastLeadAt: null,
      byStatus: [],
    })
  })

  it('lists the leads newest first and leaves out merged ones', () => {
    expect(leadsOfSource('s1', leads).map((l) => l.id)).toEqual(['b', 'a', 'c'])
    expect(leadsOfSource('none', leads)).toEqual([])
  })
})
