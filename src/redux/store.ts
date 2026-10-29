import { configureStore } from '@reduxjs/toolkit'
import { baseApi } from '@/redux/api/base-api'
import { adminOpsReducer } from '@/redux/admin-ops/admin-ops-slice'
import { communicationReducer } from '@/redux/communication/communication-slice'
import { commercialReducer } from '@/redux/commercial/commercial-slice'
import { pipelineBuilderReducer } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { tenantManagementReducer } from '@/redux/tenant-management/tenant-management-slice'
import { whiteLabelReducer } from '@/redux/white-label/white-label-slice'
import { callRoutingReducer } from '@/redux/platform-control/call-routing-slice'
import { directoryReducer } from '@/redux/platform-control/directory-slice'
import { impersonationReducer } from '@/redux/impersonation/impersonation-slice'
import { loginAsReducer } from '@/redux/platform-control/login-as-slice'
import { rateLimitsReducer } from '@/redux/platform-control/rate-limits-slice'
import { rulesPermissionsReducer } from '@/redux/platform-control/rules-permissions-slice'
import { workspaceReducer } from '@/redux/workspace/workspace-slice'

/**
 * A factory, not a singleton: each render tree gets its own store, so state is never
 * shared between users on the server.
 */
export const makeStore = () =>
  configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      workspace: workspaceReducer,
      // Sample data for the Platform & Ecosystem Control pages. Kept in memory for the tab; never sent anywhere.
      directory: directoryReducer,
      rulesPermissions: rulesPermissionsReducer,
      rateLimits: rateLimitsReducer,
      loginAs: loginAsReducer,
      // The mock impersonation session of a Super Admin. In memory only: no real sign-in is switched.
      impersonation: impersonationReducer,
      callRouting: callRoutingReducer,
      // Sample data for the Commercial Management pages, kept per CRM. Never sent to a payment provider.
      commercial: commercialReducer,
      // Sample data for the Pipeline Builder pages (templates and pipelines), kept per CRM. Never sent anywhere.
      pipelineBuilder: pipelineBuilderReducer,
      // Sample data for the Tenants pages (tenants and applications), kept per CRM. Never sent anywhere.
      tenantManagement: tenantManagementReducer,
      // Sample data for the White Label Partners pages, kept per CRM. Never sent to a payment provider.
      whiteLabel: whiteLabelReducer,
      // Sample data for the Communication & Conversations pages, kept per CRM. No text, email or call is ever sent.
      communication: communicationReducer,
      // Local changes on the Add-ons, AI, Compliance, Support and Infrastructure pages. Never sent anywhere.
      adminOps: adminOpsReducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
    devTools: process.env.NODE_ENV !== 'production',
  })

export type AppStore = ReturnType<typeof makeStore>
export type RootState = ReturnType<AppStore['getState']>
export type AppDispatch = AppStore['dispatch']
