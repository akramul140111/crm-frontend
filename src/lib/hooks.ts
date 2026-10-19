'use client';

import { useInfiniteQuery, useQuery, type QueryKey } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api, type QueryValue } from './api';
import { fullName } from './format';
import type { Me, Page, PublicBranding, Tenant, User } from './types';

const PLATFORM_ADMIN = 'platform:admin';

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/v1/auth/me'), staleTime: 60_000 });
}

/** Permission check against the signed-in user. Platform admins pass every check. */
export function usePermissions() {
  const { data: me } = useMe();
  return useMemo(() => {
    const perms = new Set(me?.permissions ?? []);
    const isPlatformAdmin = perms.has(PLATFORM_ADMIN);
    return {
      me,
      isPlatformAdmin,
      can: (permission: string) => isPlatformAdmin || perms.has(permission),
    };
  }, [me]);
}

export function useBranding() {
  return useQuery({
    queryKey: ['branding'],
    queryFn: () => api<PublicBranding>('/v1/branding', { noRedirect: true }),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useCurrentTenant() {
  return useQuery({ queryKey: ['tenant', 'current'], queryFn: () => api<Tenant>('/v1/tenants/current') });
}

/** Cursor-paginated list with "Load more". */
export function usePagedList<T>(
  key: QueryKey,
  path: string,
  query: Record<string, QueryValue> = {},
  enabled = true,
) {
  const result = useInfiniteQuery({
    queryKey: [...key, query],
    queryFn: ({ pageParam }) =>
      api<Page<T>>(path, { query: { limit: 25, ...query, cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  });
  const items = useMemo(() => result.data?.pages.flatMap((p) => p.items) ?? [], [result.data]);
  return { ...result, items };
}

/**
 * Users in the tenant, for showing names instead of IDs (owners, assignees, actors).
 * Only loaded when the user may read users; otherwise lookups fall back to short IDs.
 */
export function useUserDirectory() {
  const { can } = usePermissions();
  const enabled = can('users:read');
  const { data } = useQuery({
    queryKey: ['users', 'directory'],
    queryFn: () => api<Page<User>>('/v1/users', { query: { limit: 100 } }),
    enabled,
    staleTime: 5 * 60_000,
  });
  return useMemo(() => {
    const users = data?.items ?? [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return {
      users,
      name: (id: string | null | undefined) => {
        if (!id) return 'Unassigned';
        const u = byId.get(id);
        return u ? fullName(u) : id.slice(0, 8);
      },
    };
  }, [data]);
}
