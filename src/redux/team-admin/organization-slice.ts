import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { cleanDomain, profileErrors } from '@/features/team-admin/organization/organization-model'
import { tenantSettings, tenants } from '@/mocks/modules/tenant-management'

/** The part of an organization's record that its Team Admin keeps (documentation 1.2 Tier C account management). */
export interface OrgProfile {
  name: string
  primaryDomain: string
  timezone: string
  city: string
  state: string
  country: string
  updatedByUserId: string | null
  updatedAt: string | null
}

export interface AiToggles {
  drafting: boolean
  recommendations: boolean
  nurtureBot: boolean
  communicationSummarization: boolean
  aiVoice: boolean
}

export interface HitlRequired {
  smsDrafts: boolean
  emailDrafts: boolean
  voicemailScripts: boolean
}

export interface OrgPreferences {
  aiToggles: AiToggles
  hitlRequired: HitlRequired
  updatedByUserId: string | null
  updatedAt: string | null
}

export interface OrganizationState {
  profiles: Record<string, OrgProfile>
  preferences: Record<string, OrgPreferences>
}

export const makeInitialOrganizationState = (): OrganizationState => ({
  profiles: Object.fromEntries(
    tenants.map((t) => [
      t.id,
      {
        name: t.name,
        primaryDomain: t.primaryDomain,
        timezone: t.timezone,
        city: t.headquarters.city,
        state: t.headquarters.state,
        country: t.headquarters.country,
        updatedByUserId: null,
        updatedAt: null,
      },
    ]),
  ),
  preferences: Object.fromEntries(
    tenantSettings.map((s) => [
      s.tenantId,
      {
        aiToggles: { ...s.aiToggles },
        hitlRequired: { ...s.hitlRequired },
        updatedByUserId: s.updatedByUserId,
        updatedAt: s.updatedAt,
      },
    ]),
  ),
})

export interface ProfileFields {
  name: string
  primaryDomain: string
  timezone: string
  city: string
  state: string
  country: string
}

/** The domains in use by organizations other than this one. */
export const domainsTakenBy = (state: OrganizationState, tenantId: string): Set<string> =>
  new Set(
    Object.entries(state.profiles)
      .filter(([id]) => id !== tenantId)
      .map(([, p]) => p.primaryDomain.toLowerCase()),
  )

/**
 * The profile and the AI preferences of every organization. A profile change shows at once in the header and wherever the
 * organization's name is used; the AI switches and the human review rules are read by the AI draft pages. Nothing is sent
 * to a server: the changes last for this session.
 */
export const organizationSlice = createSlice({
  name: 'teamAdminOrganization',
  initialState: makeInitialOrganizationState,
  reducers: {
    /** Saves the name, domain, time zone and headquarters. The domain must be well formed and not used by another organization. */
    profileSaved: (
      state,
      a: PayloadAction<{ tenantId: string; fields: ProfileFields; byUserId: string; at: string }>,
    ) => {
      const { tenantId, fields, byUserId, at } = a.payload
      const profile = state.profiles[tenantId]
      if (!profile) return
      if (Object.keys(profileErrors(fields, domainsTakenBy(state, tenantId))).length > 0) return
      profile.name = fields.name.trim()
      profile.primaryDomain = cleanDomain(fields.primaryDomain)
      profile.timezone = fields.timezone
      profile.city = fields.city.trim()
      profile.state = fields.state.trim()
      profile.country = fields.country
      profile.updatedByUserId = byUserId
      profile.updatedAt = at
    },
    /** Saves the AI feature switches and which AI drafts a person must review first. */
    preferencesSaved: (
      state,
      a: PayloadAction<{
        tenantId: string
        aiToggles: AiToggles
        hitlRequired: HitlRequired
        byUserId: string
        at: string
      }>,
    ) => {
      const { tenantId, aiToggles, hitlRequired, byUserId, at } = a.payload
      const prefs = state.preferences[tenantId]
      if (!prefs) return
      prefs.aiToggles = { ...aiToggles }
      prefs.hitlRequired = { ...hitlRequired }
      prefs.updatedByUserId = byUserId
      prefs.updatedAt = at
    },
  },
})

export const { profileSaved, preferencesSaved } = organizationSlice.actions
export const organizationReducer = organizationSlice.reducer

type WithOrganization = { teamAdminOrganization: OrganizationState }
export const selectOrganization = (state: WithOrganization) => state.teamAdminOrganization
