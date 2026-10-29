'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { PermissionRows } from '@/features/super-admin/internal-staff/permission-rows'
import {
  countAccess,
  suggestedAccess,
  type AccessMap,
  type StaffPermission,
} from '@/features/super-admin/internal-staff/permission-model'
import { DEPARTMENT_LABEL, ROLE_LEVEL_LABEL, type StaffRole } from '@/mocks/internal-staff'

const SUGGESTED = 'suggested'
const NOTHING = 'nothing'
const COPY = 'copy:'

/** The role being created: it has no id until it is saved. */
export type RoleDraft = Pick<StaffRole, 'name' | 'department' | 'level'>

/**
 * The permission setup of a new job role: a starting point (suggested for the department and level, nothing, or a copy
 * of another role), then a choice for every page of the sidebar. The role is created only when this step is saved.
 */
export function RolePermissionsDialog({
  open,
  onOpenChange,
  role,
  roles,
  permissions,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  role: RoleDraft
  roles: readonly StaffRole[]
  permissions: readonly StaffPermission[]
  onSave: (access: AccessMap) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Set up permissions for {role.name}</DialogTitle>
          <DialogDescription>
            {DEPARTMENT_LABEL[role.department]} · {ROLE_LEVEL_LABEL[role.level]}. Choose, for every page of
            the Super Admin panel, what people with this role can do. You can change it later in the
            Permissions tab. Saved in this session only; the pages do not enforce it yet.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <Body
            role={role}
            roles={roles}
            permissions={permissions}
            onCancel={() => onOpenChange(false)}
            onSave={(access) => {
              onSave(access)
              onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Body({
  role,
  roles,
  permissions,
  onCancel,
  onSave,
}: {
  role: RoleDraft
  roles: readonly StaffRole[]
  permissions: readonly StaffPermission[]
  onCancel: () => void
  onSave: (access: AccessMap) => void
}) {
  const [access, setAccess] = useState<AccessMap>(() => suggestedAccess(role))
  const counts = countAccess(access)

  const start = (choice: string) => {
    if (choice === SUGGESTED) setAccess(suggestedAccess(role))
    else if (choice === NOTHING) setAccess({})
    else if (choice.startsWith(COPY))
      setAccess(permissions.find((p) => p.id === choice.slice(COPY.length))?.access ?? {})
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="permission-start" className="text-sm">
          Start from
        </label>
        <NativeSelect id="permission-start" value="" onChange={(e) => start(e.target.value)}>
          <NativeSelectOption value="" disabled>
            Choose a starting point...
          </NativeSelectOption>
          <NativeSelectOption value={SUGGESTED}>
            Suggested for {DEPARTMENT_LABEL[role.department]} {ROLE_LEVEL_LABEL[role.level].toLowerCase()}
          </NativeSelectOption>
          <NativeSelectOption value={NOTHING}>No access to anything</NativeSelectOption>
          {roles.map((r) => (
            <NativeSelectOption key={r.id} value={`${COPY}${r.id}`}>
              Copy of {r.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <p className="text-muted-foreground text-sm">
          Starts from the suggested access. Choosing a starting point replaces the choices below.
        </p>
      </div>
      <p className="text-sm" data-testid="permission-summary">
        Full access to {counts.manage} pages, read only on {counts.view}, partial on {counts.partial}, no
        access to {counts.none}.
      </p>
      <PermissionRows access={access} onChange={(next) => setAccess(next)} />
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={() => onSave(access)}>Create role</Button>
      </DialogFooter>
    </>
  )
}
