/** One headline group on the Overview page: how many of a kind are switched on, and how many are off. */
export interface EcosystemModuleCount {
  id: 'add-ons' | 'optional-modules' | 'team-admins' | 'white-label-admins'
  label: string
  active: number
  inactive: number
}

/** Add-on modules, optional modules, Team Admin accounts and White Label Admin accounts. */
export const ecosystemModuleCounts: EcosystemModuleCount[] = [
  { id: 'add-ons', label: 'Add-ons Module', active: 2, inactive: 3 },
  { id: 'optional-modules', label: 'Optional Module', active: 3, inactive: 3 },
  { id: 'team-admins', label: 'Team Admin', active: 21, inactive: 3 },
  { id: 'white-label-admins', label: 'White Label Admin', active: 21, inactive: 3 },
]

export const moduleTotal = (item: EcosystemModuleCount) => item.active + item.inactive
