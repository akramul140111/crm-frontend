'use client'

import { LogOutIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { ReactElement, ReactNode } from 'react'
import { initialsOf } from '@/features/auth/initials'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { baseApi } from '@/redux/api/base-api'
import { useGetSessionQuery, useLogoutMutation } from '@/redux/auth/auth-api'
import { useAppDispatch } from '@/redux/hooks'

/** The signed-in user's avatar, name and role, as the content of an account-menu trigger. */
export function AccountSummary() {
  const { data } = useGetSessionQuery()
  const user = data?.user
  return (
    <>
      <Avatar className="size-8 rounded-lg">
        <AvatarFallback className="rounded-lg">{initialsOf(user?.fullName)}</AvatarFallback>
      </Avatar>
      <span className="grid flex-1 text-left leading-tight">
        <span className="truncate font-medium">{user?.fullName ?? 'Loading…'}</span>
        <span className="text-muted-foreground truncate text-xs">{user?.email ?? ''}</span>
      </span>
    </>
  )
}

/** Avatar, role and job title for the header. The name is in the menu it opens. */
export function UserBadge() {
  const { data } = useGetSessionQuery()
  const user = data?.user
  return (
    <>
      <Avatar className="size-9">
        <AvatarFallback>{initialsOf(user?.fullName)}</AvatarFallback>
      </Avatar>
      <span className="hidden min-w-0 flex-col text-left leading-tight md:flex">
        <span className="truncate text-sm font-semibold">{user?.roleName ?? 'Loading…'}</span>
        <span className="text-muted-foreground truncate text-xs">{user?.title ?? ''}</span>
      </span>
    </>
  )
}

/**
 * Account dropdown with the user's details and Sign out. `trigger` is the element the menu opens from
 * (for example a sidebar menu button); `children` is its content.
 */
export function AccountMenu({
  trigger,
  children,
  side = 'top',
}: {
  trigger: ReactElement
  children: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
}) {
  const router = useRouter()
  const dispatch = useAppDispatch()
  const { data } = useGetSessionQuery()
  const [logout, { isLoading }] = useLogoutMutation()
  const user = data?.user

  async function signOut() {
    await logout()
      .unwrap()
      .catch(() => undefined)
    dispatch(baseApi.util.resetApiState())
    router.replace('/login')
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger}>{children}</DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-56" align="end" side={side}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="text-foreground font-medium">{user?.fullName ?? 'Signed in'}</span>
            <span className="text-muted-foreground font-normal">{user?.roleName ?? ''}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem disabled={isLoading} onClick={() => void signOut()}>
            <LogOutIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
