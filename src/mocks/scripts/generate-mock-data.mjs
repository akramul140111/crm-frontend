#!/usr/bin/env node
// Deterministic generator for the Mortgage & Real Estate CRM mock dataset.
// Usage: node scripts/generate-mock-data.mjs
// Writes every module JSON file, MOCK_DATA_INDEX.json, schemas/*.json, DATA_RELATIONSHIPS.md and ENTITY_RELATIONSHIP_DIAGRAM.md.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { allTables, pendingEntities, TYPE_MAP, SNAPSHOT } from './lib/ctx.mjs'
import * as m01 from './generator/m01-platform-reseller-tenant.mjs'
import * as m04 from './generator/m04-iam.mjs'
import * as m15a from './generator/m15a-pipelines.mjs'
import * as m05 from './generator/m05-leads.mjs'
import * as m06 from './generator/m06-mortgage.mjs'
import * as m11 from './generator/m11-realtor.mjs'
import * as m19a from './generator/m19a-consent.mjs'
import * as m14 from './generator/m14-portals.mjs'
import * as m15b from './generator/m15b-workflow.mjs'
import * as m17 from './generator/m17-communication.mjs'
import * as m18 from './generator/m18-ai.mjs'
import * as m16 from './generator/m16-tasks.mjs'
import * as m19b from './generator/m19b-compliance.mjs'
import * as m20 from './generator/m20-integrations-marketing.mjs'
import * as m22 from './generator/m22-hr-team.mjs'
import * as m23 from './generator/m23-billing-finance.mjs'
import * as m25 from './generator/m25-reporting-support.mjs'
import * as m27 from './generator/m27-auth.mjs'
import { relationshipsHeader, erHeader } from './generator/docs-text.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

for (const m of [
  m01,
  m04,
  m15a,
  m05,
  m06,
  m11,
  m19a,
  m14,
  m15b,
  m17,
  m18,
  m16,
  m19b,
  m20,
  m22,
  m23,
  m27,
  m25,
])
  m.run()
if (pendingEntities().length)
  throw new Error(`Collected records never emitted: ${pendingEntities().join(', ')}`)

const tables = allTables()
const byEntity = Object.fromEntries(tables.map((t) => [t.entity, t]))

function parseFk(field, spec) {
  const array = spec.startsWith('[')
  const s = spec.replace(/[[\]]/g, '')
  return {
    field,
    references: s.replace(/[?!^1]/g, ''),
    array,
    nullable: s.includes('?') || array,
    crossTenantAllowed: s.includes('!'),
    pdfExplicit: s.includes('^'),
    oneToOne: s.includes('1'),
  }
}
const typeOf = (v) =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? 'number' : typeof v

// ---------- clean previously generated data folders ----------
for (const d of fs.readdirSync(ROOT))
  if (/^\d\d-/.test(d)) fs.rmSync(path.join(ROOT, d), { recursive: true, force: true })

const schemas = {}
const indexFiles = []
for (const t of tables) {
  const fks = Object.entries(t.fk || {}).map(([f, s]) => parseFk(f, s))
  for (const fk of fks)
    if (!byEntity[fk.references])
      throw new Error(`${t.entity}.${fk.field} references unknown entity ${fk.references}`)
  const props = {}
  for (const r of t.records)
    for (const [k, v] of Object.entries(r)) {
      props[k] = props[k] || new Set()
      props[k].add(typeOf(v))
    }
  const required = Object.keys(props).filter((k) =>
    t.records.every((r) => r[k] !== null && r[k] !== undefined),
  )
  const enums = t.enums || {}
  const properties = Object.fromEntries(
    Object.entries(props).map(([k, set]) => {
      const types = [...set].sort()
      const p = { type: types.length === 1 ? types[0] : types }
      if (enums[k]) p.enum = enums[k]
      if (k === 'id') p.pattern = '^[a-z0-9_]+$'
      if (/(At|Date)$/.test(k) && types.includes('string'))
        p.format = k.endsWith('Date') ? 'date' : 'date-time'
      return [k, p]
    }),
  )
  schemas[t.entity] = {
    entity: t.entity,
    path: t.path,
    module: t.module,
    description: t.description,
    primaryKey: 'id',
    tenantScoped: 'tenantId' in props,
    appendOnly: !!t.appendOnly,
    sourceType: t.sourceType,
    pdfReferences: t.pdfRefs || [],
    notes: t.notes || null,
    foreignKeys: fks,
    polymorphic: (t.poly || []).map((p) => ({
      typeField: p.type,
      idField: p.id,
      nullable: !!p.nullable,
      typeMap: p.typeMap || null,
    })),
    jsonSchema: {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      $id: `urn:mock-crm:${t.entity}`,
      title: t.entity,
      type: 'object',
      required,
      properties,
      additionalProperties: false,
    },
  }
  const file = path.join(ROOT, t.path)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(t.records, null, 2) + '\n')
  indexFiles.push({
    path: t.path,
    module: t.module,
    entity: t.entity,
    description: t.description,
    recordCount: t.records.length,
    primaryKey: 'id',
    foreignKeys: fks.map((f) => f.field),
    polymorphicReferences: (t.poly || []).map((p) => `${p.type}+${p.id}`),
    relatedEntities: [...new Set(fks.map((f) => f.references))],
    dependencies: [...new Set(fks.map((f) => byEntity[f.references].path).filter((p) => p !== t.path))],
    tenantScoped: 'tenantId' in props,
    appendOnly: !!t.appendOnly,
    sourceType:
      { PDF: 'PDF_DIRECT', PDF_AND_INFERRED: 'PDF_AND_DOCUMENTED_SCHEMA', INFERRED: 'INFERRED_SCHEMA' }[
        t.sourceType
      ] || t.sourceType,
    pdfReferences: t.pdfRefs || [],
  })
}
indexFiles.sort((a, b) => (a.path < b.path ? -1 : 1))
fs.mkdirSync(path.join(ROOT, 'schemas'), { recursive: true })
fs.writeFileSync(
  path.join(ROOT, 'schemas/entity-schemas.json'),
  JSON.stringify(
    {
      generatedFor: 'Mortgage & Real Estate CRM mock dataset',
      snapshot: SNAPSHOT,
      typeMap: TYPE_MAP,
      entities: schemas,
    },
    null,
    2,
  ) + '\n',
)
const totalRecords = indexFiles.reduce((a, f) => a + f.recordCount, 0)
fs.writeFileSync(
  path.join(ROOT, 'MOCK_DATA_INDEX.json'),
  JSON.stringify(
    {
      name: 'mortgage-real-estate-crm-mock-data',
      isMockData: true,
      warning:
        'Entirely fictional data for UI development and testing. Not production data, not financial or legal advice.',
      sourceDocument: 'Features of Mortgage and Real Estate CRM V2.pdf (titled "CRM Feature - V1", 32 pages)',
      snapshotTimestamp: SNAPSHOT,
      totals: {
        files: indexFiles.length,
        records: totalRecords,
        modules: [...new Set(indexFiles.map((f) => f.module))].length,
      },
      typeMap: TYPE_MAP,
      files: indexFiles,
    },
    null,
    2,
  ) + '\n',
)

// ---------- DATA_RELATIONSHIPS.md ----------
const words = (s) =>
  s
    .replace(/Ids?$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
const spaced = (e) => e.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
function describeFk(child, parent, f) {
  const c = spaced(child)
  const p = spaced(parent).toLowerCase()
  if (f.field === 'tenantId')
    return f.nullable
      ? `Owning tenant of the ${c.toLowerCase()} (null = platform-level record)`
      : `Owning tenant of the ${c.toLowerCase()} (tenant isolation boundary)`
  const by = f.field.match(/^([a-z]+)ByUserId$/)
  if (by) return `User who ${by[1]} the ${c.toLowerCase()}${f.nullable ? ' (if any)' : ''}`
  if (f.array) return `${c} references many ${p} records via ${f.field}`
  const role = words(f.field)
  const plain = parent.toLowerCase().endsWith(role.replace(/ /g, '')) || role === p
  if (plain)
    return f.oneToOne
      ? `Each ${p} has at most one ${c.toLowerCase()}`
      : `A ${p} can have many ${c.toLowerCase()} records`
  return `${role.charAt(0).toUpperCase() + role.slice(1)} (${p}) of the ${c.toLowerCase()}${f.nullable ? ', when applicable' : ''}`
}
const relRows = []
const polyRows = []
for (const t of tables) {
  for (const f of schemas[t.entity].foreignKeys) {
    const parent = byEntity[f.references]
    const rel = f.array ? 'Many-to-Many (id array)' : f.oneToOne ? 'One-to-One' : 'One-to-Many'
    const desc = describeFk(t.entity, parent.entity, f)
    relRows.push({
      module: t.module,
      line: `| ${parent.entity} | ${t.entity} | id | ${f.field}${f.array ? '[]' : ''} | ${rel} | ${f.nullable ? 'Optional' : 'Required'} | ${f.pdfExplicit ? 'PDF' : 'Inferred'}${f.crossTenantAllowed ? ' (cross-tenant/platform ref allowed)' : ''} | ${desc}. | \`${parent.path}\` -> \`${t.path}\` |`,
    })
  }
  for (const p of schemas[t.entity].polymorphic) {
    const vals = (t.enums || {})[p.typeField] || [
      ...new Set(t.records.map((r) => r[p.typeField]).filter(Boolean)),
    ]
    polyRows.push(
      `| ${t.entity} | ${p.typeField} + ${p.idField} | ${vals
        .filter(Boolean)
        .map((v) => `${v}->${(p.typeMap && v in p.typeMap ? p.typeMap[v] : TYPE_MAP[v]) || '(none)'}`)
        .join(', ')} | ${p.nullable ? 'Optional' : 'Required'} | \`${t.path}\` |`,
    )
  }
}
let md = relationshipsHeader(indexFiles.length, totalRecords)
md +=
  '\n## 3. Foreign-key relationships (generated from the schema registry)\n\nBasis: **PDF** = the relationship is stated or directly implied by the PDF; **Inferred** = documented design decision.\n'
for (const mod of [...new Set(relRows.map((r) => r.module))]) {
  md += `\n### ${mod}\n\n| Parent Entity | Child Entity | Parent Key | Child Foreign Key | Relationship | Required | Basis | Business meaning | Files |\n|---|---|---|---|---|---|---|---|---|\n`
  md +=
    relRows
      .filter((r) => r.module === mod)
      .map((r) => r.line)
      .join('\n') + '\n'
}
md +=
  '\n## 4. Polymorphic references\n\nA `*Type` discriminator plus an `*Id` field. The discriminator maps to an entity through `typeMap` in `MOCK_DATA_INDEX.json` (per-field overrides are stored in `schemas/entity-schemas.json`).\n\n| Entity | Fields | Allowed types -> entity | Required | File |\n|---|---|---|---|---|\n' +
  polyRows.join('\n') +
  '\n'
fs.writeFileSync(path.join(ROOT, 'DATA_RELATIONSHIPS.md'), md)

// ---------- ENTITY_RELATIONSHIP_DIAGRAM.md ----------
const nm = (e) => e.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()
const edge = (t, f) =>
  `    ${nm(f.references)} ${f.array ? '}o--o{' : f.oneToOne ? '||--o|' : f.nullable ? '|o--o{' : '||--o{'} ${nm(t.entity)} : "${f.field}"`
const CORE = [
  'Tenant',
  'Reseller',
  'SubscriptionPlan',
  'User',
  'Role',
  'Team',
  'Contact',
  'Lead',
  'MortgageLoan',
  'Borrower',
  'CoBorrower',
  'Property',
  'PropertyListing',
  'Buyer',
  'Seller',
  'Offer',
  'Transaction',
  'ReferralPartner',
  'Pipeline',
  'PipelineStage',
  'Subscription',
  'Invoice',
  'UsageWallet',
  'Task',
  'Communication',
  'PortalAccount',
  'ConsentRecord',
  'Lender',
  'LenderMatch',
]
let er = erHeader()
er += '\n## Core overview\n\n```mermaid\nerDiagram\n'
for (const t of tables.filter((x) => CORE.includes(x.entity)))
  for (const f of schemas[t.entity].foreignKeys.filter(
    (f) => CORE.includes(f.references) && f.field !== 'tenantId' && !/ByUserId$|UserIds$/.test(f.field),
  ))
    er += edge(t, f) + '\n'
er += '```\n'
for (const mod of [...new Set(tables.map((t) => t.module))]) {
  er += `\n## ${mod}\n\n\`\`\`mermaid\nerDiagram\n`
  for (const t of tables.filter((x) => x.module === mod)) {
    const fs2 = schemas[t.entity].foreignKeys.filter((f) => f.field !== 'tenantId')
    if (!fs2.length) er += `    ${nm(t.entity)} {\n        string id PK\n    }\n`
    for (const f of fs2) er += edge(t, f) + '\n'
  }
  er += '```\n'
}
er +=
  '\n## Tenant isolation\n\nEvery entity listed with `tenantScoped: true` in `MOCK_DATA_INDEX.json` carries `tenantId` (TENANT ||--o{ ENTITY). Those edges are omitted above for readability; the validator enforces that a child and its parent never belong to different tenants unless the reference is marked as a platform/cross-tenant reference.\n'
fs.writeFileSync(path.join(ROOT, 'ENTITY_RELATIONSHIP_DIAGRAM.md'), er)

console.log(`Generated ${indexFiles.length} JSON data files with ${totalRecords} records into ${ROOT}`)

// The typed TypeScript exports are derived from the data above, so rebuild them in the same run.
await import('./generate-typed-exports.mjs')
