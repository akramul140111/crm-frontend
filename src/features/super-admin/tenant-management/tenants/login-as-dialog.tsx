'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { LogInIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { SelectField, TextareaField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { crmPath } from '@/features/super-admin/navigation/paths'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import {
  MAX_REASON_LENGTH,
  MIN_REASON_LENGTH,
  loginAsTargets,
  startedSession,
} from '@/features/super-admin/tenant-management/tenants/login-as'
import type { CrmModule } from '@/lib/crm-module'
import type { Tenant } from '@/mocks/tenant-management/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectLoginAsSessions, sessionStarted } from '@/redux/platform-control/login-as-slice'

const schema = z.object({
  targetId: z.string().min(1, 'Choose who to log in as'),
  reason: z
    .string()
    .trim()
    .min(MIN_REASON_LENGTH, `Say why, in at least ${MIN_REASON_LENGTH} characters`)
    .max(MAX_REASON_LENGTH, `Use ${MAX_REASON_LENGTH} characters or fewer`),
})
type Values = z.infer<typeof schema>

/**
 * Logs a Super Admin in as a user of a tenant, to see what the tenant sees. It needs a reason, because every
 * session is audited, and it starts a Login As session that is listed on the Login As Sessions page and can be
 * ended there. In this prototype it is a record only: nobody is really signed in as the tenant.
 */
export function LoginAsDialog({
  crm,
  tenant,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  tenant: Tenant | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open && tenant !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Login as tenant</DialogTitle>
          <DialogDescription>
            Log in as a user of {tenant?.name} in the {crmOption(crm).label} to see what they see. Every
            session is recorded.
          </DialogDescription>
        </DialogHeader>
        {open && tenant && (
          <LoginAsForm key={tenant.id} crm={crm} tenant={tenant} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function LoginAsForm({ crm, tenant, onDone }: { crm: CrmModule; tenant: Tenant; onDone: () => void }) {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const adminUserId = useActingUserId()
  const sessions = useAppSelector((state) => selectLoginAsSessions(state, crm))
  const targets = loginAsTargets(tenant, crm)
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { targetId: targets.length === 1 ? targets[0].id : '', reason: '' },
  })

  const onSubmit = ({ targetId, reason }: Values) => {
    const target = targets.find((t) => t.id === targetId)
    if (!target) return
    const session = startedSession({
      crm,
      existingIds: sessions.map((s) => s.id),
      adminUserId,
      tenant,
      target,
      reason,
      at: new Date().toISOString(),
    })
    dispatch(sessionStarted({ crm, session }))
    notify.success(
      'Login As session started',
      `You are logged in as ${target.name} at ${tenant.name}. Recorded in this session only: no real sign-in happens.`,
    )
    onDone()
    router.push(crmPath(crm, '/super-admin/impersonation'))
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Login as tenant">
      <FieldGroup>
        <SelectField
          control={control}
          name="targetId"
          label="Log in as"
          placeholder="Choose a person"
          options={targets.map((t) => ({ value: t.id, label: `${t.name} (${t.roleLabel})` }))}
        />
        <TextareaField
          control={control}
          name="reason"
          label="Reason"
          description="For the audit trail, for example a support request. It is shown with the session."
        />
      </FieldGroup>
      <Alert>
        <LogInIcon aria-hidden />
        <AlertDescription>
          The session is listed in Login As Sessions, where it can be ended. Sample data: no real account is
          used.
        </AlertDescription>
      </Alert>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Login as</Button>
      </DialogFooter>
    </form>
  )
}
