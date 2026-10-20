'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { endpoints } from '@/lib/endpoints';
import { Button } from '@/components/atoms';
import { ErrorBox } from '@/components/molecules';
import { MissingToken, PasswordPair, readPasswords } from './password-fields';

export function ResetPasswordForm() {
  const token = useSearchParams().get('token') ?? '';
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
      await endpoints.auth.resetPassword({ token, newPassword });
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
