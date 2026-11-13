'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import {
  TEAM_TYPE_LABEL,
  fullName,
  nameTaken,
  nextId,
  nowIso,
  parentCandidates,
} from '@/features/team-admin/people/people-data'
import { TEAM_TYPES, type TeamUnit } from '@/features/team-admin/people/types'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectPeople, teamAdded, teamUpdated } from '@/redux/team-admin/people-slice'

const NO_PARENT = 'none'

const teamSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use 60 characters or fewer'),
  teamType: z.enum(TEAM_TYPES),
  parentId: z.string(),
  managerUserId: z.string().min(1, 'Choose a manager'),
})
type TeamValues = z.infer<typeof teamSchema>

/** What the form is for: a branch (an office, always at the top) or any other unit. */
export type TeamFormKind = 'team' | 'branch'

/**
 * Adds or changes a branch, or a department, team or sub-team. A branch has only a name and a manager; the other units
 * also choose their type and what they sit under. The manager is always a member of the unit.
 */
export function TeamFormDialog({
  open,
  team,
  kind = 'team',
  defaultParentId,
  onOpenChange,
  scope,
}: {
  open: boolean
  /** The unit being edited, or null to add one. */
  team: TeamUnit | null
  /** What is being added. Editing a branch is always the branch form, whatever this says. */
  kind?: TeamFormKind
  defaultParentId?: string
  onOpenChange: (open: boolean) => void
  scope: TenantPeople
}) {
  const isBranch = team ? team.teamType === 'BRANCH' : kind === 'branch'
  const noun = isBranch ? 'branch' : 'team'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{team ? `Edit ${noun}` : `Add ${noun}`}</DialogTitle>
          <DialogDescription>
            {isBranch
              ? 'A branch is an office or location at the top of your hierarchy. Teams and departments sit under it.'
              : 'Departments, teams and sub-teams make up your hierarchy.'}{' '}
            Sample data: changes stay in this browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <TeamForm
            key={team?.id ?? `new-${kind}`}
            team={team}
            isBranch={isBranch}
            defaultParentId={defaultParentId}
            scope={scope}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

/** A team added under a branch, or alone, is a team; one added under any other unit is a sub-team. */
function defaultTypeUnder(scope: TenantPeople, parentId?: string) {
  const parent = scope.teams.find((t) => t.id === parentId)
  return parent && parent.teamType !== 'BRANCH' ? 'SUB_TEAM' : 'TEAM'
}

function TeamForm({
  team,
  isBranch,
  defaultParentId,
  scope,
  onDone,
}: {
  team: TeamUnit | null
  isBranch: boolean
  defaultParentId?: string
  scope: TenantPeople
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectPeople)
  const { control, handleSubmit, setError } = useForm<TeamValues>({
    resolver: zodResolver(teamSchema),
    defaultValues: {
      name: team?.name ?? '',
      teamType: isBranch ? 'BRANCH' : (team?.teamType ?? defaultTypeUnder(scope, defaultParentId)),
      parentId: isBranch ? NO_PARENT : (team?.parentTeamId ?? defaultParentId ?? NO_PARENT),
      managerUserId: team?.managerUserId ?? '',
    },
  })

  const inCrm = scope.teams.filter((t) => t.crm === scope.crm)
  const parents = parentCandidates(inCrm, team?.id ?? null)
  const managers = scope.users.filter((u) => u.status === 'ACTIVE' || u.id === team?.managerUserId)

  const onSubmit = (values: TeamValues) => {
    if (nameTaken(inCrm, values.name, team?.id)) {
      setError('name', { message: 'Another team or branch already has this name' })
      return
    }
    const parentId = isBranch || values.parentId === NO_PARENT ? null : values.parentId
    if (values.teamType === 'SUB_TEAM' && !parentId) {
      setError('parentId', { message: 'A sub-team needs a parent unit' })
      return
    }
    if (team) {
      dispatch(
        teamUpdated({
          id: team.id,
          changes: {
            name: values.name.trim(),
            teamType: values.teamType,
            parentTeamId: parentId,
            managerUserId: values.managerUserId,
          },
        }),
      )
      notify.success(
        isBranch ? 'Branch updated' : 'Team updated',
        `${values.name.trim()} was updated in this session only.`,
      )
    } else {
      dispatch(
        teamAdded({
          id: nextId('team', everyone.teams),
          tenantId: scope.tenantId,
          name: values.name.trim(),
          teamType: values.teamType,
          parentTeamId: parentId,
          managerUserId: values.managerUserId,
          crm: scope.crm,
          status: 'ACTIVE',
          createdAt: nowIso(),
        }),
      )
      notify.success(
        isBranch ? 'Branch added' : 'Team added',
        `${values.name.trim()} was added in this session only.`,
      )
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Name" autoComplete="off" />
        {!isBranch && (
          <>
            <SelectField
              control={control}
              name="teamType"
              label="Type"
              description="A department is a function. A team works leads together. A sub-team sits inside another unit."
              options={TEAM_TYPES.filter((value) => value !== 'BRANCH').map((value) => ({
                value,
                label: TEAM_TYPE_LABEL[value],
              }))}
            />
            <SelectField
              control={control}
              name="parentId"
              label="Sits under"
              options={[
                { value: NO_PARENT, label: 'Nothing (top level)' },
                ...parents.map((p) => ({ value: p.id, label: `${p.name} (${TEAM_TYPE_LABEL[p.teamType]})` })),
              ]}
            />
          </>
        )}
        <SelectField
          control={control}
          name="managerUserId"
          label="Manager"
          description={`The manager is added to the ${isBranch ? 'branch' : 'team'} automatically.`}
          options={managers.map((u) => ({ value: u.id, label: fullName(u) }))}
          placeholder="Choose a manager"
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{team ? 'Save changes' : isBranch ? 'Add branch' : 'Add team'}</Button>
      </DialogFooter>
    </form>
  )
}
