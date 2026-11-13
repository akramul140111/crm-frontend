'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { EyeIcon, EyeOffIcon, Loader2Icon } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/features/auth/demo-accounts'
import { cn } from '@/lib/utils'
import { useLoginMutation } from '@/redux/auth/auth-api'

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email').pipe(z.email('Enter a valid email address')),
  password: z.string().min(1, 'Enter your password'),
})

export type LoginValues = z.infer<typeof loginSchema>

/** The server's problem+json `detail`, or a generic message when the server could not be reached. */
export function loginErrorMessage(error: unknown): string {
  const data = (error as { data?: { detail?: unknown } } | null)?.data
  return typeof data?.detail === 'string'
    ? data.detail
    : 'Could not sign in. Check your connection and try again.'
}

/** Tall, softly tinted fields, as in the sign-in design. */
const FIELD_CLASS = 'bg-accent/60 focus-visible:bg-background h-12 rounded-xl px-4 text-base'

export function LoginForm() {
  const router = useRouter()
  const next = useSearchParams().get('next')
  const [login, { isLoading }] = useLoginMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  async function onSubmit(values: LoginValues) {
    setFormError(null)
    try {
      const { redirectTo } = await login({ ...values, next, remember }).unwrap()
      router.replace(redirectTo)
      router.refresh()
    } catch (error) {
      setFormError(loginErrorMessage(error))
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <FieldGroup>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@company.com"
              aria-invalid={!!errors.email}
              className={FIELD_CLASS}
              {...register('email')}
            />
            <FieldError errors={[errors.email]} />
          </Field>

          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                className={cn(FIELD_CLASS, 'pr-12')}
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl outline-none focus-visible:ring-3"
              >
                {showPassword ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
              </button>
            </div>
            <FieldError errors={[errors.password]} />
          </Field>

          <div className="flex items-center justify-between gap-4 text-sm">
            <label className="text-muted-foreground flex cursor-pointer items-center gap-2">
              <Checkbox
                checked={remember}
                onCheckedChange={(checked) => setRemember(checked === true)}
                aria-label="Remember me"
              />
              Remember me
            </label>
            <Link href="/forgot-password" className="text-primary font-medium hover:underline">
              Forgot your password?
            </Link>
          </div>

          {formError && (
            <p role="alert" className="text-destructive text-sm">
              {formError}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            disabled={isLoading}
            className="h-12 w-full rounded-xl text-base font-semibold shadow-md"
          >
            {isLoading && <Loader2Icon className="animate-spin" aria-hidden />}
            {isLoading ? 'Signing in…' : 'Log in'}
          </Button>
        </FieldGroup>
      </form>

      <p className="text-muted-foreground text-center text-sm">
        Have an invitation?{' '}
        <Link href="/accept-invitation" className="text-primary font-medium hover:underline">
          Accept invitation
        </Link>
      </p>

      <div className="flex flex-col gap-2 rounded-xl border border-dashed p-3">
        <p className="text-sm font-medium">Demo accounts (mock data)</p>
        <p className="text-muted-foreground text-xs">
          Pick a role to fill the form, then log in. Password: <code>{DEMO_PASSWORD}</code>
        </p>
        <div className="flex flex-wrap gap-2">
          {DEMO_ACCOUNTS.map((account) => (
            <Button
              key={account.email}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setValue('email', account.email, { shouldValidate: true })
                setValue('password', DEMO_PASSWORD, { shouldValidate: true })
                setFormError(null)
              }}
            >
              {account.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
