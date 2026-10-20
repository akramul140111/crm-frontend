'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { endpoints } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import { Button, Input } from '@/components/atoms';
import { ErrorBox, Field } from '@/components/molecules';

/** Only same-site paths, so `?next=` cannot be used as an open redirect. */
function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/';
}

export function LoginForm() {
  const params = useSearchParams();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await endpoints.session.login({ email: form.get('email'), password: form.get('password') });
      // Full navigation so every query starts fresh with the new session.
      window.location.assign(safeNext(params.get('next')));
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401 ? new Error('Email or password is incorrect') : err,
      );
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <h1 className="text-base font-semibold">Sign in</h1>
      <ErrorBox error={error} />
      <Field label="Email">
        <Input name="email" type="text" autoComplete="username" autoFocus />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" />
      </Field>
      <Button type="submit" variant="primary" loading={busy}>
        Sign in
      </Button>
      <Link href="/forgot-password" className="text-center text-muted-foreground hover:text-text">
        Forgot your password?
      </Link>
    </form>
  );
}
