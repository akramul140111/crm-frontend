'use client';

import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { errorMessage } from '@/lib/api';
import { endpoints } from '@/lib/endpoints';
import { Button, Input } from '@/components/atoms';
import { ErrorBox, Field } from '@/components/molecules';
import { MissingToken, PasswordPair, readPasswords } from './password-fields';

export function AcceptInvitationForm() {
  const token = useSearchParams().get('token') ?? '';
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (!token) return <MissingToken />;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const password = readPasswords(form);
      await endpoints.session.acceptInvitation({
        token,
        password,
        firstName: form.get('firstName') || undefined,
        lastName: form.get('lastName') || undefined,
      });
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full navigation so queries start with the new session
      window.location.assign('/');
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div>
        <h1 className="text-base font-semibold">Join your team</h1>
        <p className="mt-1 text-muted-foreground">Set up your account to accept the invitation.</p>
      </div>
      <ErrorBox error={error ? new Error(errorMessage(error)) : null} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="First name">
          <Input name="firstName" autoComplete="given-name" />
        </Field>
        <Field label="Last name">
          <Input name="lastName" autoComplete="family-name" />
        </Field>
      </div>
      <PasswordPair />
      <Button type="submit" variant="primary" loading={busy}>
        Create account
      </Button>
    </form>
  );
}
