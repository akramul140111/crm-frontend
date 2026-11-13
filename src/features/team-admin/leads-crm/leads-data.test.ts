import { describe, expect, it } from 'vitest'
import {
  buildAssignments,
  buildConnections,
  buildLeads,
  buildRules,
  buildSources,
  bulkStageProblem,
  defaultPipelineFor,
  describeConditions,
  nextId,
  planLeadImport,
  rulePerformance,
  sourceCategoryLabel,
  sourceStats,
  splitCsvLine,
  stageName,
  stagesOf,
} from '@/features/team-admin/leads-crm/leads-data'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'

const allLeads = buildLeads()
const leads = (tenantId: string, vertical: 'MORTGAGE' | 'REALTOR') =>
  allLeads.filter((l) => l.tenantId === tenantId && l.vertical === vertical)
const sources = buildSources()

describe('the seeded leads', () => {
  it('puts each lead’s contact beside it', () => {
    const lead = allLeads.find((l) => l.id === 'lead_001')
    expect(lead).toMatchObject({
      contactName: 'Michael Turner',
      tenantId: 'tenant_001',
      vertical: 'MORTGAGE',
    })
    expect(lead?.email).toContain('@')
    expect(allLeads.every((l) => l.contactName !== 'Unknown contact')).toBe(true)
  })

  it('keeps only sources that are switched on for the platform, with the CRMs each serves', () => {
    expect(sources.length).toBeGreaterThan(20)
    expect(sources.find((s) => s.id === 'source_los_import')?.verticals).toEqual(['MORTGAGE'])
    expect(sources.find((s) => s.id === 'source_redfin')?.verticals).toEqual(['REALTOR'])
  })

  it('reads connections only for organizations, not the platform’s own', () => {
    const connections = buildConnections()
    expect(connections.length).toBeGreaterThan(0)
    expect(connections.every((c) => c.tenantId.startsWith('tenant_'))).toBe(true)
    expect(connections.find((c) => c.tenantId === 'tenant_001' && c.name === 'Facebook Ads')?.status).toBe(
      'ERROR',
    )
  })
})

describe('stages and pipelines', () => {
  it('lists a pipeline’s stages in order', () => {
    const stages = stagesOf('pipeline_005')
    expect(stages.map((s) => s.name).slice(0, 3)).toEqual(['New Lead', 'Pre-Qualification', 'Application'])
    expect(stages.map((s) => s.order)).toEqual([...stages.map((s) => s.order)].sort((a, b) => a - b))
    expect(stages.find((s) => s.name === 'Closed')?.category).toBe('WON')
  })

  it('names a stage, and says so for an unknown one', () => {
    expect(stageName(stagesOf('pipeline_005')[0].id)).toBe('New Lead')
    expect(stageName('stage_does_not_exist')).toBe('No stage')
    expect(stageName(null)).toBe('No stage')
  })

  it('starts a new lead in the first stage of the pipeline that fits it', () => {
    const purchase = defaultPipelineFor('tenant_001', 'MORTGAGE', 'BORROWER', 'PURCHASE')
    expect(purchase?.pipelineId).toBe('pipeline_005')
    expect(stageName(purchase?.stageId ?? null)).toBe('New Lead')
    expect(defaultPipelineFor('tenant_001', 'MORTGAGE', 'BORROWER', 'REFINANCE')?.pipelineId).toBe(
      'pipeline_006',
    )
    expect(defaultPipelineFor('tenant_002', 'REALTOR', 'SELLER', 'SELL')?.pipelineId).toBe('pipeline_015')
    expect(defaultPipelineFor('tenant_002', 'REALTOR', 'BUYER', 'PURCHASE')?.pipelineId).toBe('pipeline_014')
  })

  it('has no pipeline for an organization with none in that CRM', () => {
    expect(defaultPipelineFor('tenant_002', 'MORTGAGE', 'BORROWER', 'PURCHASE')).toBeNull()
    expect(defaultPipelineFor('tenant_does_not_exist', 'REALTOR', 'BUYER', 'PURCHASE')).toBeNull()
  })

  it('allows a bulk stage move only for leads in one pipeline', () => {
    const t1 = leads('tenant_001', 'MORTGAGE')
    const samePipeline = t1.filter((l) => l.pipelineId === 'pipeline_005').slice(0, 2)
    expect(bulkStageProblem(samePipeline)).toBeNull()
    const mixed = [
      t1.find((l) => l.pipelineId === 'pipeline_005'),
      t1.find((l) => l.pipelineId !== 'pipeline_005'),
    ].filter((l): l is LeadRecord => Boolean(l))
    expect(bulkStageProblem(mixed)).toMatch(/different pipelines/)
    expect(bulkStageProblem([])).toMatch(/at least one/)
  })
})

describe('ids', () => {
  it('gives the next number after the highest, ignoring other prefixes', () => {
    expect(nextId('lead', [{ id: 'lead_001' }, { id: 'lead_044' }, { id: 'contact_099' }])).toBe('lead_045')
    expect(nextId('lead', [])).toBe('lead_001')
  })
})

describe('splitCsvLine', () => {
  it('splits on commas and trims the cells', () => {
    expect(splitCsvLine('a, b ,c')).toEqual(['a', 'b', 'c'])
  })

  it('keeps a comma inside quotes, and an escaped quote', () => {
    expect(splitCsvLine('"Reyes, Jordan",x@y.co,"say ""hi"""')).toEqual([
      'Reyes, Jordan',
      'x@y.co',
      'say "hi"',
    ])
  })

  it('keeps empty cells', () => {
    expect(splitCsvLine('a,,c,')).toEqual(['a', '', 'c', ''])
  })
})

describe('planLeadImport', () => {
  const existing = leads('tenant_001', 'MORTGAGE')
  const plan = (text: string) => planLeadImport(text, existing, sources, 'MORTGAGE')

  it('accepts a good file', () => {
    const result = plan(
      'name,email,phone,source,intent\nJordan Reyes,jordan.reyes@example.com,303-555-0199,Zillow,purchase\nPriya Shah,priya.shah@example.com,,Website Form,refinance',
    )
    expect(result.problems).toEqual([])
    expect(result.rows).toHaveLength(2)
    expect(result.rows[0]).toMatchObject({
      name: 'Jordan Reyes',
      sourceId: 'source_zillow',
      intent: 'PURCHASE',
      line: 2,
    })
    expect(result.rows[1]).toMatchObject({ phone: null, sourceId: 'source_website', intent: 'REFINANCE' })
  })

  it('defaults the source to a CSV import and the intent to unknown', () => {
    const result = plan('name,email\nAnna Lee,anna.lee@example.com')
    expect(result.rows[0]).toMatchObject({ sourceId: 'source_csv_import', intent: 'UNKNOWN' })
  })

  it('refuses an empty file and a file without the columns it needs', () => {
    expect(plan('')).toMatchObject({ rows: [], problems: [{ line: 1, message: 'The file is empty.' }] })
    expect(plan('first,last\nA,B').problems[0].message).toMatch(/must name the columns/)
    expect(plan('name\nA').problems[0].message).toMatch(/must name the columns/)
  })

  it('reports each bad row with its line number and still takes the good ones', () => {
    const result = plan(
      [
        'name,email,phone',
        ',x@example.com,303-555-0101', // no name
        'No Contact,,', // no email or phone
        'Bad Email,not-an-email,', // invalid email
        'Bad Phone,,12345', // invalid phone
        'Good One,good.one@example.com,', // fine
      ].join('\n'),
    )
    expect(result.rows.map((r) => r.name)).toEqual(['Good One'])
    expect(result.problems.map((p) => [p.line, p.message])).toEqual([
      [2, 'Missing name.'],
      [3, 'Needs an email or a phone number.'],
      [4, '“not-an-email” is not a valid email.'],
      [5, '“12345” is not a valid phone number.'],
    ])
  })

  it('skips a lead that already exists, by email or by phone however it is written', () => {
    const known = existing[0]
    const phone = (known.phone ?? '').replace(/\D/g, '')
    const result = plan(
      `name,email,phone\nSame Email,${known.email?.toUpperCase()},\nSame Phone,,(${phone.slice(1, 4)}) ${phone.slice(4, 7)}-${phone.slice(7)}`,
    )
    expect(result.rows).toEqual([])
    expect(result.problems).toHaveLength(2)
    expect(result.problems.every((p) => /already a lead/.test(p.message))).toBe(true)
  })

  it('skips a repeat inside the same file', () => {
    const result = plan('name,email\nA One,a.one@example.com\nA Again,A.ONE@example.com')
    expect(result.rows).toHaveLength(1)
    expect(result.problems[0]).toMatchObject({ line: 3 })
  })

  it('rejects an unknown source and an intent the CRM does not have', () => {
    const result = plan('name,email,source,intent\nX Y,x.y@example.com,Nowhere,\nZ W,z.w@example.com,,sell')
    expect(result.rows).toEqual([])
    expect(result.problems.map((p) => p.message)).toEqual([
      'Unknown source “Nowhere”.',
      '“sell” is not an intent for this CRM.',
    ])
  })

  it('reads quoted names with commas, and Windows line endings', () => {
    const result = plan('name,email\r\n"Reyes, Jordan",j.reyes@example.com\r\n')
    expect(result.rows[0].name).toBe('Reyes, Jordan')
  })

  it('accepts a Realtor intent that a Mortgage file would not', () => {
    const real = planLeadImport('name,email,intent\nS T,s.t@example.com,sell', [], sources, 'REALTOR')
    expect(real.rows[0].intent).toBe('SELL')
  })
})

describe('routing performance', () => {
  const t1 = leads('tenant_001', 'MORTGAGE')
  const assignments = buildAssignments().filter((a) => a.tenantId === 'tenant_001')

  it('counts the leads a rule routed, how many converted and how fast they were answered', () => {
    const perf = rulePerformance('routing_rule_002', assignments, t1)
    expect(perf.assigned).toBe(7)
    expect(perf.converted).toBeGreaterThan(0)
    expect(perf.conversionPct).toBeGreaterThan(0)
    expect(perf.conversionPct).toBeLessThanOrEqual(100)
    expect(perf.avgResponseMinutes).toBeGreaterThan(0)
  })

  it('shows no figures for a rule that routed nothing, or does not exist', () => {
    expect(rulePerformance('routing_rule_none', assignments, t1)).toEqual({
      assigned: 0,
      converted: 0,
      conversionPct: null,
      avgResponseMinutes: null,
    })
  })

  it('describes each rule’s conditions in words', () => {
    const rules = buildRules()
    const text = (id: string) => describeConditions(rules.find((r) => r.id === id) as (typeof rules)[number])
    expect(text('routing_rule_001')).toBe('Every lead')
    expect(text('routing_rule_002')).toBe('Sources: api intake, paid ads · Call within 5 min')
    expect(text('routing_rule_003')).toBe('Above 40 open leads each')
    expect(text('routing_rule_004')).toBe('Lead comes from a referral partner')
  })
})

describe('sourceStats', () => {
  it('counts a source’s leads, how many converted and what they are worth', () => {
    const stats = sourceStats('source_referral_partner', leads('tenant_001', 'MORTGAGE'))
    expect(stats.leads).toBe(2)
    expect(stats.converted).toBeLessThanOrEqual(2)
    expect(stats.value).toBeGreaterThan(0)
  })

  it('is null conversion for a source with no leads', () => {
    expect(sourceStats('source_tiktok_ads', leads('tenant_001', 'MORTGAGE'))).toEqual({
      leads: 0,
      converted: 0,
      conversionPct: null,
      value: 0,
    })
  })

  it('does not count a merged lead', () => {
    const merged = leads('tenant_001', 'MORTGAGE').map((l) =>
      l.sourceId === 'source_zillow' ? { ...l, status: 'MERGED' as const } : l,
    )
    expect(sourceStats('source_zillow', merged).leads).toBe(0)
  })

  it('names the kinds of source in words', () => {
    expect(sourceCategoryLabel('API_INTAKE')).toBe('API intake')
    expect(sourceCategoryLabel('PAID_ADS')).toBe('Paid ads')
    expect(sourceCategoryLabel('SOMETHING_NEW')).toBe('Something new')
  })
})
