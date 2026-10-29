'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { CheckboxGroupField, SelectField, SwitchField, TextField } from '@/components/admin/form-fields'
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
  emptyGatewayForm,
  formToChanges,
  gatewayNameTaken,
  gatewaySchema,
  gatewayToForm,
  maskFor,
  type GatewayFormValues,
} from '@/features/super-admin/commercial/payment-gateway/gateway-form'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { GATEWAY_PROVIDERS, PAYMENT_METHODS, type Gateway } from '@/mocks/commercial/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { gatewayAdded, gatewayUpdated, selectGateways } from '@/redux/commercial/commercial-slice'

const PROVIDER_OPTIONS = GATEWAY_PROVIDERS.map((p) => ({
  value: p,
  label: p === 'STRIPE' ? 'Stripe' : p === 'CHARGEBEE' ? 'Chargebee' : 'Manual payment (Accounting)',
}))
const METHOD_OPTIONS = PAYMENT_METHODS.map((m) => ({ value: m, label: humanize(m) }))
const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'US dollar (USD)' },
  { value: 'CAD', label: 'Canadian dollar (CAD)' },
]

/** Create or edit a mock gateway configuration. No credential is entered or kept: the form only shows a placeholder. */
export function GatewayFormDialog({
  gateway,
  open,
  onOpenChange,
  stamp,
}: {
  /** The gateway to edit, or null to create one. */
  gateway: Gateway | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Makes the time and id of a change. Passed in so the page decides where they come from. */
  stamp: () => { at: string; id: string }
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{gateway ? 'Edit gateway' : 'New gateway'}</DialogTitle>
          <DialogDescription>
            A gateway is shared by both CRMs; choose below which products may use it. Changes stay in this
            browser tab and nothing is connected to a real provider.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <GatewayForm
            key={gateway?.id ?? 'new'}
            gateway={gateway}
            stamp={stamp}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function GatewayForm({
  gateway,
  stamp,
  onDone,
}: {
  gateway: Gateway | null
  stamp: () => { at: string; id: string }
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const gateways = useAppSelector(selectGateways)
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<GatewayFormValues>({
    resolver: zodResolver(gatewaySchema),
    defaultValues: gateway ? gatewayToForm(gateway) : emptyGatewayForm,
  })
  const [provider, mortgageEnabled, realtorEnabled] = useWatch({
    control,
    name: ['provider', 'mortgageEnabled', 'realtorEnabled'],
  })

  const onSubmit = (values: GatewayFormValues) => {
    if (gatewayNameTaken(gateways, values.name, gateway?.id)) {
      setError('name', { message: 'Another gateway already has this name' })
      return
    }
    const { at, id } = stamp()
    const changes = formToChanges(values, gateway ?? undefined)
    if (gateway) {
      dispatch(gatewayUpdated({ id: gateway.id, changes, at }))
      notify.success('Gateway updated', `${changes.name} was changed in this session only.`)
    } else {
      dispatch(
        gatewayAdded({
          ...changes,
          id,
          resellerId: null,
          configStatus: 'NOT_CONFIGURED',
          credentialMask: maskFor(values.provider),
          createdAt: at,
          updatedAt: at,
        }),
      )
      notify.success('Gateway added', `${changes.name} was added in this session only.`)
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <TextField control={control} name="name" label="Gateway name" autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={control} name="provider" label="Provider" options={PROVIDER_OPTIONS} />
          <TextField
            control={control}
            name="accountRef"
            label="Account reference"
            autoComplete="off"
            description="A label for the account, not a secret."
          />
        </div>
        <div className="bg-muted/50 rounded-lg border p-3 text-sm">
          <p className="font-medium">Credentials</p>
          <p className="text-muted-foreground">
            {gateway ? gateway.credentialMask : maskFor(provider)} · Credentials are never typed into or kept
            by this page. A real connection would store them on the server.
          </p>
        </div>
        <CheckboxGroupField
          control={control}
          name="methods"
          label="Payment methods"
          options={METHOD_OPTIONS}
        />
        <CheckboxGroupField
          control={control}
          name="currencies"
          label="Currencies"
          options={CURRENCY_OPTIONS}
        />
        <SwitchField control={control} name="active" label="Gateway is active" />
        <fieldset className="grid gap-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">Products</legend>
          <SwitchField control={control} name="mortgageEnabled" label="Available to the Mortgage CRM" />
          {mortgageEnabled && (
            <TextField
              control={control}
              name="mortgageDescriptor"
              label="Mortgage CRM statement descriptor"
              autoComplete="off"
            />
          )}
          <SwitchField control={control} name="realtorEnabled" label="Available to the Realtor CRM" />
          {realtorEnabled && (
            <TextField
              control={control}
              name="realtorDescriptor"
              label="Realtor CRM statement descriptor"
              autoComplete="off"
            />
          )}
          {errors.mortgageEnabled?.message && (
            <p role="alert" className="text-destructive text-sm">
              {errors.mortgageEnabled.message}
            </p>
          )}
        </fieldset>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">{gateway ? 'Save changes' : 'Add gateway'}</Button>
      </DialogFooter>
    </form>
  )
}
