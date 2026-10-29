'use client'

import { ConstructionIcon } from 'lucide-react'
import { BrandMark } from '@/components/brand-mark'
import { ModeToggle } from '@/components/mode-toggle'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AccountMenu, AccountSummary } from '@/features/auth/account-menu'
import { ROLE_LABEL, type AppRole } from '@/lib/auth/roles'

/**
 * Landing page for a role whose dashboard is not built yet (White Label Admin, Team Admin). It proves
 * the login redirect and the route guard, and gives the user a way to sign out.
 */
export function RoleHome({ role }: { role: AppRole }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-14 items-center justify-between gap-2 border-b px-4 md:px-6">
        <div className="flex items-center gap-3">
          <BrandMark />
          <span className="text-muted-foreground hidden text-sm sm:inline">{ROLE_LABEL[role]}</span>
        </div>
        <div className="flex items-center gap-2">
          <ModeToggle />
          <AccountMenu trigger={<Button variant="ghost" className="h-10 gap-2 px-2" />} side="bottom">
            <AccountSummary />
          </AccountMenu>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex flex-col gap-1">
          <h1>{ROLE_LABEL[role]} dashboard</h1>
          <p className="text-muted-foreground">You are signed in as a {ROLE_LABEL[role]}.</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ConstructionIcon className="size-5" aria-hidden />
              This dashboard is not built yet
            </CardTitle>
            <CardDescription>
              Login and role routing work. The dashboard itself will be built in a later step.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            Only {ROLE_LABEL[role]} accounts can open this page. Other roles are sent to their own dashboard.
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
