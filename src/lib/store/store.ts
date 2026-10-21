import { combineSlices, configureStore } from '@reduxjs/toolkit'
import { apiSlice } from '@/lib/store/api'

// combineSlices mounts each slice at its reducerPath.
const rootReducer = combineSlices(apiSlice)

export type RootState = ReturnType<typeof rootReducer>

/** A new store per call, so server renders never share state between requests. */
export const makeStore = () =>
  configureStore({
    reducer: rootReducer,
    // The API middleware enables caching, invalidation, polling and refetching.
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(apiSlice.middleware),
    // Redux DevTools Extension outside production; action stack traces are captured in development.
    devTools: process.env.NODE_ENV !== 'production',
  })

export type AppStore = ReturnType<typeof makeStore>
export type AppDispatch = AppStore['dispatch']
