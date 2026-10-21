/** Small lookups over the mock arrays: tenant scoping and id joins. */

/**
 * Rows visible to one tenant. `tenantId: null` rows are platform-level (shared catalogs, system
 * templates); pass `includePlatform` to include them.
 */
export function forTenant<T extends { tenantId: string | null }>(
  rows: readonly T[],
  tenantId: string,
  { includePlatform = false }: { includePlatform?: boolean } = {},
): T[] {
  return rows.filter((row) => row.tenantId === tenantId || (includePlatform && row.tenantId === null))
}

export function findById<T extends { id: string }>(rows: readonly T[], id: string): T | undefined {
  return rows.find((row) => row.id === id)
}

/** Map for repeated joins, e.g. `indexById(users).get(lead.primaryAgentUserId)`. */
export function indexById<T extends { id: string }>(rows: readonly T[]): Map<string, T> {
  return new Map(rows.map((row) => [row.id, row]))
}

/** Reverse foreign-key lookup, e.g. `childrenOf(loanDocuments, 'loanId', 'loan_001')`. */
export function childrenOf<T extends object, K extends keyof T & string>(
  rows: readonly T[],
  foreignKey: K,
  parentId: string,
): T[] {
  return rows.filter((row) => row[foreignKey] === parentId)
}
