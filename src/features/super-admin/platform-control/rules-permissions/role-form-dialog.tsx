'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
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
import {
  CUSTOM_ROLE_CLASSES,
  NO_COPY,
  codeTaken,
  emptyRoleForm,
  formToRole,
  nameTaken,
  roleSchema,
  suggestCode,
  type RoleFormValues,
} from '@/features/super-admin/platform-control/rules-permissions/role-form'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { roleAdded, selectRoles } from '@/redux/platform-control/rules-permissions-slice'

const CLASS_OPTIONS = CUSTOM_ROLE_CLASSES.map((roleClass) => ({ value: roleClass, label: roleClass }))

/**
 * Adds a role. The new role is a new column of the permission matrix: it starts with no permissions, or with a
 * copy of another role's. Sample data: nothing is saved, and no real user gets the role.
 */
export function RoleFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add role</DialogTitle>
          <DialogDescription>
            The role appears in the Roles tab and as a new column in the Permission Matrix. Sample data: it
            stays in this browser tab and no real user gets it.
          </DialogDescription>
        </DialogHeader>
        {open && <RoleForm onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function RoleForm({ onDone }: { onDone: () => void }) {
  const dispatch = useAppDispatch()
  const roles = useAppSelector(selectRoles)
  const { control, handleSubmit, setError, setValue, formState } = useForm<RoleFormValues>({
    resolver: zodResolver(roleSchema),
    defaultValues: emptyRoleForm,
  })
  const name = useWatch({ control, name: 'name' })
  const codeTyped = Boolean(formState.dirtyFields.code)

  // Suggest a code from the name until the code is typed by hand.
  useEffect(() => {
    if (!codeTyped) setValue('code', suggestCode(name))
  }, [name, codeTyped, setValue])

  const copyOptions = [
    { value: NO_COPY, label: 'No permissions (start empty)' },
    ...roles.map((role) => ({ value: role.code, label: `${role.name} (${role.code})` })),
  ]

  const onSubmit = (values: RoleFormValues) => {
    let taken = false
    if (nameTaken(roles, values.name)) {
      setError('name', { message: 'Another role already has this name' })
      taken = true
    }
    if (codeTaken(roles, values.code)) {
      setError('code', { message: 'Another role already has this code' })
      taken = true
    }
    if (taken) return
    dispatch(
      roleAdded({
        role: formToRole(values),
        copyFromCode: values.copyFrom === NO_COPY ? undefined : values.copyFrom,
      }),
    )
    notify.success('Role added', `${values.name.trim()} was added in this session only.`)
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Role name" autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            control={control}
            name="code"
            label="Code"
            autoComplete="off"
            description="Short name used in the matrix."
          />
          <SelectField control={control} name="roleClass" label="Role type" options={CLASS_OPTIONS} />
        </div>
        <SelectField
          control={control}
          name="copyFrom"
          label="Start with the permissions of"
          description="A role of another type keeps only the scopes its own type may hold."
          options={copyOptions}
        />
        <TextareaField control={control} name="description" label="Description (optional)" rows={2} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Add role</Button>
      </DialogFooter>
    </form>
  )
}
