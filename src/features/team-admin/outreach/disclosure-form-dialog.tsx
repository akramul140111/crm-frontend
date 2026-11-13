'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { CheckboxGroupField, SelectField, TextField, TextareaField } from '@/components/admin/form-fields'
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
import {
  DISCLOSURE_CHANNELS,
  DISCLOSURE_STATUSES,
  disclosureSchema,
  editDisclosureDefaults,
  lockedFields,
  newDisclosureDefaults,
  usageOf,
  vaultChannelLabel,
  MAX_VALIDITY_MONTHS,
  type Disclosure,
  type DisclosureInput,
  type DisclosureValues,
} from '@/features/team-admin/outreach/disclosure-model'
import type { Disclosures } from '@/features/team-admin/outreach/use-disclosures'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { communicationNow } from '@/redux/communication/clock'

/**
 * Adds a disclosure version of the organization, or changes one it owns. A version that consent records already agreed to
 * keeps its name, text, channels and validity: those fields are shown but cannot change, and the dialog says why.
 */
export function DisclosureFormDialog(props: {
  /** The version to change, or null to add a new one. */
  version: Disclosure | null
  disclosures: Disclosures
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return props.open ? <Form key={props.version?.id ?? 'new'} {...props} /> : null
}

function Form({
  version,
  disclosures,
  open,
  onOpenChange,
}: {
  version: Disclosure | null
  disclosures: Disclosures
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const uses = version ? usageOf(version.id).total : 0
  const locked = lockedFields(uses)
  const isLocked = (field: string) => locked.includes(field as never)
  const form = useForm<DisclosureInput, unknown, DisclosureValues>({
    resolver: zodResolver(disclosureSchema),
    defaultValues: version
      ? editDisclosureDefaults(version)
      : newDisclosureDefaults(new Date(communicationNow()).toISOString().slice(0, 10)),
  })
  const submit = (values: DisclosureValues) => {
    const result = version ? disclosures.update(version, values) : disclosures.add(values)
    if (result.ok) {
      setError(null)
      onOpenChange(false)
    } else if (result.field) form.setError(result.field, { message: result.error })
    else setError(result.error)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{version ? 'Edit disclosure version' : 'Add disclosure version'}</DialogTitle>
          <DialogDescription>
            The text a contact agrees to, the channels it covers and how long that consent holds. Sample data:
            it stays in this browser tab and nothing is sent.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4"
          aria-label={version ? 'Edit disclosure version' : 'Add disclosure version'}
        >
          {locked.length > 0 && (
            <Alert>
              <AlertDescription>
                {uses} consent {uses === 1 ? 'record' : 'records'} agreed to this version, so its name, text,
                channels and validity cannot change. You can change its dates and status, which is how a
                version is retired. To change the text, add a new version.
              </AlertDescription>
            </Alert>
          )}
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="version"
                label="Version name"
                placeholder="v2026.2"
                disabled={isLocked('version')}
                autoComplete="off"
              />
              <SelectField
                control={form.control}
                name="status"
                label="Status"
                options={DISCLOSURE_STATUSES.map((s) => ({ value: s, label: humanize(s) }))}
              />
            </div>
            <TextareaField
              control={form.control}
              name="summary"
              label="What the contact agrees to"
              description="Up to 500 characters."
              rows={4}
              disabled={isLocked('summary')}
            />
            <CheckboxGroupField
              control={form.control}
              name="channels"
              label="Channels it covers"
              disabled={isLocked('channels')}
              options={DISCLOSURE_CHANNELS.map((c) => ({ value: c, label: vaultChannelLabel(c) }))}
            />
            <TextField
              control={form.control}
              name="validityMonths"
              label="Consent holds for (months)"
              inputMode="numeric"
              description={`1 to ${MAX_VALIDITY_MONTHS}.`}
              disabled={isLocked('validityMonths')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={form.control} name="effectiveFrom" label="Effective from" type="date" />
              <TextField
                control={form.control}
                name="effectiveTo"
                label="Effective to (optional)"
                type="date"
              />
            </div>
          </FieldGroup>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{version ? 'Save changes' : 'Add version'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
