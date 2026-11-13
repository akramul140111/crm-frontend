'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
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
import { nameTaken, nextId, nowIso } from '@/features/team-admin/people/people-data'
import type { RoleGrant, TeamRole } from '@/features/team-admin/people/types'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { roleAdded, roleUpdated, selectPeople } from '@/redux/team-admin/people-slice'

export const START_EMPTY = 'none'

const roleSchema = z.object({
  name: z.string().trim().min(1, 'Enter a role name').max(40, 'Use 40 characters or fewer'),
  description: z.string().trim().max(200, 'Use 200 characters or fewer'),
  copyFrom: z.string(),
})
type RoleValues = z.infer<typeof roleSchema>

/**
 * Makes a custom role, starting empty or as a copy of another role, or renames one. A copy keeps only the permissions
 * the Team Admin holds themselves: nobody can give more than they have.
 */
export function RoleFormDialog({
  open,
  onOpenChange,
  scope,
  role,
  copyFromId,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: TenantPeople
  /** The role being renamed, or null to make a new one. */
  role: TeamRole | null
  /** The role to start from, when making a new one from the "Clone" action. */
  copyFromId?: string
  onCreated?: (roleId: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{role ? 'Edit role details' : 'Create a role'}</DialogTitle>
          <DialogDescription>
            {role
              ? 'Change the name or description. Permissions are set in the matrix.'
              : 'Start empty or copy another role, then choose what it can do and how far it reaches in the matrix. Sample data: it stays in this browser tab.'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <RoleForm
            key={role?.id ?? copyFromId ?? 'new'}
            scope={scope}
            role={role}
            copyFromId={copyFromId}
            onCreated={onCreated}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RoleForm({
  scope,
  role,
  copyFromId,
  onCreated,
  onDone,
}: {
  scope: TenantPeople
  role: TeamRole | null
  copyFromId?: string
  onCreated?: (roleId: string) => void
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectPeople)
  const source = copyFromId ? scope.roles.find((r) => r.id === copyFromId) : undefined
  const { control, handleSubmit, setError } = useForm<RoleValues>({
    resolver: zodResolver(roleSchema),
    defaultValues: {
      name: role?.name ?? (source ? `${source.name} (copy)` : ''),
      description: role?.description ?? source?.description ?? '',
      copyFrom: copyFromId ?? START_EMPTY,
    },
  })

  const onSubmit = (values: RoleValues) => {
    if (nameTaken(scope.roles, values.name, role?.id)) {
      setError('name', { message: 'Another role already has this name' })
      return
    }
    if (role) {
      dispatch(
        roleUpdated({
          id: role.id,
          changes: { name: values.name.trim(), description: values.description.trim() },
        }),
      )
      notify.success('Role updated', `${values.name.trim()} was updated in this session only.`)
      onDone()
      return
    }
    const from =
      values.copyFrom === START_EMPTY ? undefined : scope.roles.find((r) => r.id === values.copyFrom)
    const id = nextId('role_custom', everyone.roles)
    const grants: RoleGrant[] = from
      ? scope.grants
          .filter((g) => g.roleId === from.id && scope.access.permissions.has(g.permissionKey))
          .map((g) => ({ ...g, roleId: id }))
      : []
    dispatch(
      roleAdded({
        role: {
          id,
          name: values.name.trim(),
          description: values.description.trim(),
          tier: 'USER',
          isPreset: false,
          tenantId: scope.tenantId,
          clonedFromRoleId: from?.id ?? null,
          verticals: from?.verticals.length ? from.verticals : scope.access.crms.slice(),
          createdAt: nowIso(),
        },
        grants,
      }),
    )
    notify.success('Role created', `${values.name.trim()} was created in this session only.`)
    onCreated?.(id)
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Role name" autoComplete="off" />
        <TextareaField control={control} name="description" label="Description (optional)" rows={2} />
        {!role && (
          <>
            <SelectField
              control={control}
              name="copyFrom"
              label="Start with the permissions of"
              description="You can only copy permissions your own role holds."
              options={[
                { value: START_EMPTY, label: 'No permissions (start empty)' },
                ...scope.roles.map((r) => ({ value: r.id, label: r.name })),
              ]}
            />
          </>
        )}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{role ? 'Save changes' : 'Create role'}</Button>
      </DialogFooter>
    </form>
  )
}
