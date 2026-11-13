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
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { money, seatRequestProblem } from '@/features/team-admin/billing/billing-model'
import { LICENSE_LABEL, planName, type License } from '@/features/team-admin/billing/use-change-requests'
import type { TenantBilling } from '@/features/team-admin/billing/use-tenant-billing'

/**
 * The window that asks for extra seats for one CRM. It asks for the seats that are missing, not for a new total: a CRM
 * with 16 seats that needs 2 more asks for 2. The seats do not change here; they change when the platform confirms.
 */
export function SeatRequestDialog({
  license,
  billing,
  onClose,
  onSend,
}: {
  license: License | null
  billing: TenantBilling
  onClose: () => void
  onSend: (license: License, extra: number, note: string) => boolean
}) {
  return (
    <Dialog open={license !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {license && (
          <SeatRequestForm
            key={license}
            license={license}
            billing={billing}
            onClose={onClose}
            onSend={onSend}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function SeatRequestForm({
  license,
  billing,
  onClose,
  onSend,
}: {
  license: License
  billing: TenantBilling
  onClose: () => void
  onSend: (license: License, extra: number, note: string) => boolean
}) {
  const summary = billing.seats.find((s) => s.licenseType === license)!
  const plan = billing.plan
  const [value, setValue] = useState('1')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const extra = Number(value)
  const maxUsers = plan?.maxUsers ?? null
  const problem =
    value.trim() === ''
      ? 'Enter a whole number of extra seats.'
      : seatRequestProblem({
          extra,
          purchased: summary.purchased,
          maxUsers,
          planName: plan ? planName(plan) : 'current',
        })
  const room = maxUsers === null ? null : Math.max(0, maxUsers - summary.purchased)
  const valid = problem === null
  const price = plan?.pricePerExtraSeatMonthly ?? 0
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!valid) return
        onSend(license, extra, note.trim())
      }}
    >
      <DialogHeader>
        <DialogTitle>Request {LICENSE_LABEL[license]} seats</DialogTitle>
        <DialogDescription>
          You have {summary.purchased} seats and {summary.used} are in use. Ask only for the seats you are
          missing.
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={tried && !valid ? true : undefined}>
        <FieldLabel htmlFor="seat-extra">Extra seats</FieldLabel>
        <Input
          id="seat-extra"
          inputMode="numeric"
          value={value}
          aria-invalid={tried && !valid ? true : undefined}
          onChange={(e) => setValue(e.target.value)}
        />
        {room !== null && !(tried && !valid) && (
          <FieldDescription>
            {room > 0
              ? `Up to ${room} more ${room === 1 ? 'seat' : 'seats'} fit the ${plan ? planName(plan) : ''} plan.`
              : 'The plan’s limit on users is reached.'}
          </FieldDescription>
        )}
        {tried && problem && <FieldError>{problem}</FieldError>}
      </Field>
      <p className="text-muted-foreground text-sm" aria-live="polite">
        {valid
          ? `${summary.purchased} seats now, ${summary.purchased + extra} once it is confirmed. ${extra === 1 ? 'The seat adds' : `The ${extra} seats add`} ${money(extra * price)} a month to the next invoice.`
          : 'Enter how many extra seats you need.'}
      </p>
      <Field>
        <FieldLabel htmlFor="seat-note">Note (optional)</FieldLabel>
        <Textarea
          id="seat-note"
          rows={2}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Send request</Button>
      </DialogFooter>
    </form>
  )
}
