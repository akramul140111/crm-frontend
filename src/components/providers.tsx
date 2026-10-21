'use client'

import { useEffect, type ReactNode } from 'react'
import { useBranding } from '@/lib/hooks'
import { StoreProvider } from '@/redux/store-provider'
import { accessibleBrand, brandContrast } from '@/lib/theme'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <BrandTheme />
      {children}
    </StoreProvider>
  )
}

/** Applies the tenant's white-label colours, title and favicon from the public branding endpoint. */
function BrandTheme() {
  const { data } = useBranding()
  useEffect(() => {
    const b = data?.branding
    if (!b) return
    const root = document.documentElement.style
    const brand = accessibleBrand(b.primaryColor)
    if (brand) {
      root.setProperty('--brand', brand)
      root.setProperty('--brand-contrast', brandContrast(brand))
      root.setProperty('--focus-ring', brand)
    }
    if (b.appName) document.title = document.title.replace('CliqCRM', b.appName)
    if (b.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
      if (!link) {
        link = document.createElement('link')
        link.rel = 'icon'
        document.head.appendChild(link)
      }
      link.href = b.faviconUrl
    }
  }, [data])
  return null
}
