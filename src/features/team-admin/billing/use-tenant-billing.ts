'use client'

import { useCallback, useMemo } from 'react'
import { useStore } from 'react-redux'
import { currentSubscription } from '@/features/team-admin/billing/billing-model'
import {
  buildSeats,
  fullName,
  seatSummaries,
  type SeatSummary,
} from '@/features/team-admin/people/people-data'
import { useTenantPeople, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { communicationNow, communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  selectBillingState,
  type BillingState,
  type InvoiceItemRecord,
  type InvoiceRecord,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentRequestRecord,
  type SubscriptionRecord,
  type WalletRecord,
} from '@/redux/team-admin/billing-slice'
import { auditLogged, type AuditChange } from '@/redux/team-admin/reports-slice'
import { creditPackages, usageRecords, type WalletLedgerEntry } from '@/mocks/modules/financial-governance'
import { moduleRows as catalogue } from '@/mocks/admin-ops/modules'
import { modules } from '@/mocks/modules/platform-administration'
import { subscriptionPlans, tenantModuleActivations, tenants } from '@/mocks/modules/tenant-management'
import { resellers } from '@/mocks/modules/white-label-reseller'
import type { SubscriptionAddon } from '@/mocks/modules/billing-finance'
import type { SubscriptionPlan } from '@/mocks/modules/tenant-management'

/** A platform module as an organization sees it: whether it is on, how it was got and what it costs. */
export interface ModuleRow {
  id: string
  name: string
  category: string
  /** ACTIVE, TRIAL, READ_ONLY, SUSPENDED, or OFF when the organization does not have it. */
  status: string
  /** PLAN, ADD_ON, or null when it is off. */
  source: string | null
  usageCap: { unit: string; value: number } | null
  priceMonthly: number
  note: string | null
  /** What the module is, in a line (the global module catalogue). */
  description: string
  /** Whether the plan in force includes the module. */
  inPlan: boolean
  /** The monthly cap the platform sets for the module when it sets none for this organization. */
  defaultCap: { unit: string; value: number } | null
  /** The platform's own status of the module: ACTIVE, TRIAL and so on. */
  platformStatus: string
  /** Where the documents describe it. */
  reference: string
}

export interface TenantBilling {
  people: TenantPeople
  today: string
  now: number
  state: BillingState
  /** The subscription in force, or null when the organization has none. */
  sub: SubscriptionRecord | null
  /** The earlier subscriptions, newest first. */
  history: SubscriptionRecord[]
  plan: SubscriptionPlan | null
  /** Every plan the organization could move to, its own partner's packages included. */
  plans: SubscriptionPlan[]
  verticals: string[]
  resellerName: string | null
  addons: SubscriptionAddon[]
  invoices: InvoiceRecord[]
  itemsOf: (invoiceId: string) => InvoiceItemRecord[]
  payments: PaymentRecord[]
  requests: PaymentRequestRecord[]
  wallets: WalletRecord[]
  ledger: WalletLedgerEntry[]
  usage: typeof usageRecords
  methods: PaymentMethod[]
  defaultMethod: PaymentMethod | null
  changes: BillingState['changes']
  adjustments: BillingState['adjustments']
  anomalies: BillingState['anomalies']
  seats: SeatSummary[]
  /** Seats bought on this page since the sample began, by CRM. */
  extraSeats: number
  moduleRows: ModuleRow[]
  packages: typeof creditPackages
  nameOf: (userId: string | null | undefined) => string
}

/** The billing of the signed-in organization, or null while the session loads or when the user has no CRM. */
export function useTenantBilling(): TenantBilling | null {
  const people = useTenantPeople()
  const state = useAppSelector(selectBillingState)
  const now = communicationNow()
  const minute = Math.floor(now / 60_000)

  return useMemo(() => {
    if (!people) return null
    const tenantId = people.tenantId
    const tenant = tenants.find((t) => t.id === tenantId)
    const verticals = [...(tenant?.verticals ?? [])]
    const mine = state.subscriptions.filter((s) => s.tenantId === tenantId)
    const sub = currentSubscription(mine)
    const history = mine
      .filter((s) => s.id !== sub?.id)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    const plan = subscriptionPlans.find((p) => p.id === sub?.planId) ?? null
    const reseller = resellers.find((r) => r.id === (sub?.resellerId ?? tenant?.resellerId))
    const addons = state.addons.filter((a) => sub && a.subscriptionId === sub.id)
    const activations = tenantModuleActivations.filter((a) => a.tenantId === tenantId)
    const baseline = buildSeats().filter((p) => p.tenantId === tenantId)
    const extraSeats = people.seats.reduce((n, pool) => {
      const base = baseline.find((b) => b.licenseType === pool.licenseType)?.purchased ?? pool.purchased
      return n + Math.max(0, pool.purchased - base)
    }, 0)
    const methods = state.methods.filter((m) => m.tenantId === tenantId)
    const items = state.items.filter((i) => i.tenantId === tenantId)

    const moduleRows: ModuleRow[] = modules
      .filter((m) => verticals.some((v) => m.verticals.includes(v)))
      .map((m) => {
        const activation = activations.find((a) => a.moduleId === m.id)
        const addon = addons.find((a) => a.moduleId === m.id && a.status !== 'ENDED')
        return {
          id: m.id,
          name: m.name,
          category: m.category,
          status: activation?.status ?? 'OFF',
          source: activation?.source ?? null,
          usageCap: (activation?.usageCap ?? null) as ModuleRow['usageCap'],
          priceMonthly: addon?.priceMonthly ?? 0,
          note: m.globalStatus === 'ACTIVE' ? null : `Platform status: ${m.globalStatus.toLowerCase()}`,
          description: catalogue.find((c) => c.id === m.id)?.description ?? m.name,
          inPlan: plan?.includedModuleIds.includes(m.id) ?? false,
          defaultCap: (m.defaultUsageCap ?? null) as ModuleRow['defaultCap'],
          platformStatus: m.globalStatus,
          reference: m.pdfReference,
        }
      })
    const plans = subscriptionPlans.filter(
      (p) => !p.resellerId || p.resellerId === (sub?.resellerId ?? tenant?.resellerId ?? null),
    )

    return {
      people,
      today: new Date(now).toISOString().slice(0, 10),
      now,
      state,
      sub,
      history,
      plan,
      plans,
      verticals,
      resellerName: reseller?.name ?? null,
      addons,
      invoices: state.invoices
        .filter((i) => i.tenantId === tenantId)
        .sort(
          (a, b) =>
            Date.parse(b.issuedAt) - Date.parse(a.issuedAt) || b.invoiceNumber.localeCompare(a.invoiceNumber),
        ),
      itemsOf: (invoiceId: string) => items.filter((i) => i.invoiceId === invoiceId),
      payments: state.payments
        .filter((p) => p.tenantId === tenantId)
        .sort((a, b) => Date.parse(b.processedAt) - Date.parse(a.processedAt) || b.id.localeCompare(a.id)),
      requests: state.requests
        .filter((r) => r.tenantId === tenantId)
        .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)),
      wallets: state.wallets.filter((w) => w.tenantId === tenantId),
      ledger: state.ledger
        .filter((l) => l.tenantId === tenantId)
        .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id.localeCompare(a.id)),
      usage: usageRecords.filter((u) => u.tenantId === tenantId),
      methods,
      defaultMethod: methods.find((m) => m.isDefault) ?? methods[0] ?? null,
      changes: state.changes
        .filter((c) => c.tenantId === tenantId)
        .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt)),
      adjustments: state.adjustments.filter((a) => a.tenantId === tenantId),
      anomalies: state.anomalies.filter((a) => a.tenantId === tenantId),
      seats: seatSummaries(people.seats, people.users, tenantId),
      extraSeats,
      moduleRows,
      packages: creditPackages,
      nameOf: (userId: string | null | undefined) => {
        const user = people.users.find((u) => u.id === userId)
        return user ? fullName(user) : userId ? 'Platform staff' : 'Automatic'
      },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "today" is read at the minute the data was rebuilt
  }, [people, state, minute])
}

export interface AuditNote {
  action: string
  entityType: string
  entityId: string
  changes: AuditChange[]
}

/**
 * Runs a billing action and, when it changed something, writes it in the audit log (documentation 1.6: billing and
 * financial actions are audited). `run` returns whether anything changed, so the page can say what happened; the note can
 * depend on the state after the action, for a payment that may have been declined. `read` gives the billing state now.
 */
export function useBillingActions(people: TenantPeople) {
  const dispatch = useAppDispatch()
  const store = useStore()
  const read = useCallback(
    () => (store.getState() as { teamAdminBilling: BillingState }).teamAdminBilling,
    [store],
  )
  const run = useCallback(
    (
      action: Parameters<typeof dispatch>[0],
      note: AuditNote | ((after: BillingState) => AuditNote),
    ): boolean => {
      const before = read()
      dispatch(action)
      const after = read()
      if (after === before) return false
      const n = typeof note === 'function' ? note(after) : note
      dispatch(
        auditLogged({
          tenantId: people.tenantId,
          action: n.action,
          category: 'FINANCIAL',
          entityType: n.entityType,
          entityId: n.entityId,
          changes: n.changes,
          byUserId: people.actorId,
          at: communicationNowIso(),
        }),
      )
      return true
    },
    [dispatch, read, people.tenantId, people.actorId],
  )
  return { run, read }
}
