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
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { money } from '@/features/team-admin/billing/billing-model'
import { planName, type Ask } from '@/features/team-admin/billing/use-change-requests'
import type { TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'

/** The window that asks for a plan, or for a module to be added or removed: what it costs, any reason it does not fit, a note. */
export function RequestDialog({
  ask,
  blockers,
  billing,
  onClose,
  onConfirm,
}: {
  ask: Ask | null
  blockers: string[]
  billing: TenantBilling
  onClose: () => void
  onConfirm: (ask: Ask, note: string) => void
}) {
  const [note, setNote] = useState('')
  const title =
    ask?.kind === 'PLAN'
      ? `Request the ${planName(ask.plan)} plan`
      : ask?.kind === 'ADDON_ADD'
        ? `Request ${ask.module.name}`
        : ask
          ? `Request removal of ${ask.module.name}`
          : ''
  return (
    <Dialog
      open={ask !== null}
      onOpenChange={(o) => {
        if (!o) {
          setNote('')
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        {ask && (
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (blockers.length > 0) return
              onConfirm(ask, note)
              setNote('')
            }}
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {ask.kind === 'PLAN'
                  ? `${money(ask.plan.priceMonthly)} a month or ${money(ask.plan.priceAnnual)} a year. The change starts when the platform confirms it, and is prorated by the platform.`
                  : ask.kind === 'ADDON_ADD'
                    ? 'The price is confirmed when the module is switched on, and added to the next invoice.'
                    : 'The module stays on until the platform confirms the removal, and the end of the paid period.'}
              </DialogDescription>
            </DialogHeader>
            {blockers.length > 0 && (
              <ul role="alert" className="text-destructive flex flex-col gap-1 text-sm">
                {blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
            <Field>
              <FieldLabel htmlFor="request-note">Note (optional)</FieldLabel>
              <Textarea
                id="request-note"
                rows={3}
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            <p className="text-muted-foreground text-xs">
              Asked by {billing.nameOf(billing.people.actorId)} for {billing.people.tenantName}.
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={blockers.length > 0}>
                Send request
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
