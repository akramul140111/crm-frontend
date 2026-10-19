# crm-frontend-service

Web frontend for CliqCRM. Next.js 16 (App Router), TypeScript, Tailwind CSS 4 and TanStack Query.

## How it talks to the services

The browser never calls the API gateway directly, and it never sees a token.

1. **`/api/v1/*`** ([src/app/api/v1/[...path]/route.ts](src/app/api/v1/[...path]/route.ts)) forwards each request to the gateway at `GATEWAY_URL`, with the same path and query.
   - It adds `Authorization: Bearer <access token>` from an httpOnly cookie.
   - It keeps the browser's **`Host` header**, because the gateway resolves the tenant from it. That is why it uses `node:http`: `fetch` cannot set `Host`.
   - If the access token is missing or rejected, it refreshes the session once and retries. Parallel refreshes for the same token are shared, because identity rotates the refresh token on every use.
2. **`/api/session`**: `POST` logs in, `DELETE` logs out. **`/api/session/invitation`** accepts an invitation and signs the user in. Tokens are stored in the `cliq_at` / `cliq_rt` cookies and never returned to the browser.
3. **[src/proxy.ts](src/proxy.ts)** (Next 16's name for middleware) sends visitors without a session cookie to `/login`. It is an optimistic check only; the gateway and services authorize every call.

Open the app on the tenant's host so the right tenant is used, for example `http://acme.localhost:3000`. Plain `localhost` is the platform tenant.

## Run locally

```bash
docker compose -f ../crm-local/docker-compose.yml up -d postgres kafka redis
# start identity, tenant, audit, crm-core and the api-gateway (port 8080)

cp .env.example .env.local
npm install
npm run dev     # http://localhost:3000
```

| Variable | Default | Meaning |
|---|---|---|
| `GATEWAY_URL` | `http://localhost:8080` | API gateway base URL |
| `COOKIE_SECURE` | `true` in production | Mark session cookies `Secure` (needs HTTPS) |
| `GATEWAY_TIMEOUT_MS` | `20000` | Upstream timeout |

The gateway's `CORS_ORIGINS` does not matter here: all calls are same-origin through `/api`.

## What is built

| Area | Status |
|---|---|
| Sign in, forgot/reset password, accept invitation | ✅ |
| Tenant branding (name, logo, colour, favicon) from `/v1/branding` | ✅ |
| Leads list: search, status/vertical/owner/tag/source filters, duplicates, saved views, create lead | ✅ |
| Lead detail (`/leads/[id]`) | ⏳ Not built: links to it currently 404 |
| Dashboard, tasks, users, roles, tenants, audit log, settings | ⏳ Not built |

Pages are hidden by permission (`leads:read`, `users:read`, ...) from `GET /v1/auth/me`. Add new pages to the sidebar in [src/components/app-shell.tsx](src/components/app-shell.tsx).

## Layout

```
src/
  proxy.ts                  login redirect
  app/
    (auth)/                 login, forgot-password, reset-password, accept-invitation
    (app)/                  signed-in pages inside the app shell
    api/                    backend-for-frontend route handlers
  components/               UI kit, app shell, lead form
  lib/
    api.ts                  browser client for /api (problem+json errors)
    hooks.ts                current user, permissions, branding, paged lists
    types.ts                response shapes from the services' openapi.json
    server/                 gateway client and session cookies (server only)
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |

## Git hooks

[Lefthook](lefthook.yml) installs the hooks during `npm install` (run `npx lefthook install` if they are missing).

- **pre-commit:** ESLint (`--fix`) and Prettier on staged files only.
- **pre-push:** typecheck and lint.

CI runs the same checks, so skipping a hook (`--no-verify`) only delays the failure.
