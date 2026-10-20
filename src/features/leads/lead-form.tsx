'use client';

import { useState, type FormEvent } from 'react';
import { useUserDirectory } from '@/lib/hooks';
import { humanize } from '@/lib/format';
import { LEAD_STATUSES, VERTICALS, type Lead, type Vertical } from '@/types';
import { Button, Input, Select } from '@/components/atoms';
import { ErrorBox, Field } from '@/components/molecules';

export type LeadPayload = Record<string, unknown>;

const num = (v: FormDataEntryValue | null) => (v === null || v === '' ? undefined : Number(v));
const str = (v: FormDataEntryValue | null) => (v === null || v === '' ? undefined : String(v));
/** On edit, an emptied field must be sent as null to clear it. */
const clearable = (v: FormDataEntryValue | null, editing: boolean) => str(v) ?? (editing ? null : undefined);

function compact<T extends object>(o: T): T | undefined {
  const entries = Object.entries(o).filter(([, v]) => v !== undefined);
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
}

/** Create/edit form for a lead, including the mortgage or realtor context for that vertical. */
export function LeadForm({
  lead,
  onSubmit,
  submitLabel,
}: {
  lead?: Lead;
  onSubmit: (payload: LeadPayload) => Promise<unknown>;
  submitLabel: string;
}) {
  const editing = Boolean(lead);
  const { users } = useUserDirectory();
  const [vertical, setVertical] = useState<Vertical>(lead?.vertical ?? 'GENERAL');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const payload: LeadPayload = {
      firstName: str(f.get('firstName')),
      lastName: str(f.get('lastName')),
      email: clearable(f.get('email'), editing),
      phone: clearable(f.get('phone'), editing),
      status: str(f.get('status')),
      vertical,
      ownerId: clearable(f.get('ownerId'), editing),
    };
    if (!editing) {
      payload.source = str(f.get('source'));
      const tags = str(f.get('tags'));
      if (tags)
        payload.tags = tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
    }
    if (vertical === 'MORTGAGE') {
      payload.mortgage = compact({
        loanAmount: num(f.get('loanAmount')),
        loanPurpose: str(f.get('loanPurpose')),
        propertyType: str(f.get('propertyType')),
        creditScore: num(f.get('creditScore')),
        annualIncome: num(f.get('annualIncome')),
      });
    }
    if (vertical === 'REALTOR') {
      const zips = str(f.get('zipCodes'));
      payload.realtor = compact({
        intent: str(f.get('intent')),
        searchCriteria: str(f.get('searchCriteria')),
        budgetMin: num(f.get('budgetMin')),
        budgetMax: num(f.get('budgetMax')),
        zipCodes: zips
          ? zips
              .split(',')
              .map((z) => z.trim())
              .filter(Boolean)
          : undefined,
      });
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined)));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const m = lead?.mortgage ?? {};
  const r = lead?.realtor ?? {};

  return (
    <form onSubmit={handle} className="flex flex-col gap-4">
      <ErrorBox error={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name">
          <Input name="firstName" defaultValue={lead?.firstName ?? ''} />
        </Field>
        <Field label="Last name">
          <Input name="lastName" defaultValue={lead?.lastName ?? ''} />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={lead?.email ?? ''} />
        </Field>
        <Field label="Phone">
          <Input name="phone" type="tel" defaultValue={lead?.phone ?? ''} />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={lead?.status ?? 'NEW'}>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Vertical">
          <Select value={vertical} onChange={(e) => setVertical(e.target.value as Vertical)}>
            {VERTICALS.map((v) => (
              <option key={v} value={v}>
                {humanize(v)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Owner">
          <Select name="ownerId" defaultValue={lead?.ownerId ?? ''}>
            <option value="">Unassigned</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {[u.firstName, u.lastName].filter(Boolean).join(' ') || u.email}
              </option>
            ))}
          </Select>
        </Field>
        {!editing && (
          <>
            <Field label="Source" hint="e.g. manual, referral, zillow">
              <Input name="source" placeholder="manual" />
            </Field>
            <Field label="Tags" hint="Comma separated" className="sm:col-span-2">
              <Input name="tags" placeholder="hot, first-time-buyer" />
            </Field>
          </>
        )}
      </div>

      {vertical === 'MORTGAGE' && (
        <fieldset className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 font-medium">Mortgage</legend>
          <Field label="Loan amount">
            <Input name="loanAmount" type="number" min={0} defaultValue={m.loanAmount ?? ''} />
          </Field>
          <Field label="Loan purpose">
            <Input name="loanPurpose" placeholder="purchase, refinance" defaultValue={m.loanPurpose ?? ''} />
          </Field>
          <Field label="Property type">
            <Input name="propertyType" placeholder="single_family" defaultValue={m.propertyType ?? ''} />
          </Field>
          <Field label="Credit score">
            <Input name="creditScore" type="number" min={300} max={850} defaultValue={m.creditScore ?? ''} />
          </Field>
          <Field label="Annual income">
            <Input name="annualIncome" type="number" min={0} defaultValue={m.annualIncome ?? ''} />
          </Field>
        </fieldset>
      )}

      {vertical === 'REALTOR' && (
        <fieldset className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 font-medium">Realtor</legend>
          <Field label="Intent">
            <Input name="intent" placeholder="buy, sell, rent" defaultValue={r.intent ?? ''} />
          </Field>
          <Field label="Zip codes" hint="Comma separated">
            <Input name="zipCodes" defaultValue={r.zipCodes?.join(', ') ?? ''} />
          </Field>
          <Field label="Budget min">
            <Input name="budgetMin" type="number" min={0} defaultValue={r.budgetMin ?? ''} />
          </Field>
          <Field label="Budget max">
            <Input name="budgetMax" type="number" min={0} defaultValue={r.budgetMax ?? ''} />
          </Field>
          <Field label="Search criteria" className="sm:col-span-2">
            <Input name="searchCriteria" defaultValue={r.searchCriteria ?? ''} />
          </Field>
        </fieldset>
      )}

      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
