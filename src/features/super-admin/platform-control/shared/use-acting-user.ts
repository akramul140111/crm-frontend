'use client'

import { useGetSessionQuery } from '@/redux/auth/auth-api'

/** The signed-in Super Admin's user id, used to stamp changes made on these pages ("updated by"). */
export function useActingUserId(): string {
  const { data } = useGetSessionQuery()
  return data?.user.id ?? 'user_001'
}
