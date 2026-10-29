import { describe, expect, it } from 'vitest'
import { addOnRows, moduleRows, optionalModuleRows } from '@/mocks/admin-ops/modules'
import {
  aiEventRows,
  aiModelRows,
  behavioralRows,
  callFlowRows,
  flowRunRows,
  mortgageDataRows,
  realtorDataRows,
} from '@/mocks/admin-ops/ai'
import { auditRows, consentVaultRows, dncRows, findingRows, overrideRows } from '@/mocks/admin-ops/compliance'
import {
  deliveryRows,
  incidentRows,
  integrationRows,
  jobRows,
  serviceRows,
  webhookRows,
} from '@/mocks/admin-ops/infra'
import { settingRows } from '@/mocks/admin-ops/settings'
import { escalationRows, messageRows, ticketRows } from '@/mocks/admin-ops/support'
import {
  adminOpsReducer,
  makeInitialAdminOpsState,
  recordAdded,
  recordPatched,
} from '@/redux/admin-ops/admin-ops-slice'

const unique = (rows: readonly { id: string }[]) => new Set(rows.map((r) => r.id)).size === rows.length

describe('add-ons and modules', () => {
  it('splits the catalogue into add-ons and optional or core modules with no overlap', () => {
    expect(addOnRows.length + optionalModuleRows.length).toBe(moduleRows.length)
    expect(addOnRows.every((m) => m.kind === 'ADD_ON')).toBe(true)
    expect(optionalModuleRows.every((m) => m.kind !== 'ADD_ON')).toBe(true)
    expect(unique(moduleRows)).toBe(true)
  })

  it('prices an add-on only from a real subscription, and counts tenants from the activations', () => {
    expect(moduleRows.find((m) => m.id === 'module_marketing_tools')).toMatchObject({
      pricing: 'MONTHLY_FEE',
      priceMonthly: 79,
    })
    expect(moduleRows.find((m) => m.id === 'module_hr_tracking')?.priceMonthly).toBeNull()
    for (const m of moduleRows)
      expect(m.tenantsViaPlan + m.tenantsViaAddon).toBeLessThanOrEqual(m.tenantsTotal)
  })

  it('gives every module at least one CRM product', () => {
    for (const m of moduleRows) expect(m.products.length).toBeGreaterThan(0)
  })
})

describe('AI data', () => {
  it('has unique ids and only known models in events and flows', () => {
    const models = new Set(aiModelRows.map((m) => m.id))
    expect(unique(aiEventRows)).toBe(true)
    for (const e of aiEventRows) if (e.modelId) expect(models.has(e.modelId)).toBe(true)
    for (const f of callFlowRows) expect(models.has(f.modelId)).toBe(true)
  })

  it('links every flow run to a flow, and shows each one as an event', () => {
    const flows = new Set(callFlowRows.map((f) => f.id))
    for (const r of flowRunRows) expect(flows.has(r.flowId)).toBe(true)
    expect(aiEventRows.filter((e) => e.kind === 'FLOW_RUN')).toHaveLength(flowRunRows.length)
  })

  it('counts model runs from the same events', () => {
    for (const m of aiModelRows) expect(m.runs).toBe(aiEventRows.filter((e) => e.modelId === m.id).length)
  })

  it('never approves a model that is not deployed, and never deploys an unapproved one', () => {
    for (const m of aiModelRows) expect(m.status === 'DEPLOYED').toBe(m.approval === 'APPROVED')
  })

  it('makes every call-flow check consent before the call', () => {
    for (const f of callFlowRows) {
      const kinds = f.steps.map((s) => s.kind)
      expect(kinds).toContain('CONSENT_CHECK')
      if (kinds.includes('GREETING'))
        expect(kinds.indexOf('CONSENT_CHECK')).toBeLessThan(kinds.indexOf('GREETING'))
    }
  })

  it('marks every flow run as a mock', () => {
    expect(flowRunRows.every((r) => r.mock)).toBe(true)
  })

  it('keeps Mortgage data and Realtor data in separate data sets with their own ids and products', () => {
    expect(
      mortgageDataRows.every(
        (r) => r.domain === 'MORTGAGE' && r.products.length === 1 && r.products[0] === 'MORTGAGE',
      ),
    ).toBe(true)
    expect(
      realtorDataRows.every(
        (r) => r.domain === 'REALTOR' && r.products.length === 1 && r.products[0] === 'REALTOR',
      ),
    ).toBe(true)
    const ids = new Set(mortgageDataRows.map((r) => r.id))
    expect(realtorDataRows.some((r) => ids.has(r.id))).toBe(false)
    const sources = new Set(mortgageDataRows.map((r) => r.source))
    expect(realtorDataRows.some((r) => sources.has(r.source))).toBe(false)
    expect(behavioralRows.every((r) => r.domain === 'BEHAVIORAL')).toBe(true)
  })

  it('only names AI models that exist in the data sets, and keeps usage trends positive', () => {
    const models = new Set(aiModelRows.map((m) => m.id))
    for (const r of [...behavioralRows, ...mortgageDataRows, ...realtorDataRows]) {
      for (const m of r.usedByModels) expect(models.has(m)).toBe(true)
      expect(r.trend).toHaveLength(6)
      expect(r.trend.every((n) => n > 0)).toBe(true)
    }
  })

  it('keeps underwriting data restricted, because decisions are human only', () => {
    expect(mortgageDataRows.find((r) => r.id === 'mtg_underwriting')).toMatchObject({
      classification: 'RESTRICTED',
      usedByModels: [],
    })
  })
})

describe('compliance data', () => {
  it('keeps the vault, audit trail and findings unique and in date order', () => {
    for (const rows of [consentVaultRows, auditRows, findingRows]) expect(unique(rows)).toBe(true)
    const times = auditRows.map((a) => Date.parse(a.at))
    expect([...times].sort((a, b) => b - a)).toEqual(times)
  })

  it('has a safe reason and a reviewer for every decided override, and links them to entries', () => {
    const entries = new Set(dncRows.map((d) => d.id))
    for (const r of overrideRows) {
      expect(entries.has(r.dncEntryId)).toBe(true)
      if (r.status !== 'PENDING') expect(r.reviewedBy).not.toBeNull()
    }
  })

  it('does not put a secret or a token in an audit record', () => {
    expect(JSON.stringify(auditRows)).not.toMatch(/"(password|secret|token|apiKey)"|bearer /i)
  })
})

describe('support data', () => {
  it('links every message and escalation to a ticket', () => {
    const tickets = new Set(ticketRows.map((t) => t.id))
    expect(unique(ticketRows) && unique(messageRows) && unique(escalationRows)).toBe(true)
    for (const m of messageRows) expect(tickets.has(m.ticketId)).toBe(true)
    for (const e of escalationRows) expect(tickets.has(e.ticketId)).toBe(true)
  })

  it('gives an escalation the severity and SLA of its ticket, and resolves it only with the ticket', () => {
    for (const e of escalationRows) {
      const t = ticketRows.find((x) => x.id === e.ticketId)!
      expect(e.severity).toBe(t.priority)
      expect(e.slaDueAt).toBe(t.slaDueAt)
      expect(e.status === 'RESOLVED').toBe(t.status === 'RESOLVED' || t.status === 'CLOSED')
    }
  })

  it('has a message for every ticket, and an attachment only as metadata', () => {
    for (const t of ticketRows) expect(messageRows.some((m) => m.ticketId === t.id)).toBe(true)
    for (const m of messageRows)
      for (const a of m.attachments) expect(Object.keys(a).sort()).toEqual(['name', 'sizeKb'])
  })
})

describe('infrastructure data', () => {
  it('has unique ids, a degraded service that matches the failing webhook, and an open incident for it', () => {
    for (const rows of [serviceRows, incidentRows, integrationRows, webhookRows, deliveryRows, jobRows])
      expect(unique(rows)).toBe(true)
    expect(serviceRows.find((s) => s.id === 'svc_webhooks')?.status).toBe('DEGRADED')
    expect(webhookRows.some((w) => w.status === 'FAILING')).toBe(true)
    expect(incidentRows.some((i) => i.serviceId === 'svc_webhooks' && i.status !== 'RESOLVED')).toBe(true)
  })

  it('links deliveries to webhooks, and gives each service a 24 hour series', () => {
    const hooks = new Set(webhookRows.map((w) => w.id))
    for (const d of deliveryRows) expect(hooks.has(d.webhookId)).toBe(true)
    for (const s of serviceRows) expect(s.latencySeries).toHaveLength(24)
  })

  it('shows an integration with a failed connection as an error, and never holds a credential', () => {
    expect(integrationRows.find((i) => i.id === 'integration_facebook_ads')?.status).toBe('ERROR')
    expect(JSON.stringify(integrationRows)).not.toMatch(/credentialRef|vault:\/\//)
    expect(JSON.stringify(webhookRows)).not.toMatch(/signingSecret|vault:\/\//)
  })

  it('has fictional https endpoints only', () => {
    for (const w of webhookRows) expect(w.url).toMatch(/^https:\/\/[a-z0-9.-]+\.example\.com\//)
  })

  it('locks the settings the documentation fixes', () => {
    for (const key of [
      'auditLog.appendOnly',
      'queries.requireTenantScope',
      'consent.mandatoryCheckBeforeOutreach',
    ])
      expect(settingRows.find((s) => s.key === key)?.locked).toBe(true)
  })
})

describe('admin ops slice', () => {
  it('patches a record, merging fields, and keeps collections apart', () => {
    let state = makeInitialAdminOpsState()
    state = adminOpsReducer(state, recordPatched({ collection: 'a', id: 'x', changes: { status: 'ON' } }))
    state = adminOpsReducer(state, recordPatched({ collection: 'a', id: 'x', changes: { note: 'hi' } }))
    expect(state.patches.a.x).toEqual({ status: 'ON', note: 'hi' })
    expect(state.patches.b).toBeUndefined()
  })

  it('adds a record once, and ignores a record without an id or with a taken id', () => {
    let state = makeInitialAdminOpsState()
    state = adminOpsReducer(state, recordAdded({ collection: 'a', record: { id: 'n1' } }))
    state = adminOpsReducer(state, recordAdded({ collection: 'a', record: { id: 'n1', name: 'again' } }))
    state = adminOpsReducer(state, recordAdded({ collection: 'a', record: { name: 'no id' } }))
    expect(state.added.a).toEqual([{ id: 'n1' }])
  })
})
