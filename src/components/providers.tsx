'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { useBranding } from '@/lib/hooks';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            // Don't retry client errors (4xx): they won't fix themselves.
            retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <BrandTheme />
      {children}
    </QueryClientProvider>
  );
}

/** Applies the tenant's white-label colours, title and favicon from the public branding endpoint. */
function BrandTheme() {
  const { data } = useBranding();
  useEffect(() => {
    const b = data?.branding;
    if (!b) return;
    const root = document.documentElement.style;
    if (b.primaryColor) {
      root.setProperty('--brand', b.primaryColor);
      root.setProperty('--brand-contrast', contrastText(b.primaryColor));
    }
    if (b.appName) document.title = document.title.replace('CliqCRM', b.appName);
    if (b.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = b.faviconUrl;
    }
  }, [data]);
  return null;
}

function contrastText(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111111' : '#ffffff';
}
