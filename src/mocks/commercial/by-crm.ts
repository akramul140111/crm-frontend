import type { CrmModule } from '@/lib/crm-module'
import {
  mortgageBillingExecutions,
  mortgageBillingRules,
  realtorBillingExecutions,
  realtorBillingRules,
} from '@/mocks/commercial/billing-automation'
import { mortgageBilling, realtorBilling } from '@/mocks/commercial/billing'
import { mortgageCosts, realtorCosts } from '@/mocks/commercial/costs'
import { mortgageRiskRecords, realtorRiskRecords } from '@/mocks/commercial/credit-risk'
import { mortgageLicenses, realtorLicenses } from '@/mocks/commercial/licenses'
import { mortgagePlans, realtorPlans } from '@/mocks/commercial/plans'
import { mortgageRevenueStreams, realtorRevenueStreams } from '@/mocks/commercial/revenue-streams'
import type {
  BillingExecution,
  BillingRule,
  CostRecord,
  Invoice,
  License,
  Plan,
  RevenueStream,
  RiskRecord,
  Subscription,
  Transaction,
} from '@/mocks/commercial/types'

/** Everything the Commercial Management pages keep for one CRM product. */
export interface CrmCommercialData {
  plans: Plan[]
  subscriptions: Subscription[]
  invoices: Invoice[]
  transactions: Transaction[]
  licenses: License[]
  rules: BillingRule[]
  executions: BillingExecution[]
  risks: RiskRecord[]
  /** The sample cost lines, apart from payment processing fees, and the costs added by hand. */
  costs: CostRecord[]
}

const copy = <T extends object>(rows: readonly T[]): T[] => rows.map((row) => structuredClone(row))

/** A fresh copy of one product's data, so a store never shares an array with another store or product. */
export function initialCrmCommercialData(crm: CrmModule): CrmCommercialData {
  const billing = crm === 'mortgage' ? mortgageBilling : realtorBilling
  return {
    plans: copy(crm === 'mortgage' ? mortgagePlans : realtorPlans),
    subscriptions: copy(billing.subscriptions),
    invoices: copy(billing.invoices),
    transactions: copy(billing.transactions),
    licenses: copy(crm === 'mortgage' ? mortgageLicenses : realtorLicenses),
    rules: copy(crm === 'mortgage' ? mortgageBillingRules : realtorBillingRules),
    executions: copy(crm === 'mortgage' ? mortgageBillingExecutions : realtorBillingExecutions),
    risks: copy(crm === 'mortgage' ? mortgageRiskRecords : realtorRiskRecords),
    costs: copy(costsFor(crm)),
  }
}

/** The cost records of one product, apart from payment processing fees (those come from the transactions). */
export const costsFor = (crm: CrmModule): readonly CostRecord[] =>
  crm === 'mortgage' ? mortgageCosts : realtorCosts

/** The sample revenue entries of one product that are not subscription charges (add-ons, modules, AI credit, partner fees). */
export const revenueStreamsFor = (crm: CrmModule): readonly RevenueStream[] =>
  crm === 'mortgage' ? mortgageRevenueStreams : realtorRevenueStreams
