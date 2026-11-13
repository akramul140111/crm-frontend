'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { TextareaField } from '@/components/admin/form-fields'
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
import { noteSchema } from '@/features/team-admin/partners/partner-model'
import type { ReferralPartner } from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { partnerNoteAdded } from '@/redux/team-admin/partners-slice'

/** Adds an internal note to a partner. It joins the notes and is written in the activity. */
export function PartnerNoteDialog({
  scope,
  partner,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  partner: ReferralPartner
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const form = useForm<z.input<typeof noteSchema>, unknown, z.output<typeof noteSchema>>({
    resolver: zodResolver(noteSchema),
    defaultValues: { note: '' },
  })
  const submit = (v: z.output<typeof noteSchema>) => {
    dispatch(
      partnerNoteAdded({
        id: partner.id,
        tenantId: scope.leads.people.tenantId,
        note: v.note,
        byUserId: scope.leads.people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success('Note added', `${partner.fullName}: saved in this session only.`)
    form.reset({ note: '' })
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a note</DialogTitle>
          <DialogDescription>
            {partner.fullName}. Only your team sees it, and it is written in the partner’s activity.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(submit)}
          noValidate
          className="grid gap-4"
          aria-label="Partner note"
        >
          <FieldGroup>
            <TextareaField control={form.control} name="note" label="Note" rows={4} />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Add note</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
