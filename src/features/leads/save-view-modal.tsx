'use client';

import { Button, Input } from '@/components/atoms';
import { ErrorBox, Field, Modal } from '@/components/molecules';
import { endpoints } from '@/lib/endpoints';
import { useMutation } from '@/lib/query';
import type { LeadFilters, SavedView } from '@/types';

export function SaveViewModal({
  open,
  filters,
  onClose,
  onSaved,
}: {
  open: boolean;
  filters: LeadFilters;
  onClose: () => void;
  onSaved: (v: SavedView) => void;
}) {
  const save = useMutation({
    mutationFn: (body: { name: string; shared: boolean }) => endpoints.views.create({ ...body, filters }),
    onSuccess: onSaved,
  });
  return (
    <Modal open={open} onClose={onClose} title="Save view">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save.mutate({ name: String(f.get('name')), shared: f.get('shared') === 'on' });
        }}
      >
        <ErrorBox error={save.error} />
        <p className="text-muted-foreground">
          Saves the current search and filters so you can return to them in one click.
        </p>
        <Field label="Name">
          <Input name="name" required autoFocus />
        </Field>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="shared" /> Share with everyone in the tenant
        </label>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
