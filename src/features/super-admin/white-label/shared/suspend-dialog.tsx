'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { SelectField } from '@/components/admin/form-fields'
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
import { SUSPENSION_REASONS } from '@/features/super-admin/white-label/shared/labels'

const schema = z.object({ reason: z.string().min(1, 'Choose a reason') })

/** Asks for the reason before suspending a partner or a sub-tenant. Nothing happens until a reason is chosen. */
export function SuspendDialog({
  title,
  description,
  open,
  onOpenChange,
  onConfirm,
}: {
  title: string
  description: React.ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && <SuspendForm onCancel={() => onOpenChange(false)} onConfirm={onConfirm} />}
      </DialogContent>
    </Dialog>
  )
}

function SuspendForm({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: (reason: string) => void }) {
  const { control, handleSubmit } = useForm<{ reason: string }>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '' },
  })
  return (
    <form
      onSubmit={handleSubmit(({ reason }) => {
        onConfirm(reason)
        onCancel()
      })}
      noValidate
      className="grid gap-4"
      aria-label="Suspend"
    >
      <FieldGroup>
        <SelectField control={control} name="reason" label="Reason" options={SUSPENSION_REASONS} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive">
          Suspend
        </Button>
      </DialogFooter>
    </form>
  )
}
