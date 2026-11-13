'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { TextField } from '@/components/admin/form-fields'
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
import type { Connection } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { connectionSaved } from '@/redux/team-admin/leads-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'

const schema = z.object({
  accountName: z.string().trim().min(1, 'Enter the account name').max(80, 'Use 80 characters or fewer'),
  apiKey: z.string(),
})
type Values = z.infer<typeof schema>

/**
 * Connects an organization to the service behind a source, or connects it again after it stopped working. A service that
 * connects by API asks for a key; the others ask only for the account. The key is never kept: only its last four
 * characters and a reference to where it would be stored. The change is written in the audit log.
 */
export function SourceConnectDialog({
  open,
  onOpenChange,
  scope,
  integration,
  connection,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: TenantLeads
  integration: { id: string; name: string; phase1Mode: string }
  /** The connection being connected again, or null for a first connection. */
  connection: Connection | null
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {connection ? 'Reconnect' : 'Connect'} {integration.name}
          </DialogTitle>
          <DialogDescription>
            {integration.phase1Mode === 'API'
              ? 'Enter the account and the API key from the provider. Only the last four characters of the key are kept.'
              : 'Enter the account the leads come from.'}{' '}
            Sample data: nothing is sent to the provider, and the change stays in this browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <ConnectForm
            scope={scope}
            integration={integration}
            connection={connection}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ConnectForm({
  scope,
  integration,
  connection,
  onDone,
}: {
  scope: TenantLeads
  integration: { id: string; name: string; phase1Mode: string }
  connection: Connection | null
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const needsKey = integration.phase1Mode === 'API'
  const { control, handleSubmit, setError } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { accountName: String(connection?.settings.accountName ?? ''), apiKey: '' },
  })

  const onSubmit = (v: Values) => {
    const key = v.apiKey.trim()
    if (needsKey && key.length < 8)
      return setError('apiKey', { message: 'Enter the API key (at least 8 characters)' })
    dispatch(
      connectionSaved({
        tenantId: people.tenantId,
        integrationId: integration.id,
        accountName: v.accountName,
        key: needsKey ? key : null,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    dispatch(
      auditLogged({
        tenantId: people.tenantId,
        action: connection ? 'INTEGRATION_RECONNECTED' : 'INTEGRATION_CONNECTED',
        category: 'CONFIGURATION',
        entityType: 'INTEGRATION_CONFIGURATION',
        entityId: connection?.id ?? integration.id,
        changes: [{ field: 'status', oldValue: connection?.status ?? null, newValue: 'CONNECTED' }],
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      connection ? 'Reconnected' : 'Connected',
      `${integration.name} is connected in this session only.`,
    )
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="accountName" label="Account name" autoComplete="off" />
        {needsKey && (
          <TextField
            control={control}
            name="apiKey"
            label="API key"
            type="password"
            autoComplete="off"
            description="Not kept. Only the last four characters are shown afterwards."
          />
        )}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{connection ? 'Reconnect' : 'Connect'}</Button>
      </DialogFooter>
    </form>
  )
}
