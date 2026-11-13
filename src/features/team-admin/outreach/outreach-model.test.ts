import { describe, expect, it } from 'vitest'
import {
  WINDOW_LABEL,
  callRulesSchema,
  localClock,
  rulesToForm,
  windowState,
} from '@/features/team-admin/outreach/call-rules-model'
import { keywordRows } from '@/features/team-admin/outreach/keywords-view'
import { disclosureRows, releaseRows, scrubRows, vaultRows } from '@/features/team-admin/outreach/vault-model'
import { consentRecords, dncEntries } from '@/mocks/modules/compliance'
import { leads } from '@/mocks/modules/lead-management'
import {
  callRulesReducer,
  callRulesSaved,
  makeInitialCallRulesState,
  selectCallRules,
  type CallWindow,
} from '@/redux/team-admin/call-rules-slice'

const WINDOW: CallWindow = {
  start: '08:00',
  end: '20:00',
  basis: 'LEAD_LOCAL_TIME_ZONE',
  weekendsAllowed: true,
}
// Tuesday 2026-10-20, 16:00 UTC is 10:00 in Denver and 12:00 in New York.
const TUESDAY = Date.parse('2026-10-20T16:00:00Z')
const SATURDAY = Date.parse('2026-10-24T16:00:00Z')

describe('a moment on a contact’s own clock', () => {
  it('reads the weekday and the time in the contact’s time zone', () => {
    expect(localClock('America/Denver', TUESDAY)).toMatchObject({
      weekday: 'Tue',
      minutes: 600,
      label: 'Tue 10:00',
    })
    expect(localClock('America/New_York', TUESDAY)).toMatchObject({ minutes: 720, label: 'Tue 12:00' })
  })

  it('moves to the next or the previous day across midnight', () => {
    const lateMonday = Date.parse('2026-10-20T04:30:00Z')
    expect(localClock('America/Denver', lateMonday)).toMatchObject({ weekday: 'Mon', label: 'Mon 22:30' })
    expect(localClock('America/New_York', lateMonday)).toMatchObject({ weekday: 'Tue', label: 'Tue 00:30' })
  })
})

describe('whether a contact can be reached', () => {
  it('is open inside the window and outside it otherwise, on the contact’s clock', () => {
    expect(windowState(WINDOW, 'America/Denver', TUESDAY)).toBe('OPEN')
    // 05:00 in Denver is before the window opens, though it is 07:00 in New York.
    const early = Date.parse('2026-10-20T11:00:00Z')
    expect(windowState(WINDOW, 'America/Denver', early)).toBe('OUTSIDE_HOURS')
    expect(windowState(WINDOW, 'America/New_York', early)).toBe('OUTSIDE_HOURS')
    const evening = Date.parse('2026-10-21T02:30:00Z')
    expect(windowState(WINDOW, 'America/Denver', evening)).toBe('OUTSIDE_HOURS')
  })

  it('opens at the start minute and closes at the end minute', () => {
    expect(windowState(WINDOW, 'America/Denver', Date.parse('2026-10-20T14:00:00Z'))).toBe('OPEN')
    expect(windowState(WINDOW, 'America/Denver', Date.parse('2026-10-20T13:59:00Z'))).toBe('OUTSIDE_HOURS')
    expect(windowState(WINDOW, 'America/Denver', Date.parse('2026-10-21T01:59:00Z'))).toBe('OPEN')
    expect(windowState(WINDOW, 'America/Denver', Date.parse('2026-10-21T02:00:00Z'))).toBe('OUTSIDE_HOURS')
  })

  it('holds weekends when they are not allowed, and allows them when they are', () => {
    expect(windowState(WINDOW, 'America/Denver', SATURDAY)).toBe('OPEN')
    expect(windowState({ ...WINDOW, weekendsAllowed: false }, 'America/Denver', SATURDAY)).toBe('WEEKEND')
    expect(windowState({ ...WINDOW, weekendsAllowed: false }, 'America/Denver', TUESDAY)).toBe('OPEN')
  })

  it('reads a contact with no time zone in Denver', () => {
    expect(windowState(WINDOW, null, TUESDAY)).toBe('OPEN')
    expect(windowState(WINDOW, undefined, Date.parse('2026-10-20T11:00:00Z'))).toBe('OUTSIDE_HOURS')
  })

  it('has words for every state', () => {
    expect(Object.keys(WINDOW_LABEL).sort()).toEqual(['OPEN', 'OUTSIDE_HOURS', 'WEEKEND'])
  })
})

describe('the call window and caps form', () => {
  const ok = {
    start: '08:00',
    end: '20:00',
    weekendsAllowed: true,
    smsPerContactPerWeek: 5,
    emailPerContactPerWeek: 4,
    aiVoiceCallsPerContactPerMonth: 2,
  }
  const issues = (value: unknown) => {
    const r = callRulesSchema.safeParse(value)
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
  }

  it('accepts the sample rules', () => {
    expect(issues(ok)).toEqual([])
  })

  it('wants times in the form 08:00 and a window that ends after it starts', () => {
    expect(issues({ ...ok, start: '8am' })).toEqual(['start: Use the form 08:00'])
    expect(issues({ ...ok, end: '25:00' })).toEqual(['end: Use the form 20:00'])
    expect(issues({ ...ok, start: '20:00', end: '08:00' })).toEqual([
      'end: The window must end after it starts',
    ])
    expect(issues({ ...ok, start: '09:00', end: '09:00' })).toEqual([
      'end: The window must end after it starts',
    ])
  })

  it('wants whole numbers within the limits', () => {
    expect(issues({ ...ok, smsPerContactPerWeek: 0 })).toEqual(['smsPerContactPerWeek: Use 1 or more'])
    expect(issues({ ...ok, emailPerContactPerWeek: 101 })).toEqual([
      'emailPerContactPerWeek: Use 100 or fewer',
    ])
    expect(issues({ ...ok, smsPerContactPerWeek: 2.5 })).toEqual(['smsPerContactPerWeek: Use a whole number'])
    expect(issues({ ...ok, aiVoiceCallsPerContactPerMonth: 0 })).toEqual([])
    expect(issues({ ...ok, aiVoiceCallsPerContactPerMonth: 51 })).toEqual([
      'aiVoiceCallsPerContactPerMonth: Use 50 or fewer',
    ])
    expect(issues({ ...ok, smsPerContactPerWeek: 'abc' })).toHaveLength(1)
  })

  it('starts from the saved rules', () => {
    const rules = selectCallRules({ teamAdminCallRules: makeInitialCallRulesState() }, 'tenant_003')
    expect(rules && rulesToForm(rules)).toEqual({
      start: '09:00',
      end: '20:00',
      weekendsAllowed: false,
      smsPerContactPerWeek: 3,
      emailPerContactPerWeek: 4,
      aiVoiceCallsPerContactPerMonth: 2,
    })
  })
})

describe('the call rules of each organization', () => {
  const fresh = makeInitialCallRulesState
  const save = (tenantId: string) =>
    callRulesSaved({
      tenantId,
      callWindow: { ...WINDOW, start: '09:30', weekendsAllowed: false },
      frequencyCaps: {
        smsPerContactPerWeek: 2,
        emailPerContactPerWeek: 3,
        aiVoiceCallsPerContactPerMonth: 1,
        period: 'ROLLING_7_DAYS',
      },
      byUserId: 'user_010',
      at: '2026-10-20T17:00:00Z',
    })

  it('starts with every organization’s sample rules', () => {
    expect(fresh().rules).toHaveLength(7)
    expect(fresh().rules.find((r) => r.tenantId === 'tenant_001')?.callWindow).toMatchObject({
      start: '08:00',
      end: '20:00',
      weekendsAllowed: true,
    })
  })

  it('saves one organization’s rules, who saved them and when, and leaves the others alone', () => {
    const state = callRulesReducer(fresh(), save('tenant_001'))
    const own = selectCallRules({ teamAdminCallRules: state }, 'tenant_001')
    expect(own).toMatchObject({
      callWindow: { start: '09:30', weekendsAllowed: false },
      frequencyCaps: { smsPerContactPerWeek: 2 },
      updatedByUserId: 'user_010',
      updatedAt: '2026-10-20T17:00:00Z',
    })
    expect(selectCallRules({ teamAdminCallRules: state }, 'tenant_002')).toEqual(
      selectCallRules({ teamAdminCallRules: fresh() }, 'tenant_002'),
    )
  })

  it('ignores an organization it does not know, and gives each store its own copy', () => {
    const base = fresh()
    expect(callRulesReducer(base, save('tenant_does_not_exist')).rules).toEqual(base.rules)
    callRulesReducer(base, save('tenant_001'))
    expect(selectCallRules({ teamAdminCallRules: fresh() }, 'tenant_001')?.callWindow.start).toBe('08:00')
    expect(selectCallRules({ teamAdminCallRules: base }, 'nope')).toBeUndefined()
  })
})

describe('the consent vault of an organization', () => {
  const contactsOf = (tenantId: string, vertical: string) =>
    new Set(leads.filter((l) => l.tenantId === tenantId && l.vertical === vertical).map((l) => l.contactId))

  it('lists the events of the organization’s contacts in one CRM, newest first', () => {
    const mine = contactsOf('tenant_001', 'MORTGAGE')
    const rows = vaultRows('tenant_001', mine)
    expect(rows.length).toBe(
      consentRecords.filter((r) => r.tenantId === 'tenant_001' && mine.has(r.contactId)).length,
    )
    expect(rows.length).toBeGreaterThan(0)
    const times = rows.map((r) => Date.parse(r.record.capturedAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(rows.every((r) => r.contactName !== 'Unknown contact')).toBe(true)
    expect(rows.every((r) => /^v\d{4}\.\d$/.test(r.version))).toBe(true)
  })

  it('shows nothing of another organization or of contacts outside the CRM', () => {
    expect(vaultRows('tenant_001', contactsOf('tenant_002', 'REALTOR'))).toEqual([])
    expect(vaultRows('tenant_does_not_exist', contactsOf('tenant_001', 'MORTGAGE'))).toEqual([])
    expect(vaultRows('tenant_001', new Set())).toEqual([])
  })

  it('offers the platform’s disclosures and the organization’s own, newest first', () => {
    const own = disclosureRows('tenant_003')
    expect(own.some((v) => v.tenantId === null)).toBe(true)
    expect(own.some((v) => v.tenantId === 'tenant_003')).toBe(true)
    expect(disclosureRows('tenant_001').every((v) => v.tenantId === null)).toBe(true)
    const from = own.map((v) => Date.parse(v.effectiveFrom))
    expect(from).toEqual([...from].sort((a, b) => b - a))
  })

  it('lists the release requests of the organization with the entry they are about', () => {
    const mine = contactsOf('tenant_001', 'MORTGAGE')
    const rows = releaseRows('tenant_001', mine)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.request.tenantId === 'tenant_001')).toBe(true)
    expect(rows.every((r) => r.entry === dncEntries.find((e) => e.id === r.request.dncEntryId))).toBe(true)
    expect(releaseRows('tenant_001', new Set())).toEqual(rows.filter((r) => !r.entry?.contactId))
  })

  it('lists the scrub jobs of the organization, newest first', () => {
    expect(scrubRows('tenant_001')).toHaveLength(1)
    expect(scrubRows('tenant_001')[0]).toMatchObject({
      listsChecked: ['FEDERAL', 'STATE', 'INTERNAL'],
      flaggedCount: 1,
    })
    expect(scrubRows('tenant_does_not_exist')).toEqual([])
  })
})

describe('the SMS keywords of an organization', () => {
  it('lists its keywords with the campaign and the lead source', () => {
    const rows = keywordRows('tenant_002')
    expect(rows.map((r) => r.keyword.keyword).sort()).toEqual(['HOME', 'OPENHOUSE'].sort())
    const home = rows.find((r) => r.keyword.keyword === 'HOME')
    expect(home?.keyword.shortCode).toBe('55501')
    expect(home?.campaign).toMatch(/home value alerts/)
    expect(home?.source).not.toBe('')
  })

  it('has none for an organization that has none', () => {
    expect(keywordRows('tenant_003')).toEqual([])
    expect(keywordRows('tenant_does_not_exist')).toEqual([])
  })
})
