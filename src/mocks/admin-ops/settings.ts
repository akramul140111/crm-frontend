import { platformSettings } from '@/mocks/modules/platform-administration'

export type SettingValue = boolean | number | string | number[] | { start: string; end: string }

/** One platform setting. The rows are the documented platform settings; the ones marked locked are required by the documentation. */
export interface SettingRow {
  id: string
  category: string
  key: string
  value: SettingValue
  description: string
  /** `PDF` when the features PDF requires it, `ASSUMPTION` when the sample data chose the value. */
  basis: string
  scope: string
  locked: boolean
  updatedAt: string
  updatedByUserId: string
}

/** Settings the documentation fixes: they can be looked at but not switched off. */
const LOCKED = new Set([
  'auditLog.appendOnly',
  'queries.requireTenantScope',
  'consent.mandatoryCheckBeforeOutreach',
])

export const settingRows: readonly SettingRow[] = platformSettings.map((s) => ({
  id: s.id,
  category: s.category,
  key: s.key,
  value: s.value as SettingValue,
  description: s.description,
  basis: s.basis,
  scope: s.scope,
  locked: LOCKED.has(s.key),
  updatedAt: s.updatedAt,
  updatedByUserId: s.updatedByUserId,
}))

export const AI_GUARDRAIL_KEYS = [
  'ai.guardrails.blockRateQuotes',
  'ai.guardrails.blockUnderwritingDecisions',
  'ai.guardrails.blockLegalAdvice',
] as const
