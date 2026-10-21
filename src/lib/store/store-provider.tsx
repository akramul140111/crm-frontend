'use client'

import { setupListeners } from '@reduxjs/toolkit/query'
import { useEffect, useState, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import { makeStore } from '@/lib/store/store'

export function StoreProvider({ children }: { children: ReactNode }) {
  // Created once, on first render. Same as the with-redux template's useRef, without reading a ref during render.
  const [store] = useState(makeStore)

  // Enables refetchOnFocus / refetchOnReconnect.
  useEffect(() => setupListeners(store.dispatch), [store])

  return <Provider store={store}>{children}</Provider>
}
