'use client';

import { useMemo, useState } from 'react';
import type { QueryValue } from './api';
import { endpoints } from './endpoints';
import { fullName } from './format';
import { setQueryData, useQuery, type QueryKey } from './query';
import type { Page } from '@/types';

const PLATFORM_ADMIN = 'platform:admin';

export function useMe() {
  return useQuery(['me'], endpoints.auth.me, { staleTime: 60_000 });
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
  return useQuery(['branding'], endpoints.branding.get, { staleTime: 5 * 60_000, retry: false });
}

export function useCurrentTenant() {
  return useQuery(['tenant', 'current'], endpoints.tenants.current);
}

/** Cursor-paginated list with "Load more". */
export function usePagedList<T>(
  key: QueryKey,
  fetchPage: (query: Record<string, QueryValue>) => Promise<Page<T>>,
  query: Record<string, QueryValue> = {},
  enabled = true,
) {
  const pagesKey = [...key, query];
  const result = useQuery(pagesKey, () => fetchPage({ limit: 25, ...query }).then((p) => [p]), { enabled });
  const [isFetchingNextPage, setFetchingNextPage] = useState(false);
  const [nextPageError, setNextPageError] = useState<unknown>(null);
  const pages = result.data;
  const cursor = pages?.at(-1)?.nextCursor ?? null;

  const fetchNextPage = async () => {
    if (!pages || !cursor || isFetchingNextPage) return;
    setFetchingNextPage(true);
    setNextPageError(null);
    try {
      const next = await fetchPage({ limit: 25, ...query, cursor });
      setQueryData(pagesKey, [...pages, next]);
    } catch (err) {
      setNextPageError(err);
    } finally {
      setFetchingNextPage(false);
    }
  };

  const items = useMemo(() => pages?.flatMap((p) => p.items) ?? [], [pages]);
  return {
    ...result,
    error: result.error ?? nextPageError,
    items,
    hasNextPage: cursor !== null,
    isFetchingNextPage,
    fetchNextPage,
  };
}

/**
 * Users in the tenant, for showing names instead of IDs (owners, assignees, actors).
 * Only loaded when the user may read users; otherwise lookups fall back to short IDs.
 */
export function useUserDirectory() {
  const { can } = usePermissions();
  const enabled = can('users:read');
  const { data } = useQuery(['users', 'directory'], () => endpoints.users.list({ limit: 100 }), {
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
