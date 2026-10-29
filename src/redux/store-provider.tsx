'use client'

import { setupListeners } from '@reduxjs/toolkit/query'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'

/**
 * RTK generates random ids when a store is created, which Cache Components won't prerender.
 * The Suspense boundary defers that work to request time, where each render builds its own store.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <StoreScope>{children}</StoreScope>
    </Suspense>
  )
}

function StoreScope({ children }: { children: ReactNode }) {
  const [store] = useState(makeStore)

  // Enables refetchOnFocus / refetchOnReconnect.
  useEffect(() => setupListeners(store.dispatch), [store])

  return <Provider store={store}>{children}</Provider>
}
