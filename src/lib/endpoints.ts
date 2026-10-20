/**
 * Every API endpoint the frontend talks to, in one place.
 *
 * - `endpoints`: typed calls from the browser, through the BFF at /api.
 * - `gatewayPaths`: identity endpoints the BFF itself calls on the gateway (server side).
 *
 * Add new endpoints here and call them as `endpoints.<area>.<action>()`; don't call `api()` directly.
 */
import { api, type QueryValue } from './api';
import type { Lead, Me, Page, PublicBranding, SavedView, Tag, Tenant, User } from '@/types';

type Query = Record<string, QueryValue>;

export const endpoints = {
  /** BFF session routes: tokens are stored in httpOnly cookies, the browser only gets `{ ok: true }`. */
  session: {
    login: (body: { email: unknown; password: unknown }) =>
      api('/session', { method: 'POST', body, noRedirect: true }),
    acceptInvitation: (body: { token: string; password: string; firstName?: unknown; lastName?: unknown }) =>
      api('/session/invitation', { method: 'POST', body, noRedirect: true }),
    logout: () => api('/session', { method: 'DELETE', noRedirect: true }),
  },

  auth: {
    me: () => api<Me>('/v1/auth/me'),
    forgotPassword: (email: unknown) =>
      api('/v1/auth/password/forgot', { method: 'POST', body: { email }, noRedirect: true }),
    resetPassword: (body: { token: string; newPassword: string }) =>
      api('/v1/auth/password/reset', { method: 'POST', body, noRedirect: true }),
  },

  branding: {
    get: () => api<PublicBranding>('/v1/branding', { noRedirect: true }),
  },

  tenants: {
    current: () => api<Tenant>('/v1/tenants/current'),
  },

  users: {
    list: (query?: Query) => api<Page<User>>('/v1/users', { query }),
  },

  leads: {
    list: (query?: Query) => api<Page<Lead>>('/v1/leads', { query }),
    create: (body: Record<string, unknown>) => api<Lead>('/v1/leads', { method: 'POST', body }),
  },

  views: {
    list: () => api<SavedView[]>('/v1/views'),
    create: (body: Pick<SavedView, 'name' | 'shared' | 'filters'>) =>
      api<SavedView>('/v1/views', { method: 'POST', body }),
    remove: (id: string) => api(`/v1/views/${id}`, { method: 'DELETE' }),
  },

  tags: {
    list: () => api<Tag[]>('/v1/tags'),
  },
};

/** Gateway paths used by the BFF's own route handlers (src/app/api and src/lib/server). */
export const gatewayPaths = {
  login: '/api/v1/auth/login',
  logout: '/api/v1/auth/logout',
  refresh: '/api/v1/auth/refresh',
  acceptInvitation: '/api/v1/auth/invitations/accept',
} as const;
