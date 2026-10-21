import { configureStore } from '@reduxjs/toolkit'
import { baseApi } from './api/base-api'
import { counterReducer } from './setup-test/counter-slice'

/**
 * A factory, not a singleton: each render tree gets its own store, so state is never
 * shared between users on the server.
 */
export const makeStore = () =>
  configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      counter: counterReducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  })

export type AppStore = ReturnType<typeof makeStore>
export type RootState = ReturnType<AppStore['getState']>
export type AppDispatch = AppStore['dispatch']
