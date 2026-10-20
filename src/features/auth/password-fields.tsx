import Link from 'next/link';
import { Input } from '@/components/atoms';
import { Field } from '@/components/molecules';

export function PasswordPair() {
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

export function readPasswords(form: FormData): string {
  const password = String(form.get('password') ?? '');
  if (password !== form.get('confirm')) throw new Error('The passwords do not match');
  return password;
}

export function MissingToken() {
  return (
    <div className="flex flex-col gap-3 text-center">
      <h1 className="text-base font-semibold">Link is incomplete</h1>
      <p className="text-muted-foreground">Open the link from your email again, or ask for a new one.</p>
      <Link href="/login" className="text-brand">
        Back to sign in
      </Link>
    </div>
  );
}
