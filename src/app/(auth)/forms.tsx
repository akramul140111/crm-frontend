'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '@/lib/api';
import { Button, ErrorBox, Field, Input } from '@/components/ui';

/** Only same-site paths, so `?next=` cannot be used as an open redirect. */
function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/';
}

async function postSession(path: string, body: unknown) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const p = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
    throw new ApiError(res.status, p.detail ?? p.title ?? `Request failed (${res.status})`);
  }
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
      await postSession('/api/session', { email: form.get('email'), password: form.get('password') });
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
        <Input name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" variant="primary" loading={busy}>
        Sign in
      </Button>
      <Link href="/forgot-password" className="text-center text-muted hover:text-text">
        Forgot your password?
      </Link>
    </form>
  );
}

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
      await api('/v1/auth/password/forgot', { method: 'POST', body: { email }, noRedirect: true });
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
        <p className="text-muted">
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
      <Link href="/login" className="text-center text-muted hover:text-text">
        Back to sign in
      </Link>
    </form>
  );
}

function PasswordPair() {
  return (
    <>
      <Field label="New password" hint="At least 12 characters.">
        <Input name="password" type="password" autoComplete="new-password" minLength={12} required />
      </Field>
      <Field label="Confirm password">
        <Input name="confirm" type="password" autoComplete="new-password" minLength={12} required />
      </Field>
    </>
  );
}

function readPasswords(form: FormData): string {
  const password = String(form.get('password') ?? '');
  if (password !== form.get('confirm')) throw new Error('The passwords do not match');
  return password;
}

function MissingToken() {
  return (
    <div className="flex flex-col gap-3 text-center">
      <h1 className="text-base font-semibold">Link is incomplete</h1>
      <p className="text-muted">Open the link from your email again, or ask for a new one.</p>
      <Link href="/login" className="text-brand">
        Back to sign in
      </Link>
    </div>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get('token');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (!token) return <MissingToken />;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const newPassword = readPasswords(new FormData(e.currentTarget));
      await api('/v1/auth/password/reset', {
        method: 'POST',
        body: { token, newPassword },
        noRedirect: true,
      });
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4 text-center">
        <h1 className="text-base font-semibold">Password changed</h1>
        <Link href="/login" className="text-brand">
          Sign in with your new password
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <h1 className="text-base font-semibold">Choose a new password</h1>
      <ErrorBox error={error} />
      <PasswordPair />
      <Button type="submit" variant="primary" loading={busy}>
        Save password
      </Button>
    </form>
  );
}

export function AcceptInvitationForm() {
  const token = useSearchParams().get('token');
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
      await postSession('/api/session/invitation', {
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
        <p className="mt-1 text-muted">Set up your account to accept the invitation.</p>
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
