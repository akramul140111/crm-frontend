'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ApiError } from './api';

/**
 * Minimal client-side data cache: one entry per key, shared by every component that reads it,
 * with request de-duplication, stale-time refetching, retries and prefix invalidation.
 */

export type QueryKey = readonly unknown[];

export interface QueryState<T> {
  data: T | undefined;
  error: unknown;
  /** True until the first successful (or failed) fetch. */
  isPending: boolean;
  isFetching: boolean;
}

interface Entry {
  key: QueryKey;
  state: QueryState<unknown>;
  fetchedAt: number;
  stale: boolean;
  fn?: () => Promise<unknown>;
  retry: boolean;
  inflight?: Promise<void>;
  listeners: Set<() => void>;
}

const DEFAULT_STALE_TIME = 15_000;
const MAX_RETRIES = 2;

const cache = new Map<string, Entry>();
const hash = (key: QueryKey) => JSON.stringify(key);

function getEntry(h: string): Entry {
  let entry = cache.get(h);
  if (!entry) {
    entry = {
      key: JSON.parse(h) as QueryKey,
      state: { data: undefined, error: null, isPending: true, isFetching: false },
      fetchedAt: 0,
      stale: true,
      retry: true,
      listeners: new Set(),
    };
    cache.set(h, entry);
  }
  return entry;
}

function update(entry: Entry, patch: Partial<QueryState<unknown>>) {
  entry.state = { ...entry.state, ...patch };
  entry.listeners.forEach((l) => l());
}

// Don't retry client errors (4xx): they won't fix themselves.
const shouldRetry = (attempt: number, err: unknown) =>
  attempt < MAX_RETRIES && !(err instanceof ApiError && err.status < 500);

function run(entry: Entry): Promise<void> {
  const fn = entry.fn;
  if (entry.inflight || !fn) return entry.inflight ?? Promise.resolve();
  update(entry, { isFetching: true });
  entry.inflight = (async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await fn();
        entry.fetchedAt = Date.now();
        entry.stale = false;
        update(entry, { data, error: null, isPending: false, isFetching: false });
        return;
      } catch (error) {
        if (!entry.retry || !shouldRetry(attempt, error)) {
          update(entry, { error, isPending: false, isFetching: false });
          return;
        }
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
  })().finally(() => {
    entry.inflight = undefined;
  });
  return entry.inflight;
}

function refresh(entry: Entry) {
  entry.stale = true;
  return run(entry);
}

function activate(entry: Entry, fn: () => Promise<unknown>, retry: boolean, staleTime: number) {
  entry.fn = fn;
  entry.retry = retry;
  if (entry.stale || Date.now() - entry.fetchedAt > staleTime) void run(entry);
}

/** Marks every entry whose key starts with `prefix` stale, refetching the ones in use. */
export function invalidate(prefix: QueryKey) {
  const parts = prefix.map((p) => hash([p]));
  for (const entry of cache.values()) {
    if (parts.every((p, i) => p === hash([entry.key[i]]))) {
      entry.stale = true;
      if (entry.listeners.size > 0) void run(entry);
    }
  }
}

export function setQueryData<T>(key: QueryKey, data: T) {
  const entry = getEntry(hash(key));
  entry.fetchedAt = Date.now();
  entry.stale = false;
  update(entry, { data, error: null, isPending: false });
}

export function useQuery<T>(
  key: QueryKey,
  fn: () => Promise<T>,
  { enabled = true, staleTime = DEFAULT_STALE_TIME, retry = true } = {},
): QueryState<T> & { refetch: () => Promise<void> } {
  const h = hash(key);
  const entry = useMemo(() => getEntry(h), [h]);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  const subscribe = useCallback(
    (listener: () => void) => {
      entry.listeners.add(listener);
      return () => entry.listeners.delete(listener);
    },
    [entry],
  );
  const state = useSyncExternalStore(
    subscribe,
    () => entry.state,
    () => entry.state,
  ) as QueryState<T>;

  useEffect(() => {
    if (enabled) activate(entry, () => fnRef.current(), retry, staleTime);
  }, [entry, enabled, staleTime, retry]);

  const refetch = useCallback(() => refresh(entry), [entry]);

  return { ...state, refetch };
}

export function useMutation<TArgs, TResult>({
  mutationFn,
  onSuccess,
}: {
  mutationFn: (args: TArgs) => Promise<TResult>;
  onSuccess?: (result: TResult) => void;
}) {
  const [state, setState] = useState<{ isPending: boolean; error: unknown }>({
    isPending: false,
    error: null,
  });
  const opts = useRef({ mutationFn, onSuccess });
  useEffect(() => {
    opts.current = { mutationFn, onSuccess };
  });

  const mutate = useCallback((args: TArgs) => {
    setState({ isPending: true, error: null });
    opts.current.mutationFn(args).then(
      (result) => {
        setState({ isPending: false, error: null });
        opts.current.onSuccess?.(result);
      },
      (error: unknown) => setState({ isPending: false, error }),
    );
  }, []);

  return { ...state, mutate };
}
