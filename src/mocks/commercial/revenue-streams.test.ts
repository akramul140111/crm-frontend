import { describe, expect, it, vi } from 'vitest'
import { CRM_MODULES } from '@/lib/crm-module'
import { revenueStreamsFor } from '@/mocks/commercial/by-crm'
import { STREAMS_END, STREAMS_START } from '@/mocks/commercial/revenue-streams'
import { REVENUE_STREAM_CATEGORIES } from '@/mocks/commercial/types'
import { modules } from '@/mocks/modules/platform-administration'
import { tenants } from '@/mocks/modules/tenant-management'
import { resellers as generatedResellers } from '@/mocks/modules/white-label-reseller'

const DAY = 86_400_000
const tenantIds = new Set(tenants.map((t) => t.id))
const resellerIds = new Set(generatedResellers.map((r) => r.id))

describe.each(CRM_MODULES)('revenue entries of the %s CRM', (crm) => {
  const entries = revenueStreamsFor(crm)

  it('has entries, all of this CRM, with unique ids', () => {
    expect(entries.length).toBeGreaterThan(300)
    expect(entries.every((e) => e.crm === crm)).toBe(true)
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length)
  })

  it('has every category, and a positive amount in dollars', () => {
    expect(new Set(entries.map((e) => e.category))).toEqual(new Set(REVENUE_STREAM_CATEGORIES))
    for (const e of entries) {
      expect(e.amount).toBeGreaterThan(0)
      expect(e.currency).toBe('USD')
    }
  })

  it('stays inside the sample window', () => {
    const times = entries.map((e) => Date.parse(e.occurredAt))
    expect(Math.min(...times)).toBeGreaterThanOrEqual(Date.parse(`${STREAMS_START}T00:00:00Z`))
    expect(Math.max(...times)).toBeLessThan(Date.parse(`${STREAMS_END}T00:00:00Z`) + DAY)
  })

  it('has an entry on every one of the last 30 days', () => {
    const last = Date.parse(`${STREAMS_END}T00:00:00Z`)
    for (let d = 0; d < 30; d += 1) {
      const day = new Date(last - d * DAY).toISOString().slice(0, 10)
      expect(
        entries.some((e) => e.occurredAt.startsWith(day)),
        day,
      ).toBe(true)
    }
  })

  it('points a tenant payment at a real tenant that has this CRM, and a partner fee at a real partner', () => {
    for (const e of entries) {
      if (e.category === 'WHITE_LABEL_PARTNER') {
        expect(e.tenantId).toBeNull()
        expect(resellerIds.has(e.resellerId ?? '')).toBe(true)
      } else {
        expect(e.resellerId).toBeNull()
        expect(tenantIds.has(e.tenantId ?? '')).toBe(true)
        expect(tenants.find((t) => t.id === e.tenantId)?.verticals).toContain(crm.toUpperCase())
      }
    }
  })

  it('names add-on and optional modules from the module catalog', () => {
    const add = new Set(modules.filter((m) => m.category === 'ADD_ON').map((m) => m.name))
    const optional = new Set(modules.filter((m) => m.category === 'OPTIONAL').map((m) => m.name))
    const covers = (names: Set<string>, text: string) =>
      [...names].some(
        (n) => text.startsWith(n.split(' / ')[0]) || n.startsWith(text.replace(/ (add-on|module)$/, '')),
      )
    for (const e of entries.filter((x) => x.category === 'ADD_ON'))
      expect(covers(add, e.description), e.description).toBe(true)
    for (const e of entries.filter((x) => x.category === 'OPTIONAL_MODULE'))
      expect(covers(optional, e.description), e.description).toBe(true)
  })

  it('has some failed payments, but most succeed', () => {
    const failed = entries.filter((e) => e.status === 'FAILED').length
    expect(failed).toBeGreaterThan(0)
    expect(failed / entries.length).toBeLessThan(0.15)
  })

  it('has no entry for a tenant before it started or after it was suspended', () => {
    for (const e of entries) {
      if (e.tenantId === 'tenant_007') expect(e.occurredAt < '2026-10-01').toBe(true)
      if (e.tenantId === 'tenant_005') expect(e.occurredAt >= '2026-10-01').toBe(true)
    }
  })
})

describe('the two CRMs’ revenue entries', () => {
  it('share no id and differ in size', () => {
    const a = new Set(revenueStreamsFor('mortgage').map((e) => e.id))
    expect(revenueStreamsFor('realtor').some((e) => a.has(e.id))).toBe(false)
    expect(revenueStreamsFor('mortgage').length).not.toBe(revenueStreamsFor('realtor').length)
  })

  it('make the same entries every time, so the server and the browser agree', async () => {
    vi.resetModules()
    const again = await import('@/mocks/commercial/revenue-streams')
    expect(again.mortgageRevenueStreams.slice(0, 20)).toEqual(revenueStreamsFor('mortgage').slice(0, 20))
  })
})
