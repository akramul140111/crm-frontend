import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  buildPlatformTeams,
  buildPlatformUsers,
} from '@/features/super-admin/platform-control/users-teams/directory'
import type {
  PlatformTeam,
  PlatformUser,
  TeamStatus,
  UserStatus,
} from '@/features/super-admin/platform-control/users-teams/types'

export interface DirectoryState {
  users: PlatformUser[]
  teams: PlatformTeam[]
}

/** The sample users and teams. Changes live in this store only; nothing is sent anywhere. */
export const makeInitialDirectoryState = (): DirectoryState => ({
  users: buildPlatformUsers(),
  teams: buildPlatformTeams(),
})

export type UserChanges = Partial<
  Pick<PlatformUser, 'firstName' | 'lastName' | 'email' | 'phone' | 'title' | 'roleId' | 'crms'>
>
export type TeamChanges = Partial<Pick<PlatformTeam, 'name' | 'teamType' | 'managerUserId' | 'status'>>

export const directorySlice = createSlice({
  name: 'directory',
  initialState: makeInitialDirectoryState,
  reducers: {
    userUpdated: (state, action: PayloadAction<{ id: string; changes: UserChanges }>) => {
      const user = state.users.find((u) => u.id === action.payload.id)
      if (user) Object.assign(user, action.payload.changes)
    },
    userStatusChanged: (state, action: PayloadAction<{ id: string; status: UserStatus }>) => {
      const user = state.users.find((u) => u.id === action.payload.id)
      if (user) user.status = action.payload.status
    },
    teamAdded: (state, action: PayloadAction<PlatformTeam>) => {
      state.teams.push(action.payload)
    },
    teamUpdated: (state, action: PayloadAction<{ id: string; changes: TeamChanges }>) => {
      const team = state.teams.find((t) => t.id === action.payload.id)
      if (!team) return
      Object.assign(team, action.payload.changes)
      // The manager is always a member of the team.
      if (!team.memberIds.includes(team.managerUserId)) team.memberIds.push(team.managerUserId)
    },
    teamStatusChanged: (state, action: PayloadAction<{ id: string; status: TeamStatus }>) => {
      const team = state.teams.find((t) => t.id === action.payload.id)
      if (team) team.status = action.payload.status
    },
  },
})

export const { userUpdated, userStatusChanged, teamAdded, teamUpdated, teamStatusChanged } =
  directorySlice.actions
export const directoryReducer = directorySlice.reducer

type WithDirectory = { directory: DirectoryState }
export const selectPlatformUsers = (state: WithDirectory) => state.directory.users
export const selectPlatformTeams = (state: WithDirectory) => state.directory.teams
