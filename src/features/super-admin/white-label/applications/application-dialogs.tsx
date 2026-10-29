'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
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
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import {
  noteSchema,
  rejectSchema,
  type NoteValues,
  type RejectValues,
} from '@/features/super-admin/white-label/applications/applications'
import { nextNoteId } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import type { PartnerApplication } from '@/mocks/white-label/types'
import { useAppDispatch } from '@/redux/hooks'
import { applicationNoteAdded, applicationRejected } from '@/redux/white-label/white-label-slice'

/** Rejects an application with the reason the applicant will be told. */
export function RejectDialog({
  crm,
  application,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  application: PartnerApplication | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open && application !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reject this application?</DialogTitle>
          <DialogDescription>
            {application?.companyName} will not become a partner of the {crmOption(crm).label}. A decision
            cannot be changed. Changes stay in this browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && application && (
          <RejectForm
            key={application.id}
            crm={crm}
            application={application}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RejectForm({
  crm,
  application,
  onDone,
}: {
  crm: CrmModule
  application: PartnerApplication
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const byUserId = useActingUserId()
  const { control, handleSubmit } = useForm<RejectValues>({
    resolver: zodResolver(rejectSchema),
    defaultValues: { reason: '' },
  })
  const onSubmit = ({ reason }: RejectValues) => {
    dispatch(applicationRejected({ crm, id: application.id, reason, byUserId, at: new Date().toISOString() }))
    notify.success('Application rejected', `${application.companyName} was rejected in this session only.`)
    onDone()
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Reject application">
      <FieldGroup>
        <TextareaField control={control} name="reason" label="Reason" rows={3} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive">
          Reject application
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Adds a reviewer note to an application. */
export function NoteDialog({
  crm,
  application,
  open,
  onOpenChange,
}: {
  crm: CrmModule
  application: PartnerApplication | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open && application !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a reviewer note</DialogTitle>
          <DialogDescription>
            A note on {application?.companyName}, for the other reviewers. The applicant does not see it.
          </DialogDescription>
        </DialogHeader>
        {open && application && (
          <NoteForm
            key={application.id}
            crm={crm}
            application={application}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function NoteForm({
  crm,
  application,
  onDone,
}: {
  crm: CrmModule
  application: PartnerApplication
  onDone: () => void
}) {
  const dispatch = useAppDispatch()
  const byUserId = useActingUserId()
  const { control, handleSubmit } = useForm<NoteValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: { text: '' },
  })
  const onSubmit = ({ text }: NoteValues) => {
    dispatch(
      applicationNoteAdded({
        crm,
        id: application.id,
        note: {
          id: nextNoteId(
            application.id,
            application.notes.map((n) => n.id),
          ),
          byUserId,
          at: new Date().toISOString(),
          text,
        },
      }),
    )
    notify.success('Note added', `The note was added to ${application.companyName} in this session only.`)
    onDone()
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4" aria-label="Reviewer note">
      <FieldGroup>
        <TextareaField control={control} name="text" label="Note" rows={3} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Add note</Button>
      </DialogFooter>
    </form>
  )
}
