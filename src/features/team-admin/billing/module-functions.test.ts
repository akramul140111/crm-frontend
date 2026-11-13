import { describe, expect, it } from 'vitest'
import { MODULE_GUIDES, guideOf } from '@/features/team-admin/billing/module-functions'
import { moduleRows } from '@/mocks/admin-ops/modules'
import { modules } from '@/mocks/modules/platform-administration'
import { TEAM_ADMIN_NAV } from '@/features/team-admin/navigation/nav-config'

describe('what each module gives', () => {
  it('has a guide for every module of the catalogue, and none for a module that does not exist', () => {
    expect(Object.keys(MODULE_GUIDES).sort()).toEqual(modules.map((m) => m.id).sort())
  })

  it('names at least one function for each module, each with a sentence', () => {
    for (const m of modules) {
      const { functions } = guideOf(m.id)
      expect(functions.length, m.id).toBeGreaterThan(0)
      for (const f of functions) {
        expect(f.name.trim(), m.id).not.toBe('')
        expect(f.detail.trim().endsWith('.'), `${m.id}: ${f.name}`).toBe(true)
      }
      expect(new Set(functions.map((f) => f.name)).size, m.id).toBe(functions.length)
    }
  })

  it('only links pages that exist in the Team Admin navigation', () => {
    const hrefs = new Set(TEAM_ADMIN_NAV.flatMap((g) => g.items.map((i) => i.href)))
    for (const [id, guide] of Object.entries(MODULE_GUIDES))
      for (const p of guide.pages) expect(hrefs.has(p.href), `${id}: ${p.href}`).toBe(true)
  })

  it('has a line saying what each module is', () => {
    for (const row of moduleRows) expect(row.description.length, row.id).toBeGreaterThan(row.name.length)
  })

  it('gives an empty guide to a module it does not know', () => {
    expect(guideOf('module_nope')).toEqual({ functions: [], pages: [] })
  })
})
