#!/usr/bin/env node
// Validates the mock dataset: JSON syntax, schema structure, IDs, foreign keys, polymorphic refs,
// tenant isolation, privacy rules, chronology and cross-file business consistency.
// Usage: node scripts/validate-mock-data.mjs [--verbose]
// Exit code 1 if any error is found. No third-party dependencies.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VERBOSE = process.argv.includes('--verbose')
const errors = []
const warnings = []
const err = (check, msg) => errors.push(`[${check}] ${msg}`)
const checksRun = new Map()
const tick = (name, n = 1) => checksRun.set(name, (checksRun.get(name) || 0) + n)

// ---------- 1. load & parse every JSON file ----------
const readJson = (rel) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'))
  } catch (e) {
    err('JSON_SYNTAX', `${rel}: ${e.message}`)
    return null
  }
}
const walk = (dir) =>
  fs
    .readdirSync(path.join(ROOT, dir), { withFileTypes: true })
    .flatMap((d) =>
      d.isDirectory()
        ? ['node_modules', '.git'].includes(d.name)
          ? []
          : walk(path.join(dir, d.name))
        : d.name.endsWith('.json')
          ? [path.join(dir, d.name)]
          : [],
    )
const allJson = walk('.').map((p) => p.replace(/^\.\//, '').split(path.sep).join('/'))
for (const f of allJson) {
  readJson(f)
  tick('JSON_SYNTAX')
}
const registry = readJson('schemas/entity-schemas.json')
const index = readJson('MOCK_DATA_INDEX.json')
if (!registry || !index) {
  console.error(errors.join('\n'))
  process.exit(1)
}
const TYPE_MAP = registry.typeMap
const SNAPSHOT = registry.snapshot
const entities = registry.entities
const data = {}
const byId = {}
for (const [name, s] of Object.entries(entities)) {
  const rows = readJson(s.path)
  if (!Array.isArray(rows)) {
    err('FILE_SHAPE', `${s.path} must be a JSON array`)
    continue
  }
  if (!rows.length) err('FILE_SHAPE', `${s.path} is empty`)
  data[name] = rows
  byId[name] = new Map()
  for (const r of rows) {
    tick('UNIQUE_IDS')
    if (typeof r.id !== 'string' || !/^[a-z0-9_]+$/.test(r.id))
      err('ID_FORMAT', `${name}: invalid id ${JSON.stringify(r.id)}`)
    if (byId[name].has(r.id)) err('UNIQUE_IDS', `${name}: duplicate id ${r.id}`)
    byId[name].set(r.id, r)
  }
}
const dataFiles = allJson.filter((f) => /^\d\d-/.test(f))
const registered = new Set(Object.values(entities).map((s) => s.path))
for (const f of dataFiles)
  if (!registered.has(f)) err('ORPHAN_FILE', `${f} is not registered in schemas/entity-schemas.json`)
for (const p of registered) if (!dataFiles.includes(p)) err('MISSING_FILE', `${p} registered but missing`)

// ---------- 2. index consistency ----------
for (const f of index.files) {
  tick('INDEX_CONSISTENCY')
  const s = Object.values(entities).find((e) => e.path === f.path)
  if (!s) {
    err('INDEX_CONSISTENCY', `index lists unknown file ${f.path}`)
    continue
  }
  if (data[s.entity] && data[s.entity].length !== f.recordCount)
    err(
      'INDEX_CONSISTENCY',
      `${f.path}: index says ${f.recordCount} records, file has ${data[s.entity].length}`,
    )
}
if (index.files.length !== dataFiles.length)
  err('INDEX_CONSISTENCY', `index lists ${index.files.length} files, found ${dataFiles.length}`)

// ---------- 3. structural schema checks ----------
const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)
for (const [name, s] of Object.entries(entities)) {
  const js = s.jsonSchema
  for (const r of data[name] || []) {
    for (const req of js.required) {
      tick('REQUIRED_FIELDS')
      if (r[req] === null || r[req] === undefined)
        err('REQUIRED_FIELDS', `${name}.${r.id}: missing required ${req}`)
    }
    for (const [k, v] of Object.entries(r)) {
      const p = js.properties[k]
      if (!p) {
        err('UNKNOWN_FIELD', `${name}.${r.id}: unexpected field ${k}`)
        continue
      }
      const allowed = Array.isArray(p.type) ? p.type : [p.type]
      tick('FIELD_TYPES')
      if (!allowed.includes(typeOf(v)))
        err('FIELD_TYPES', `${name}.${r.id}.${k}: type ${typeOf(v)} not in ${allowed}`)
      if (p.enum) {
        tick('ENUMS')
        const vals = Array.isArray(v) ? v : [v]
        for (const x of vals)
          if (!p.enum.includes(x)) err('ENUMS', `${name}.${r.id}.${k}: ${JSON.stringify(x)} not in enum`)
      }
      if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) && Number.isNaN(Date.parse(v)))
        err('TIMESTAMPS', `${name}.${r.id}.${k}: invalid timestamp ${v}`)
      if (
        typeof v === 'string' &&
        /^\d{4}-\d\d-\d\dT/.test(v) &&
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)
      )
        err('TIMESTAMPS', `${name}.${r.id}.${k}: non-canonical timestamp ${v}`)
    }
  }
}

// ---------- 4. foreign keys, polymorphic refs, tenant isolation ----------
const resolve = (entity, id) => byId[entity] && byId[entity].get(id)
const tenantCheck = (childName, child, parentName, parent, field, crossOk) => {
  tick('TENANT_ISOLATION')
  if (crossOk || !('tenantId' in child) || !parent || !('tenantId' in parent)) return
  if (child.tenantId && parent.tenantId && child.tenantId !== parent.tenantId)
    err(
      'TENANT_ISOLATION',
      `${childName}.${child.id}.${field} -> ${parentName}.${parent.id}: tenant ${child.tenantId} != ${parent.tenantId}`,
    )
}
for (const [name, s] of Object.entries(entities)) {
  for (const r of data[name] || []) {
    for (const fk of s.foreignKeys) {
      const v = r[fk.field]
      if (fk.array) {
        if (!Array.isArray(v)) {
          err('FOREIGN_KEYS', `${name}.${r.id}.${fk.field} must be an array`)
          continue
        }
        for (const id of v) {
          tick('FOREIGN_KEYS')
          const p = resolve(fk.references, id)
          if (!p) err('FOREIGN_KEYS', `${name}.${r.id}.${fk.field}: ${id} not found in ${fk.references}`)
          else tenantCheck(name, r, fk.references, p, fk.field, fk.crossTenantAllowed)
        }
        continue
      }
      tick('FOREIGN_KEYS')
      if (v === null || v === undefined) {
        if (!fk.nullable) err('FOREIGN_KEYS', `${name}.${r.id}.${fk.field} is required`)
        continue
      }
      const p = resolve(fk.references, v)
      if (!p) err('FOREIGN_KEYS', `${name}.${r.id}.${fk.field}: ${v} not found in ${fk.references}`)
      else tenantCheck(name, r, fk.references, p, fk.field, fk.crossTenantAllowed)
    }
    for (const poly of s.polymorphic) {
      tick('POLYMORPHIC_REFS')
      const t = r[poly.typeField]
      const id = r[poly.idField]
      if (t === null || t === undefined) {
        if (!poly.nullable) err('POLYMORPHIC_REFS', `${name}.${r.id}.${poly.typeField} is required`)
        if (id !== null && id !== undefined)
          err('POLYMORPHIC_REFS', `${name}.${r.id}: ${poly.idField} set without type`)
        continue
      }
      const target = poly.typeMap && t in poly.typeMap ? poly.typeMap[t] : TYPE_MAP[t]
      if (target === null) {
        if (id !== null) err('POLYMORPHIC_REFS', `${name}.${r.id}: ${t} must not carry ${poly.idField}`)
        continue
      }
      if (!target) {
        err('POLYMORPHIC_REFS', `${name}.${r.id}: unknown type ${t}`)
        continue
      }
      const p = resolve(target, id)
      if (!p) err('POLYMORPHIC_REFS', `${name}.${r.id}: ${t} ${id} not found`)
      else tenantCheck(name, r, target, p, poly.idField, false)
    }
  }
}

// ---------- 5. chronology, append-only, privacy ----------
const MOCK_HASH = /^mock-sha256\$[0-9a-f]{16}\$[0-9a-f]{64}$/
const FORBIDDEN_KEYS =
  /^(password|passwordHash|ssn|socialSecurityNumber|taxId|accountNumber|routingNumber|cardNumber|cvv|apiKey|accessToken|refreshToken|secret)$/i
for (const [name, s] of Object.entries(entities)) {
  for (const r of data[name] || []) {
    tick('CHRONOLOGY')
    if (r.createdAt && r.createdAt > SNAPSHOT) err('CHRONOLOGY', `${name}.${r.id}: createdAt after snapshot`)
    if (r.createdAt && r.updatedAt && r.updatedAt < r.createdAt)
      err('CHRONOLOGY', `${name}.${r.id}: updatedAt before createdAt`)
    for (const [a, b] of [
      ['startedAt', 'endedAt'],
      ['checkInAt', 'checkOutAt'],
      ['sentAt', 'completedAt'],
      ['scheduledStart', 'scheduledEnd'],
      ['startsAt', 'endsAt'],
      ['issuedAt', 'dueAt'],
      ['invitedAt', 'activatedAt'],
      ['requestedAt', 'uploadedAt'],
    ])
      if (r[a] && r[b] && r[b] < r[a]) err('CHRONOLOGY', `${name}.${r.id}: ${b} before ${a}`)
    for (const k of [
      'occurredAt',
      'completedAt',
      'resolvedAt',
      'paidAt',
      'processedAt',
      'capturedAt',
      'uploadedAt',
      'signedAt',
      'lastLoginAt',
      'closedAt',
      'checkInAt',
      'checkOutAt',
      'endedAt',
      'verifiedAt',
      'attemptedAt',
      'revokedAt',
      'lastUsedAt',
      'lastSeenAt',
      'lastFailedLoginAt',
      'linkedAt',
      'issuedAt',
      'enrolledAt',
      'disabledAt',
      'requestedAt',
      'activatedAt',
    ])
      if (r[k] && r[k] > SNAPSHOT) err('CHRONOLOGY', `${name}.${r.id}.${k} is after the snapshot`)
    if (s.appendOnly && 'updatedAt' in r) err('APPEND_ONLY', `${name} is append-only but has updatedAt`)
    const scan = (obj, trail) => {
      for (const [k, v] of Object.entries(obj)) {
        tick('PRIVACY')
        if (
          FORBIDDEN_KEYS.test(k) &&
          !(name === 'AuthCredential' && k === 'passwordHash' && !trail && (v === null || MOCK_HASH.test(v)))
        )
          err('PRIVACY', `${name}.${r.id}: forbidden key ${trail}${k}`)
        if (typeof v === 'string') {
          if (
            /@/.test(v) &&
            /^[^\s@]+@[^\s@]+$/.test(v) &&
            !/@([a-z0-9-]+\.)*(example\.com|example\.test)$/.test(v)
          )
            err('PRIVACY', `${name}.${r.id}.${k}: non-example email ${v}`)
          if (/^\+1-/.test(v) && !/^\+1-\d{3}-555-01\d\d$/.test(v))
            err('PRIVACY', `${name}.${r.id}.${k}: non-fictional phone ${v}`)
          if (/^https?:\/\//.test(v) && !/^https:\/\/([a-z0-9-]+\.)*example\.(com|net|test)(\/|$)/.test(v))
            err('PRIVACY', `${name}.${r.id}.${k}: non-placeholder URL ${v}`)
          if (/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(v) && !/^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(v))
            err('PRIVACY', `${name}.${r.id}.${k}: IP outside documentation ranges ${v}`)
        } else if (v && typeof v === 'object' && !Array.isArray(v)) scan(v, `${trail}${k}.`)
      }
    }
    scan(r, '')
  }
}

// ---------- 6. business consistency ----------
const D = (e) => data[e] || []
const G = (e, id) => byId[e].get(id)
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100
const close = (a, b, tol = 0.011) => Math.abs(a - b) <= tol
const pmt = (P, rate, n) => {
  const r = rate / 1200
  return r2((P * r) / (1 - Math.pow(1 + r, -n)))
}
const biz = (name, cond, msg) => {
  tick(name)
  if (!cond) err(name, msg)
}

for (const l of D('MortgageLoan')) {
  const bs = [G('Borrower', l.primaryBorrowerId), ...l.coBorrowerIds.map((c) => G('CoBorrower', c))]
  const income = bs.reduce((a, b) => a + b.monthlyIncome, 0)
  const debts = bs.reduce((a, b) => a + b.monthlyDebts, 0)
  const pi = pmt(l.loanAmount, l.interestRatePercent, l.termMonths)
  const housing = r2(pi + l.monthlyEscrow + l.existingMortgagePayment)
  biz('LOAN_MATH', close(l.ltv, r2((l.loanAmount / l.propertyValue) * 100)), `${l.id} LTV`)
  biz(
    'LOAN_MATH',
    close(l.cltv, r2(((l.loanAmount + l.existingLienBalance) / l.propertyValue) * 100)),
    `${l.id} CLTV`,
  )
  biz(
    'LOAN_MATH',
    close(l.monthlyPrincipalAndInterest, pi),
    `${l.id} P&I ${l.monthlyPrincipalAndInterest} vs ${pi}`,
  )
  biz('LOAN_MATH', close(l.totalMonthlyHousingPayment, housing), `${l.id} housing payment`)
  biz(
    'LOAN_MATH',
    l.combinedMonthlyIncome === income && l.monthlyDebtObligations === debts,
    `${l.id} income/debts do not match borrowers`,
  )
  biz(
    'LOAN_MATH',
    close(l.frontEndDti, r2((housing / income) * 100)) &&
      close(l.backEndDti, r2(((housing + debts) / income) * 100)),
    `${l.id} DTI`,
  )
  biz(
    'LOAN_MATH',
    l.qualifyingCreditScore === Math.min(...bs.map((b) => b.creditScore)),
    `${l.id} qualifying credit score`,
  )
  if (l.loanPurpose === 'PURCHASE')
    biz(
      'LOAN_MATH',
      l.downPayment === l.purchasePrice - l.loanAmount &&
        l.estimatedCashToClose === l.downPayment + l.estimatedClosingCosts,
      `${l.id} down payment / cash to close`,
    )
  biz('CO_PARTY_LIMIT', l.coBorrowerIds.length <= 3, `${l.id} has more than 3 co-borrowers`)
  const lead = G('Lead', l.leadId)
  biz('CONVERSION_LINKS', lead.convertedLoanId === l.id, `${l.id} lead ${lead.id} does not point back`)
  biz('STAGE_SYNC', l.pipelineStageId === lead.stageId, `${l.id} stage differs from lead stage`)
  if (l.assignedLenderId)
    biz(
      'LENDER_ASSIGNMENT',
      D('LenderMatch').some(
        (m) =>
          m.loanId === l.id &&
          m.lenderId === l.assignedLenderId &&
          m.isEligible &&
          m.lenderProductId === l.assignedLenderProductId,
      ),
      `${l.id} assigned lender has no eligible match`,
    )
  const ms = D('LoanMilestone').filter((m) => m.loanId === l.id)
  biz(
    'MILESTONES',
    ms.length === 7 &&
      ms.filter((m) => ['IN_PROGRESS', 'STOPPED'].includes(m.status)).length === 1 &&
      ms.find((m) => ['IN_PROGRESS', 'STOPPED'].includes(m.status)).milestoneNumber === l.milestoneNumber,
    `${l.id} milestone set inconsistent`,
  )
}
for (const b of D('Buyer'))
  biz('CONVERSION_LINKS', G('Lead', b.leadId).convertedBuyerId === b.id, `${b.id} lead link`)
for (const s of D('Seller'))
  biz(
    'CONVERSION_LINKS',
    G('Lead', s.leadId).convertedSellerId === s.id && G('PropertyListing', s.listingId).sellerId === s.id,
    `${s.id} lead/listing link`,
  )
for (const c of D('CoClient'))
  biz(
    'CO_PARTY_LIMIT',
    (c.buyerId ? 1 : 0) + (c.sellerId ? 1 : 0) === 1,
    `${c.id} must belong to exactly one buyer or seller`,
  )
for (const l of D('Lead')) {
  if (l.referralPartnerId)
    biz(
      'PARTNER_ROUTING',
      G('ReferralPartner', l.referralPartnerId).assignedUserId === l.primaryAgentUserId,
      `${l.id} not routed to partner's fixed user`,
    )
  const hist = D('StageHistory').filter((h) => h.leadId === l.id)
  biz(
    'STAGE_SYNC',
    hist.length &&
      hist[hist.length - 1].toStageId === l.stageId &&
      hist[hist.length - 1].changedAt === l.stageEnteredAt,
    `${l.id} last stage-history row != lead stage`,
  )
  biz(
    'STAGE_SYNC',
    G('PipelineStage', l.stageId).pipelineId === l.pipelineId,
    `${l.id} stage not in pipeline`,
  )
  biz(
    'LEAD_COLLABORATORS',
    D('LeadCollaborator')
      .filter((c) => c.leadId === l.id && c.role === 'PRIMARY')
      .map((c) => c.userId)
      .join() === l.primaryAgentUserId,
    `${l.id} must have exactly one PRIMARY collaborator = primaryAgentUserId`,
  )
}
for (const t of D('Transaction')) {
  const gross = t.status === 'CANCELLED' ? 0 : r2((t.salePrice * t.commissionRatePercent) / 100)
  biz(
    'COMMISSION_MATH',
    close(t.grossCommission, gross) &&
      close(t.agentCommission, t.status === 'CANCELLED' ? 0 : r2((gross * t.agentSplitPercent) / 100)) &&
      close(t.agentCommission + t.brokerageCommission, t.grossCommission),
    `${t.id} commission math`,
  )
  biz(
    'CONVERSION_LINKS',
    G('Offer', t.offerId).status === 'ACCEPTED' && G('Offer', t.offerId).acceptedAmount === t.salePrice,
    `${t.id} offer not accepted at sale price`,
  )
}
for (const o of D('Offer')) {
  const cs = D('Counteroffer')
    .filter((c) => c.offerId === o.id)
    .sort((a, b) => a.versionNumber - b.versionNumber)
  biz(
    'OFFER_VERSIONS',
    o.currentVersion === cs.length + 1 &&
      o.currentAmount === (cs.length ? cs[cs.length - 1].amount : o.offerAmount),
    `${o.id} versions`,
  )
}
for (const inv of D('Invoice')) {
  const items = D('InvoiceItem').filter((i) => i.invoiceId === inv.id)
  items.forEach((i) => biz('INVOICE_MATH', close(i.amount, r2(i.quantity * i.unitPrice)), `${i.id} amount`))
  const pays = D('PaymentTransaction').filter((p) => p.invoiceId === inv.id && p.status === 'SUCCEEDED')
  biz(
    'INVOICE_MATH',
    close(inv.total, r2(items.reduce((a, i) => a + i.amount, 0))) &&
      close(inv.total, r2(inv.subtotal - inv.discountTotal - inv.creditTotal + inv.taxTotal)),
    `${inv.id} total`,
  )
  biz(
    'INVOICE_MATH',
    close(inv.amountPaid, r2(pays.filter((p) => p.type === 'CHARGE').reduce((a, p) => a + p.amount, 0))) &&
      close(
        inv.amountRefunded,
        r2(pays.filter((p) => p.type === 'REFUND').reduce((a, p) => a + p.amount, 0)),
      ),
    `${inv.id} paid/refunded`,
  )
  biz(
    'INVOICE_MATH',
    close(inv.amountDue, r2(Math.max(0, inv.total - inv.amountPaid))) &&
      (!['PAID', 'PARTIALLY_REFUNDED'].includes(inv.status) || inv.amountDue === 0),
    `${inv.id} amountDue/status`,
  )
}
for (const s of D('ResellerRevenueShare')) {
  const p = G('PaymentTransaction', s.paymentId)
  biz(
    'REVENUE_SHARE',
    close(s.platformAmount, r2((p.amount * s.platformSharePercent) / 100)) &&
      close(s.platformAmount + s.resellerAmount, p.amount) &&
      s.platformSharePercent === G('Reseller', s.resellerId).platformRevenueSharePercent,
    `${s.id} share math`,
  )
}
for (const w of D('UsageWallet')) {
  const led = D('WalletLedgerEntry').filter((e) => e.walletId === w.id)
  let run = 0
  led.forEach((e) => {
    run += e.amount
    biz('WALLET_MATH', e.balanceAfter === run, `${e.id} running balance`)
  })
  const used = Math.max(0, -w.balance)
  const p = w.advanceCreditLimit ? r2((used / w.advanceCreditLimit) * 100) : 0
  biz(
    'WALLET_MATH',
    run === w.balance &&
      w.advanceCreditUsed === used &&
      w.advanceCreditUsedPercent === p &&
      w.thresholdState === (p >= 100 ? '100' : p >= 95 ? '95' : p >= 80 ? '80' : 'NONE'),
    `${w.id} balance/threshold`,
  )
  biz(
    'WALLET_MATH',
    w.consumedThisPeriod === w.includedAllocation + w.purchasedCredits - w.balance,
    `${w.id} consumed`,
  )
}
for (const u of D('UsageRecord')) {
  const e = G('WalletLedgerEntry', u.ledgerEntryId)
  biz(
    'WALLET_MATH',
    e.amount === -u.quantity && e.relatedEntityId === u.id && e.walletId === u.walletId,
    `${u.id} ledger link`,
  )
}
{
  let prev = '0'.repeat(64)
  for (const e of [...D('FinancialLedgerEntry')].sort((a, b) => a.sequence - b.sequence)) {
    const h = crypto
      .createHash('sha256')
      .update(
        JSON.stringify([
          e.sequence,
          e.tenantId,
          e.entryType,
          e.amount,
          e.relatedEntityId,
          e.occurredAt,
          e.previousHash,
        ]),
      )
      .digest('hex')
    biz('LEDGER_HASH_CHAIN', e.previousHash === prev && e.entryHash === h, `${e.id} hash chain broken`)
    prev = e.entryHash
  }
}
for (const t of D('Task')) {
  const open = !['COMPLETED', 'CANCELLED'].includes(t.status)
  biz('TASK_STATUS', !(t.status === 'OVERDUE' && !(t.dueAt < SNAPSHOT)), `${t.id} OVERDUE but not past due`)
  biz(
    'TASK_STATUS',
    !(open && t.dueAt && t.dueAt < SNAPSHOT && !['OVERDUE', 'ESCALATED'].includes(t.status)),
    `${t.id} past due but status ${t.status}`,
  )
  biz(
    'TASK_STATUS',
    t.status !== 'COMPLETED' || (t.completedAt && t.completedByUserId !== undefined),
    `${t.id} completed without completedAt`,
  )
}
for (const c of D('LoanCondition'))
  biz(
    'CONDITION_TASKS',
    G('Task', c.taskId).relatedEntityId === c.id &&
      ['CLEARED', 'WAIVED'].includes(c.status) === (G('Task', c.taskId).status === 'COMPLETED'),
    `${c.id} task mapping/status`,
  )
const effConsent = (contactId, channel, when) => {
  const rs = D('ConsentRecord')
    .filter((r) => r.contactId === contactId && r.channel === channel && r.capturedAt <= when)
    .sort((a, b) => (a.capturedAt < b.capturedAt ? -1 : 1))
  const l = rs[rs.length - 1]
  return l && l.status === 'GRANTED' && (!l.validUntil || l.validUntil >= when) ? l : null
}
for (const c of D('Communication').filter((x) => x.direction === 'OUTBOUND')) {
  const ok = effConsent(c.contactId, c.channel, c.occurredAt)
  if (['DELIVERED', 'COMPLETED', 'NO_ANSWER', 'BOUNCED'].includes(c.status))
    biz(
      'CONSENT_BEFORE_OUTREACH',
      ok && c.consentRecordId === ok.id,
      `${c.id} sent without effective consent`,
    )
  if (c.status === 'BLOCKED')
    biz(
      'CONSENT_BEFORE_OUTREACH',
      D('ComplianceCheck').some((k) => k.entityId === c.id && k.result === 'BLOCKED'),
      `${c.id} blocked without compliance check`,
    )
}
for (const cr of D('CampaignRecipient').filter((r) => !['SUPPRESSED', 'PENDING'].includes(r.status))) {
  const camp = G('MarketingCampaign', cr.campaignId)
  biz(
    'CONSENT_BEFORE_OUTREACH',
    !!cr.consentRecordId &&
      G('ConsentRecord', cr.consentRecordId).channel === (camp.channel === 'SMS' ? 'SMS' : 'EMAIL'),
    `${cr.id} campaign send without consent`,
  )
}
for (const c of D('MarketingCampaign')) {
  const rs = D('CampaignRecipient').filter((r) => r.campaignId === c.id)
  biz(
    'CAMPAIGN_METRICS',
    c.metrics.recipients === rs.length &&
      c.metrics.suppressed === rs.filter((r) => r.status === 'SUPPRESSED').length &&
      c.metrics.clicked === rs.filter((r) => r.status === 'CLICKED').length,
    `${c.id} metrics`,
  )
}
for (const u of D('User')) {
  const role = G('Role', u.roleId)
  const ok = u.tenantId
    ? role.scope === 'TENANT' && (!role.tenantId || role.tenantId === u.tenantId)
    : u.resellerId
      ? role.scope === 'RESELLER'
      : role.scope === 'PLATFORM'
  biz('USER_ROLE_SCOPE', ok, `${u.id} role ${role.id} scope mismatch`)
  if (u.tenantId) {
    const t = G('Tenant', u.tenantId)
    biz(
      'LICENSE_VERTICAL',
      u.licenseType === 'BOTH' ? t.verticals.length === 2 : t.verticals.includes(u.licenseType),
      `${u.id} license ${u.licenseType} not in tenant verticals`,
    )
  }
}
for (const g of D('PortalAccessGrant'))
  biz('USER_ROLE_SCOPE', G('Role', g.roleId).scope === 'PORTAL', `${g.id} portal grant uses non-portal role`)
for (const t of D('Tenant')) {
  const tasks = D('Task').filter((x) => x.tenantId === t.id)
  const m = (k) => D('DashboardMetric').find((x) => x.tenantId === t.id && x.metricKey === k)
  if (m('openTasks'))
    biz(
      'DASHBOARD_METRICS',
      m('openTasks').value === tasks.filter((x) => !['COMPLETED', 'CANCELLED'].includes(x.status)).length &&
        m('overdueTasks').value === tasks.filter((x) => x.status === 'OVERDUE').length,
      `${t.id} task metrics`,
    )
}
{
  const mrr = D('DashboardMetric').find((x) => x.metricKey === 'monthlyRecurringRevenue')
  biz(
    'DASHBOARD_METRICS',
    mrr &&
      close(
        mrr.value,
        r2(
          D('Subscription')
            .filter((s) => s.status === 'ACTIVE')
            .reduce((a, s) => a + s.monthlyRecurringRevenue, 0),
        ),
      ),
    'platform MRR metric',
  )
}
for (const p of D('RevenueProjection')) {
  const leads = p.pipelineLeadIds.map((id) => G('Lead', id))
  biz(
    'REVENUE_PROJECTION',
    close(
      p.projectedRevenue,
      r2(
        leads.reduce(
          (a, l) => a + ((l.estimatedRevenue || 0) * G('PipelineStage', l.stageId).probabilityPercent) / 100,
          0,
        ),
      ),
      0.02,
    ),
    `${p.id} projected revenue`,
  )
}
for (const c of D('ProcessingChecklist')) {
  const it = D('ChecklistItem').filter((i) => i.checklistId === c.id && i.status !== 'REMOVED')
  biz(
    'CHECKLIST_PROGRESS',
    c.totalItems === it.length && c.completedItems === it.filter((i) => i.status === 'COMPLETE').length,
    `${c.id} counts`,
  )
}
for (const s of D('SeatAllocation'))
  biz(
    'SEATS',
    s.seatsAssigned === s.assignedUserIds.length && s.seatsAssigned <= s.seatsPurchased,
    `${s.id} seats`,
  )
for (const a of D('AttendanceRecord').filter((x) => x.checkInAt && x.checkOutAt))
  biz(
    'ATTENDANCE_MATH',
    a.totalWorkMinutes ===
      Math.round((Date.parse(a.checkOutAt) - Date.parse(a.checkInAt)) / 60000) - a.breakMinutes,
    `${a.id} total minutes`,
  )
for (const p of D('AiConversionPrediction'))
  biz(
    'AI_PREDICTIONS',
    p.probability7Day <= p.probability30Day && p.probability30Day <= p.probability90Day,
    `${p.id} not monotonic`,
  )
for (const l of D('PropertyListing')) {
  const n = (e, f) => D(e).filter(f).length
  biz(
    'LISTING_PERFORMANCE',
    l.performance.inquiries === n('PropertyInquiry', (x) => x.propertyId === l.propertyId) &&
      l.performance.saves === n('SavedProperty', (x) => x.propertyId === l.propertyId),
    `${l.id} performance counts`,
  )
}
for (const x of D('LoanPartnerAccess'))
  biz(
    'PARTNER_ACCESS',
    x.accessTier !== 'FULL_ACCESS' ||
      (x.docSharingConsentId && G('ConsentRecord', x.docSharingConsentId).channel === 'DOC_SHARING'),
    `${x.id} full access needs doc-sharing consent`,
  )

// ---------- 7. authentication ----------
{
  const DEMO_PASSWORD = 'Demo@CRM2026!'
  const sha = (x) => crypto.createHash('sha256').update(x).digest('hex')
  const subjectOf = (c) =>
    c.subjectType === 'USER' ? G('User', c.subjectId) : G('PortalAccount', c.subjectId)
  const statusMap = {
    USER: {
      ACTIVE: ['ACTIVE'],
      INVITED: ['PENDING_ACTIVATION'],
      DEACTIVATED: ['DISABLED'],
      SUSPENDED: ['DISABLED'],
    },
    PORTAL_ACCOUNT: {
      ACTIVE: ['ACTIVE'],
      INVITED: ['PENDING_ACTIVATION'],
      REVOKED: ['DISABLED'],
      LOCKED: ['LOCKED'],
    },
  }
  const creds = D('AuthCredential')
  const seen = new Set()
  for (const c of creds) {
    const subj = subjectOf(c)
    biz('AUTH_CREDENTIALS', !seen.has(c.subjectId), `${c.id} duplicate credential for ${c.subjectId}`)
    seen.add(c.subjectId)
    biz(
      'AUTH_CREDENTIALS',
      subj.email === c.loginEmail || subj.loginEmail === c.loginEmail,
      `${c.id} loginEmail differs from subject email`,
    )
    biz(
      'AUTH_CREDENTIALS',
      (statusMap[c.subjectType][subj.status] || []).includes(c.status),
      `${c.id} status ${c.status} vs subject ${subj.status}`,
    )
    biz('AUTH_CREDENTIALS', subj.mfaEnabled === c.mfaEnabled, `${c.id} mfaEnabled mismatch`)
    if (c.status === 'PENDING_ACTIVATION')
      biz(
        'AUTH_CREDENTIALS',
        c.passwordHash === null && !c.emailVerified,
        `${c.id} pending account must have no password and unverified email`,
      )
    else {
      const [, salt, h] = c.passwordHash.split('$')
      biz(
        'AUTH_PASSWORD_HASH',
        salt === sha(`salt:${c.id}`).slice(0, 16) && h === sha(`${salt}:${DEMO_PASSWORD}`),
        `${c.id} hash does not verify against the demo password`,
      )
    }
    const pol = G('AuthPolicy', c.authPolicyId)
    biz(
      'AUTH_CREDENTIALS',
      pol.tenantId === c.tenantId &&
        pol.audience === (c.subjectType === 'USER' ? 'INTERNAL_USERS' : 'PORTAL_ACCOUNTS'),
      `${c.id} wrong auth policy`,
    )
    const att = D('LoginAttempt')
      .filter((a) => a.credentialId === c.id)
      .sort((a, b) => (a.attemptedAt < b.attemptedAt ? -1 : 1))
    const succ = att.filter((a) => a.outcome === 'SUCCESS')
    const last = succ.length ? succ[succ.length - 1].attemptedAt : null
    biz(
      'AUTH_LAST_LOGIN',
      c.lastLoginAt === last && (subj.lastLoginAt ?? null) === last,
      `${c.id} lastLoginAt != latest successful attempt / subject`,
    )
    let fails = 0
    for (const a of att) {
      if (a.outcome === 'SUCCESS') fails = 0
      else if (['INVALID_PASSWORD', 'MFA_FAILED'].includes(a.failureReason)) fails++
    }
    biz(
      'AUTH_LOCKOUT',
      c.failedLoginAttempts === fails,
      `${c.id} failedLoginAttempts ${c.failedLoginAttempts} != ${fails}`,
    )
    biz(
      'AUTH_LOCKOUT',
      (c.status === 'LOCKED') ===
        (fails >= pol.lockout.maxFailedAttempts && !!c.lockedUntil && c.lockedUntil > SNAPSHOT),
      `${c.id} lock state inconsistent with failures/policy`,
    )
    const fs2 = D('MfaFactor').filter((f) => f.credentialId === c.id && f.status === 'ACTIVE')
    biz(
      'AUTH_MFA',
      c.mfaEnabled ? fs2.filter((f) => f.isPrimary).length === 1 : fs2.length === 0,
      `${c.id} MFA factors inconsistent with mfaEnabled`,
    )
    biz(
      'AUTH_EMAIL_VERIFICATION',
      c.emailVerified ===
        D('EmailVerification').some((v) => v.credentialId === c.id && v.status === 'VERIFIED'),
      `${c.id} emailVerified mismatch`,
    )
    if (c.status === 'ACTIVE')
      biz(
        'AUTH_CLAIMS',
        D('AccessTokenClaims').filter((x) => x.credentialId === c.id).length === 1,
        `${c.id} active credential needs exactly one claims record`,
      )
  }
  for (const u of D('User'))
    biz(
      'AUTH_CREDENTIALS',
      creds.some((c) => c.subjectId === u.id),
      `${u.id} has no credential`,
    )
  for (const p of D('PortalAccount'))
    biz(
      'AUTH_CREDENTIALS',
      creds.some((c) => c.subjectId === p.id),
      `${p.id} has no credential`,
    )
  const sessionsAll = [
    ...D('UserSession').map((s) => ['USER_SESSION', s, s.userId]),
    ...D('PortalSession').map((s) => ['PORTAL_SESSION', s, s.portalAccountId]),
  ]
  for (const [type, s, subjectId] of sessionsAll) {
    const a = D('LoginAttempt').filter((x) => x.sessionType === type && x.sessionId === s.id)
    biz(
      'AUTH_SESSIONS',
      a.length === 1 &&
        a[0].outcome === 'SUCCESS' &&
        a[0].subjectId === subjectId &&
        a[0].attemptedAt <= s.startedAt,
      `${s.id} must come from exactly one successful attempt by its subject`,
    )
    const t = D('RefreshToken').filter((x) => x.sessionType === type && x.sessionId === s.id)
    biz(
      'AUTH_REFRESH_TOKENS',
      t.length >= 1 && t.filter((x) => x.status === 'ACTIVE').length === (s.status === 'ACTIVE' ? 1 : 0),
      `${s.id} refresh tokens inconsistent with session status`,
    )
    if (a[0] && a[0].mfaChallengeId)
      biz(
        'AUTH_MFA',
        G('MfaChallenge', a[0].mfaChallengeId).status === 'PASSED' &&
          s.mfaMethod === G('MfaChallenge', a[0].mfaChallengeId).method,
        `${s.id} MFA challenge/method mismatch`,
      )
  }
  for (const a of D('LoginAttempt').filter((x) => x.outcome === 'SUCCESS' && x.authMethod === 'PASSWORD')) {
    const c = G('AuthCredential', a.credentialId)
    biz('AUTH_MFA', !c.mfaEnabled || !!a.mfaChallengeId, `${a.id} MFA-enabled login without challenge`)
  }
  for (const t of D('RefreshToken').filter((x) => x.rotatedFromTokenId))
    biz(
      'AUTH_REFRESH_TOKENS',
      G('RefreshToken', t.rotatedFromTokenId).status === 'ROTATED' &&
        G('RefreshToken', t.rotatedFromTokenId).sessionId === t.sessionId,
      `${t.id} rotation chain broken`,
    )
  const permKey = new Map(D('Permission').map((p) => [p.id, p.key]))
  for (const cl of D('AccessTokenClaims')) {
    const c = G('AuthCredential', cl.credentialId)
    const roleIds =
      c.subjectType === 'USER'
        ? [G('User', c.subjectId).roleId]
        : [
            ...new Set(
              D('PortalAccessGrant')
                .filter((g) => g.portalAccountId === c.subjectId && g.status !== 'REVOKED')
                .map((g) => g.roleId),
            ),
          ].sort()
    const allow = new Set()
    const deny = new Set()
    for (const rp of D('RolePermission').filter((x) => roleIds.includes(x.roleId)))
      (rp.effect === 'ALLOW' ? allow : deny).add(permKey.get(rp.permissionId))
    const expected = [...allow].filter((x) => !deny.has(x)).sort()
    biz(
      'AUTH_CLAIMS',
      c.status === 'ACTIVE' &&
        cl.claims.sub === c.subjectId &&
        cl.claims.tid === c.tenantId &&
        JSON.stringify(cl.claims.roles) === JSON.stringify(roleIds) &&
        JSON.stringify(cl.permissions) === JSON.stringify(expected),
      `${cl.id} claims do not match credential / roles / permissions`,
    )
    biz(
      'AUTH_CLAIMS',
      cl.claims.exp - cl.claims.iat === 15 * 60 &&
        (cl.tokenState === 'VALID') ===
          (cl.sessionId
            ? G(cl.sessionType === 'USER_SESSION' ? 'UserSession' : 'PortalSession', cl.sessionId).status ===
              'ACTIVE'
            : false),
      `${cl.id} token state/expiry`,
    )
  }
}

// ---------- report ----------
const totalRecords = Object.values(data).reduce((a, r) => a + r.length, 0)
console.log('Mortgage & Real Estate CRM mock data - validation report')
console.log('==========================================================')
console.log(`JSON files parsed      : ${allJson.length} (${dataFiles.length} data files)`)
console.log(`Entities               : ${Object.keys(entities).length}`)
console.log(`Records                : ${totalRecords}`)
console.log(`Checks executed        : ${[...checksRun.values()].reduce((a, b) => a + b, 0)}`)
if (VERBOSE) for (const [k, v] of [...checksRun].sort()) console.log(`  ${k.padEnd(24)} ${v}`)
console.log(`Warnings               : ${warnings.length}`)
warnings.slice(0, 50).forEach((w) => console.log('  WARN ' + w))
console.log(`Errors                 : ${errors.length}`)
if (errors.length) {
  const byCheck = {}
  for (const e of errors) {
    const k = e.slice(1, e.indexOf(']'))
    byCheck[k] = (byCheck[k] || 0) + 1
  }
  console.log(
    '  by check: ' +
      Object.entries(byCheck)
        .map(([k, v]) => `${k}=${v}`)
        .join(', '),
  )
}
errors.slice(0, 200).forEach((e) => console.log('  ERROR ' + e))
if (errors.length > 200) console.log(`  ... ${errors.length - 200} more`)
console.log(errors.length ? 'RESULT: FAILED' : 'RESULT: PASSED')
process.exit(errors.length ? 1 : 0)
