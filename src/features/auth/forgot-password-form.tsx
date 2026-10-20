'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { endpoints } from '@/lib/endpoints';
import { Button, Input } from '@/components/atoms';
import { ErrorBox, Field } from '@/components/molecules';

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = new FormData(e.currentTarget).get('email');
    setBusy(true);
    setError(null);
    try {
      await endpoints.auth.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4 text-center">
        <h1 className="text-base font-semibold">Check your email</h1>
        <p className="text-muted-foreground">
          If an account exists for that address, we have sent a link to reset the password.
        </p>
        <Link href="/login" className="text-brand">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <h1 className="text-base font-semibold">Reset your password</h1>
      <ErrorBox error={error} />
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <Button type="submit" variant="primary" loading={busy}>
        Send reset link
      </Button>
      <Link href="/login" className="text-center text-muted-foreground hover:text-text">
        Back to sign in
      </Link>
    </form>
  );
}
