import type { Metadata } from 'next'
import { Suspense } from 'react'
import { BrandMark } from '@/components/brand-mark'
import { LoginForm } from '@/features/auth/login-form'
import { LoginShowcase } from '@/features/auth/login-showcase'

export const metadata: Metadata = { title: 'Log in' }

export default function LoginPage() {
  return (
    <div className="bg-muted/50 flex min-h-screen items-center justify-center p-4 lg:p-8">
      <div className="bg-card ring-border grid w-full max-w-7xl overflow-hidden rounded-3xl shadow-lg ring-1 lg:grid-cols-2 lg:p-4">
        <main className="flex flex-col gap-8 p-6 sm:p-10 lg:px-12 lg:py-8">
          <BrandMark size="lg" />
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6">
            <div className="flex flex-col gap-2 text-center">
              <h1>Welcome back</h1>
              <p className="text-muted-foreground">Enter your email and password to access your account.</p>
            </div>
            <Suspense>
              <LoginForm />
            </Suspense>
          </div>
          <p className="text-muted-foreground text-sm">© CLIQ CRM. All rights reserved.</p>
        </main>

        <aside className="bg-brand-surface text-brand-surface-foreground relative hidden flex-col justify-center gap-8 overflow-hidden rounded-2xl p-12 lg:flex">
          {/* Soft shapes behind the content, like the reference. */}
          <div
            aria-hidden
            className="bg-brand-surface-foreground/5 absolute -top-24 -right-24 size-96 rounded-full"
          />
          <div
            aria-hidden
            className="bg-brand-surface-foreground/5 absolute -bottom-32 -left-20 size-80 rounded-full"
          />
          <div className="relative flex max-w-xl flex-col gap-4">
            <h2 className="text-4xl">Manage leads, loans and listings with your whole team.</h2>
            <p className="text-brand-surface-foreground/80 text-lg">
              Pipelines, loans, listings, compliance and AI in one workspace, scoped to your role.
            </p>
          </div>
          <LoginShowcase className="relative" />
        </aside>
      </div>
    </div>
  )
}
