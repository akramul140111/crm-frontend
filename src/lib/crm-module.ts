/** The two CRM products a Super Admin can switch between (features PDF, 1.2 Tier A). */
export const CRM_MODULES = ['mortgage', 'realtor'] as const
export type CrmModule = (typeof CRM_MODULES)[number]

export const isCrmModule = (value: unknown): value is CrmModule => CRM_MODULES.some((m) => m === value)
