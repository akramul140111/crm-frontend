import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { CrmModule } from '@/lib/crm-module'
import { initialCrmCommercialData, type CrmCommercialData } from '@/mocks/commercial/by-crm'
import { GATEWAY_IDS, initialGateways } from '@/mocks/commercial/gateways'
import { nextRunAfter } from '@/mocks/commercial/schedule'
import type {
  BillingRule,
  CostRecord,
  Gateway,
  Invoice,
  License,
  LicenseStatus,
  Plan,
  RiskRecord,
  RuleStatus,
  Transaction,
} from '@/mocks/commercial/types'

/**
 * Sample data of the Commercial Management pages. Product-specific records live under `byCrm`, and every
 * action that changes one names the CRM, so a change can only reach that product. Payment gateways are
 * common to both products and live at the top. Everything is in memory for the tab: nothing is sent to a
 * payment provider or saved to a server.
 */
export interface CommercialState {
  gateways: Gateway[]
  byCrm: Record<CrmModule, CrmCommercialData>
}

export const makeInitialCommercialState = (): CommercialState => ({
  gateways: structuredClone(initialGateways),
  byCrm: { mortgage: initialCrmCommercialData('mortgage'), realtor: initialCrmCommercialData('realtor') },
})

interface Stamp {
  at: string
}
interface Actor extends Stamp {
  actorUserId: string
}

export type GatewayChanges = Partial<Omit<Gateway, 'id' | 'createdAt' | 'updatedAt'>>
export type PlanChanges = Partial<Omit<Plan, 'id' | 'crm' | 'createdAt' | 'updatedAt'>>
export type InvoiceChanges = Partial<
  Pick<
    Invoice,
    | 'tenantId'
    | 'subscriptionId'
    | 'planId'
    | 'lines'
    | 'discount'
    | 'tax'
    | 'dueAt'
    | 'note'
    | 'periodStart'
    | 'periodEnd'
  >
>
export type LicenseChanges = Partial<
  Pick<License, 'name' | 'tenantId' | 'planId' | 'scope' | 'expiresAt' | 'seatsPurchased' | 'subscriptionId'>
>
export type RuleChanges = Partial<
  Pick<BillingRule, 'name' | 'type' | 'frequency' | 'planId' | 'trigger' | 'runHourUtc'>
>

const round2 = (value: number) => Math.round(value * 100) / 100
const pad = (value: number, width: number) => String(value).padStart(width, '0')

/** The totals of an invoice from its lines, discount and tax. */
export function invoiceTotals(lines: Invoice['lines'], discount: number, tax: number) {
  const subtotal = round2(lines.reduce((sum, line) => sum + line.amount, 0))
  return { subtotal, total: round2(subtotal - discount + tax) }
}

export const commercialSlice = createSlice({
  name: 'commercial',
  initialState: makeInitialCommercialState,
  reducers: {
    // ---- Gateways (common) ----
    gatewayAdded: (state, action: PayloadAction<Gateway>) => {
      state.gateways.push(action.payload)
    },
    gatewayUpdated: (state, action: PayloadAction<{ id: string; changes: GatewayChanges } & Stamp>) => {
      const gateway = state.gateways.find((g) => g.id === action.payload.id)
      if (gateway) Object.assign(gateway, action.payload.changes, { updatedAt: action.payload.at })
    },
    gatewayStatusChanged: (
      state,
      action: PayloadAction<{ id: string; status: Gateway['status'] } & Stamp>,
    ) => {
      const gateway = state.gateways.find((g) => g.id === action.payload.id)
      if (gateway) Object.assign(gateway, { status: action.payload.status, updatedAt: action.payload.at })
    },

    // ---- Costs ----
    costAdded: (state, action: PayloadAction<CostRecord>) => {
      state.byCrm[action.payload.crm].costs.push(action.payload)
    },

    // ---- Plans ----
    planAdded: (state, action: PayloadAction<Plan>) => {
      state.byCrm[action.payload.crm].plans.push(action.payload)
    },
    planUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: PlanChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const plan = state.byCrm[crm].plans.find((p) => p.id === id)
      if (plan) Object.assign(plan, changes, { updatedAt: at })
    },
    planStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: Plan['status'] } & Stamp>,
    ) => {
      const { crm, id, status, at } = action.payload
      const plan = state.byCrm[crm].plans.find((p) => p.id === id)
      if (plan) Object.assign(plan, { status, updatedAt: at })
    },

    // ---- Invoices ----
    invoiceAdded: (state, action: PayloadAction<Invoice>) => {
      state.byCrm[action.payload.crm].invoices.push(action.payload)
    },
    /** Edits a draft invoice. An invoice that was issued cannot be edited. */
    invoiceUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: InvoiceChanges } & Stamp>,
    ) => {
      const { crm, id, changes, at } = action.payload
      const invoice = state.byCrm[crm].invoices.find((i) => i.id === id)
      if (!invoice || invoice.status !== 'DRAFT') return
      Object.assign(invoice, changes, { updatedAt: at })
      const totals = invoiceTotals(invoice.lines, invoice.discount, invoice.tax)
      invoice.subtotal = totals.subtotal
      invoice.total = totals.total
      invoice.amountDue = totals.total
    },
    invoiceIssued: (state, action: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at } = action.payload
      const invoice = state.byCrm[crm].invoices.find((i) => i.id === id)
      if (!invoice || invoice.status !== 'DRAFT') return
      Object.assign(invoice, { status: 'PENDING', issuedAt: at, updatedAt: at })
    },
    /**
     * Records that an invoice was paid, as a simulation: it adds a manual payment transaction to the same
     * product's ledger, so the invoice, the Transaction Ledger and the Revenue Overview agree. Nothing is charged.
     */
    invoiceMarkedPaid: (state, action: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at } = action.payload
      const data = state.byCrm[crm]
      const invoice = data.invoices.find((i) => i.id === id)
      if (!invoice || !['PENDING', 'OVERDUE', 'PARTIALLY_PAID'].includes(invoice.status)) return
      const amount = invoice.amountDue
      const transaction: Transaction = {
        id: `txn_${crm[0]}_${pad(data.transactions.length + 1, 4)}`,
        crm,
        reference: `pay_mock_${crm[0]}${pad(data.transactions.length + 1, 4)}`,
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        subscriptionId: invoice.subscriptionId,
        planId: invoice.planId,
        gatewayId: GATEWAY_IDS.manual,
        type: 'CHARGE',
        status: 'SUCCEEDED',
        amount,
        direction: 1,
        currency: invoice.currency,
        fee: 0,
        method: 'WIRE',
        methodLabel: 'Manual payment recorded by Accounting (mock)',
        occurredAt: at,
        refundOfId: null,
        failureReason: null,
        note: 'Marked as paid in this session (simulation).',
      }
      data.transactions.push(transaction)
      Object.assign(invoice, {
        status: 'PAID',
        amountPaid: round2(invoice.amountPaid + amount),
        amountDue: 0,
        paidAt: at,
        updatedAt: at,
      })
    },

    // ---- Licenses ----
    licenseAdded: (state, action: PayloadAction<License>) => {
      state.byCrm[action.payload.crm].licenses.push(action.payload)
    },
    /**
     * Edits a license. Setting a new expiry in the future on an expired license renews it: it becomes active
     * again, and the history says so.
     */
    licenseUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: LicenseChanges; now: number } & Stamp>,
    ) => {
      const { crm, id, changes, at, now } = action.payload
      const license = state.byCrm[crm].licenses.find((l) => l.id === id)
      if (!license) return
      const seatsChanged =
        changes.seatsPurchased !== undefined && changes.seatsPurchased !== license.seatsPurchased
      const renewed =
        license.status === 'EXPIRED' && changes.expiresAt !== undefined && Date.parse(changes.expiresAt) > now
      Object.assign(license, changes, { updatedAt: at })
      if (renewed) license.status = 'ACTIVE'
      license.history.push({
        id: `${license.id}_ev_${license.history.length + 1}`,
        at,
        type: renewed ? 'RENEWED' : seatsChanged ? 'SEATS_CHANGED' : 'EDITED',
        note: renewed
          ? 'License renewed with a new expiry date.'
          : seatsChanged
            ? `Seats set to ${license.seatsPurchased}.`
            : 'License details were edited.',
      })
    },
    licenseStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: LicenseStatus; note: string } & Stamp>,
    ) => {
      const { crm, id, status, note, at } = action.payload
      const license = state.byCrm[crm].licenses.find((l) => l.id === id)
      if (!license) return
      license.status = status
      license.updatedAt = at
      license.history.push({
        id: `${license.id}_ev_${license.history.length + 1}`,
        at,
        type: status === 'SUSPENDED' ? 'SUSPENDED' : status === 'ACTIVE' ? 'REACTIVATED' : 'EXPIRED',
        note,
      })
    },

    // ---- Billing automation ----
    billingRuleAdded: (state, action: PayloadAction<BillingRule>) => {
      state.byCrm[action.payload.crm].rules.push(action.payload)
    },
    billingRuleUpdated: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; changes: RuleChanges } & Stamp & { now: number }>,
    ) => {
      const { crm, id, changes, at, now } = action.payload
      const rule = state.byCrm[crm].rules.find((r) => r.id === id)
      if (!rule) return
      Object.assign(rule, changes, { updatedAt: at })
      rule.nextRunAt = rule.status === 'ACTIVE' ? nextRunAfter(rule, now) : null
    },
    billingRuleStatusChanged: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; status: RuleStatus; now: number } & Stamp>,
    ) => {
      const { crm, id, status, at, now } = action.payload
      const rule = state.byCrm[crm].rules.find((r) => r.id === id)
      if (!rule) return
      rule.status = status
      rule.updatedAt = at
      rule.nextRunAt = status === 'ACTIVE' ? nextRunAfter(rule, now) : null
    },
    /** A "Run now" that only simulates: it adds a manual entry to the execution history and nothing else. */
    billingRuleRunNow: (state, action: PayloadAction<{ crm: CrmModule; id: string } & Stamp>) => {
      const { crm, id, at } = action.payload
      const data = state.byCrm[crm]
      const rule = data.rules.find((r) => r.id === id)
      if (!rule) return
      data.executions.push({
        id: `exec_${crm[0]}_${pad(data.executions.length + 1, 3)}`,
        crm,
        ruleId: id,
        startedAt: at,
        durationSeconds: 3,
        status: 'SUCCEEDED',
        trigger: 'MANUAL',
        itemsProcessed: 0,
        itemsFailed: 0,
        message: 'Simulated run from the Super Admin. No invoice was created and no payment was taken.',
      })
      rule.lastRunAt = at
      rule.lastStatus = 'SUCCEEDED'
    },

    // ---- Credit risk ----
    riskAssigned: (
      state,
      action: PayloadAction<{ crm: CrmModule; id: string; reviewerUserId: string } & Actor>,
    ) => {
      const { crm, id, reviewerUserId, at, actorUserId } = action.payload
      const record = state.byCrm[crm].risks.find((r) => r.id === id)
      if (!record) return
      record.reviewerUserId = reviewerUserId
      if (record.reviewStatus === 'OPEN') record.reviewStatus = 'IN_REVIEW'
      record.updatedAt = at
      record.history.push(riskEvent(record, at, actorUserId, 'ASSIGNED', 'Reviewer assigned.'))
    },
    riskNoteAdded: (state, action: PayloadAction<{ crm: CrmModule; id: string; note: string } & Actor>) => {
      const { crm, id, note, at, actorUserId } = action.payload
      const record = state.byCrm[crm].risks.find((r) => r.id === id)
      if (!record) return
      record.updatedAt = at
      record.history.push(riskEvent(record, at, actorUserId, 'NOTE', note))
    },
    riskEscalated: (state, action: PayloadAction<{ crm: CrmModule; id: string; note: string } & Actor>) => {
      const { crm, id, note, at, actorUserId } = action.payload
      const record = state.byCrm[crm].risks.find((r) => r.id === id)
      if (!record) return
      record.reviewStatus = 'ESCALATED'
      record.updatedAt = at
      record.history.push(riskEvent(record, at, actorUserId, 'ESCALATED', note))
    },
    riskReviewed: (state, action: PayloadAction<{ crm: CrmModule; id: string; note: string } & Actor>) => {
      const { crm, id, note, at, actorUserId } = action.payload
      const record = state.byCrm[crm].risks.find((r) => r.id === id)
      if (!record) return
      record.reviewStatus = 'REVIEWED'
      record.updatedAt = at
      record.history.push(riskEvent(record, at, actorUserId, 'REVIEWED', note))
    },
    riskReopened: (state, action: PayloadAction<{ crm: CrmModule; id: string } & Actor>) => {
      const { crm, id, at, actorUserId } = action.payload
      const record = state.byCrm[crm].risks.find((r) => r.id === id)
      if (!record) return
      record.reviewStatus = record.reviewerUserId ? 'IN_REVIEW' : 'OPEN'
      record.updatedAt = at
      record.history.push(riskEvent(record, at, actorUserId, 'REOPENED', 'Reopened for review.'))
    },
  },
})

function riskEvent(
  record: RiskRecord,
  at: string,
  actorUserId: string,
  type: RiskRecord['history'][number]['type'],
  note: string,
) {
  return { id: `${record.id}_ev_${record.history.length}`, at, actorUserId, type, note }
}

export const {
  gatewayAdded,
  gatewayUpdated,
  gatewayStatusChanged,
  costAdded,
  planAdded,
  planUpdated,
  planStatusChanged,
  invoiceAdded,
  invoiceUpdated,
  invoiceIssued,
  invoiceMarkedPaid,
  licenseAdded,
  licenseUpdated,
  licenseStatusChanged,
  billingRuleAdded,
  billingRuleUpdated,
  billingRuleStatusChanged,
  billingRuleRunNow,
  riskAssigned,
  riskNoteAdded,
  riskEscalated,
  riskReviewed,
  riskReopened,
} = commercialSlice.actions
export const commercialReducer = commercialSlice.reducer

type WithCommercial = { commercial: CommercialState }
export const selectGateways = (state: WithCommercial) => state.commercial.gateways
export const selectCosts = (state: WithCommercial, crm: CrmModule) => state.commercial.byCrm[crm].costs
export const selectPlans = (state: WithCommercial, crm: CrmModule) => state.commercial.byCrm[crm].plans
export const selectSubscriptions = (state: WithCommercial, crm: CrmModule) =>
  state.commercial.byCrm[crm].subscriptions
export const selectInvoices = (state: WithCommercial, crm: CrmModule) => state.commercial.byCrm[crm].invoices
export const selectTransactions = (state: WithCommercial, crm: CrmModule) =>
  state.commercial.byCrm[crm].transactions
export const selectLicenses = (state: WithCommercial, crm: CrmModule) => state.commercial.byCrm[crm].licenses
export const selectBillingRules = (state: WithCommercial, crm: CrmModule) => state.commercial.byCrm[crm].rules
export const selectBillingExecutions = (state: WithCommercial, crm: CrmModule) =>
  state.commercial.byCrm[crm].executions
export const selectRiskRecords = (state: WithCommercial, crm: CrmModule) => state.commercial.byCrm[crm].risks
