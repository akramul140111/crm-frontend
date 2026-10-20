'use client';

import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { useBranding } from '@/lib/hooks';

/** Centered card with the tenant's logo and name, resolved from the Host the user opened. */
export function AuthFrame({ children }: { children: ReactNode }) {
  const { data, error } = useBranding();
  const appName = data?.branding.appName ?? 'CliqCRM';
  const unknownHost = error instanceof ApiError && error.status === 404;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          {data?.branding.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant logos live on arbitrary hosts
            <img src={data.branding.logoUrl} alt="" className="h-10 w-auto" />
          ) : (
            <span className="grid size-10 place-items-center rounded-lg bg-brand text-lg font-bold text-brand-contrast">
              {appName[0]}
            </span>
          )}
          <div>
            <div className="text-lg font-semibold">{appName}</div>
            {data && data.name !== appName && <div className="text-muted-foreground">{data.name}</div>}
          </div>
        </div>
        {unknownHost ? (
          <div className="rounded-lg border border-border bg-surface p-6 text-center text-muted-foreground">
            This address is not linked to any CliqCRM workspace. Check the URL you were given.
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-surface p-6 shadow-sm">{children}</div>
        )}
        {data?.branding.supportEmail && (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Need help?{' '}
            <a className="underline" href={`mailto:${data.branding.supportEmail}`}>
              {data.branding.supportEmail}
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
