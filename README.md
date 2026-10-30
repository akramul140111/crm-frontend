# crm-frontend-service

Web frontend for CliqCRM. Next.js 16 (App Router), TypeScript, Tailwind CSS 4 and shadcn/ui (Base UI).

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

| Variable             | Default                 | Meaning                                     |
| -------------------- | ----------------------- | ------------------------------------------- |
| `GATEWAY_URL`        | `http://localhost:8080` | API gateway base URL                        |
| `COOKIE_SECURE`      | `true` in production    | Mark session cookies `Secure` (needs HTTPS) |
| `GATEWAY_TIMEOUT_MS` | `20000`                 | Upstream timeout                            |

The gateway's `CORS_ORIGINS` does not matter here: all calls are same-origin through `/api`.

### Local UI preview without credentials

For frontend-only review, set `UI_PREVIEW_MODE=true` in `.env.local`. On `localhost` only, any login input opens the app shell without contacting Identity. It does not grant access to gateway or microservice data; requests on any non-local host always use Identity.

## Run as a standalone production service

The Next.js config uses `output: 'standalone'`, which creates a minimal deployable Node.js server in `.next/standalone` after a production build. It does not use development file watchers.

```bash
cp .env.example .env.local
npm run build

# The standalone server needs static assets beside it when they are not served by a CDN.
mkdir -p .next/standalone/.next
cp -r .next/static .next/standalone/.next/

PORT=3000 npm run start:standalone
```

Open `http://localhost:3000/login`. Set `GATEWAY_URL`, `COOKIE_SECURE=true`, and any production environment values before starting a deployed service. For production, place a reverse proxy with HTTPS in front of this local Node process; do not expose it directly to the public internet.

## Run with Docker

The Docker image is self-contained and uses the Next.js standalone output. It runs as the non-root `node` user and exposes only port `3000` inside the container.

Create a local `.env` file (it is ignored by Git) with a gateway URL reachable from the container:

```dotenv
GATEWAY_URL=http://host.docker.internal:8080
COOKIE_SECURE=false
FRONTEND_PORT=3000
```

Then build and start only this frontend service:

```bash
docker compose up -d --build frontend
docker compose ps
docker compose logs --tail=100 frontend
```

The Compose port binds to `127.0.0.1` only. Put a TLS reverse proxy in front of it for a public deployment and set `COOKIE_SECURE=true`. On Linux, `host.docker.internal` may need to be replaced with the gateway host address or a shared Docker network service name.

## Production deployment (leadgen.cliqcrm.net)

The live site runs on the CyberPanel VPS:

- The app lives in `/opt/leadgen` and runs with Docker Compose. Its `.env` sets `FRONTEND_PORT=3100`.
- CyberPanel's OpenLiteSpeed owns ports 80 and 443 and reverse-proxies `leadgen.cliqcrm.net` to `127.0.0.1:3100`.
- CyberPanel issues and renews the SSL certificate.
- `restart: unless-stopped` brings the container back after a crash or reboot.

> Don't use port 3000 on this server. CyberPanel's own `nghttpx` already listens on `127.0.0.1:3000`, so the container fails with `address already in use`, and `curl 127.0.0.1:3000` returns a CyberPanel 404 instead of the app.

### Update the deployment

1. From your computer, copy the branch you want to deploy to the server. Run this from the repo root. It skips `.env`, so the server's settings stay as they are.

   ```bash
   git switch feature/super-admin-layout && git pull
   rsync -az --delete \
     --exclude .git --exclude node_modules --exclude .next \
     --exclude '.env' --exclude '.env.local' \
     ./ root@<server-ip>:/opt/leadgen/
   ```

2. On the server, as `root`, rebuild and restart the container. The old container keeps serving traffic until the new image is built.

   ```bash
   cd /opt/leadgen
   docker compose up -d --build
   ```

3. Check that it's healthy and answering. The first build takes several minutes.

   ```bash
   docker compose ps                     # STATUS should be "Up ... (healthy)"
   curl -I http://127.0.0.1:3100         # expect 200/307 and "X-Powered-By: Next.js"
   curl -I https://leadgen.cliqcrm.net   # same, through the proxy
   ```

4. If something is wrong, check the logs with `docker compose logs --tail=100 frontend`.

If you only changed `.env`, run `docker compose up -d` without rebuilding.

### Reverse proxy setup (one-time, already done)

Use this only if the CyberPanel site is ever recreated. The vHost config is at `/usr/local/lsws/conf/vhosts/leadgen.cliqcrm.net/vhost.conf`. Back it up first, then append this block:

```
extprocessor leadgenapp {
  type                    proxy
  address                 127.0.0.1:3100
  maxConns                100
  pcKeepAliveTimeout      60
  initTimeout             60
  retryTimeout            0
  respBuffer              0
}
```

Then append a `context /` block that sends every request to it. Keep the existing `/.well-known/acme-challenge` context so SSL renewals still work.

```
context / {
  type                    proxy
  handler                 leadgenapp
  addDefaultCharset       off
}
```

Remove CyberPanel's placeholder page and restart the web server:

```bash
rm -f /home/leadgen.cliqcrm.net/public_html/index.html
systemctl restart lsws
```

> Don't proxy with an `.htaccess` `REWRITERULE ... [P]` rule. With that rule, any request carrying an `Origin` header fails: POSTs get an empty `400` and GETs hang until a `408`. Browsers send that header on every login, so sign-in breaks even though `curl` without it works.

## What is built

| Area                                                                                               | Status                                  |
| -------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Sign in, forgot/reset password, accept invitation                                                  | ✅                                      |
| Tenant branding (name, logo, colour, favicon) from `/v1/branding`                                  | ✅                                      |
| Leads list: search, status/vertical/owner/tag/source filters, duplicates, saved views, create lead | ✅                                      |
| Design system page (`/design-system`): component review catalogue                                  | ✅                                      |
| Lead detail (`/leads/[id]`)                                                                        | ⏳ Not built: links to it currently 404 |
| Dashboard, tasks, users, roles, tenants, audit log, settings                                       | ⏳ Not built                            |

Pages are hidden by permission (`leads:read`, `users:read`, ...) from `GET /v1/auth/me`. Add new pages to the sidebar in [src/components/app-shell.tsx](src/components/app-shell.tsx).

## Layout

```
src/
  proxy.ts                  login redirect
  app/                      routes only: thin page.tsx / layout.tsx files
    (auth)/                 login, forgot-password, reset-password, accept-invitation
    (app)/                  signed-in pages inside the app shell
    api/                    backend-for-frontend route handlers
  components/
    atoms/                  smallest UI pieces: button, input, select, textarea, badge, spinner
    molecules/              composed UI: field, card, modal, table, tabs, page header, status badge, ...
    app-shell.tsx           sidebar, top bar, sign out
    ui/                     shadcn/ui components (generated; add with `npx shadcn@latest add`)
    providers.tsx           tenant branding
    theme-provider.tsx      next-themes (dark mode)
    require-permission.tsx  "No access" guard for pages
  features/                 one folder per product area, each with an index.ts barrel
    auth/                   sign-in, password and invitation forms, auth frame
    leads/                  leads list, lead form, save view modal
    design-system/          component review catalogue page
  lib/
    endpoints.ts            every API endpoint, in one place
    api.ts                  browser client for /api (problem+json errors)
    query.ts                small data cache: useQuery, useMutation, invalidate
    hooks.ts                current user, permissions, branding, paged lists
    format.ts, theme.ts, cx.ts
    server/                 gateway client and session cookies (server only)
  types/                    response shapes from the services' openapi.json, one file per domain
```

### Conventions

- **Route files stay thin.** `app/**/page.tsx` sets metadata and renders a component from `@/features/<area>`.
- **New product area** → `src/features/<area>/` with an `index.ts` that exports its public components.
- **Import through the `@/` alias**, never with relative paths. Inside a feature, import siblings by file path (`@/features/leads/lead-form`), not through the `@/features/<area>` barrel: a barrel importing itself creates a cycle.
- **Shared UI** comes from shadcn/ui (`@/components/ui/*`). `components/atoms` and `components/molecules` are the older app components: don't add new ones that duplicate a shadcn component. See [AGENTS.md](AGENTS.md).
- **Types** go in `src/types/<domain>.ts` and are imported from `@/types`.
- **Server state** goes through `useQuery` / `useMutation` / `invalidate` in [src/lib/query.ts](src/lib/query.ts), not a client store.

## API endpoints

All endpoints are listed in [src/lib/endpoints.ts](src/lib/endpoints.ts). Components never call `api()` or `fetch` directly.

- `endpoints` — typed calls from the browser through the BFF, grouped by area:
  ```ts
  const lead = await endpoints.leads.create(payload) // Promise<Lead>
  useQuery(['tags'], endpoints.tags.list)
  usePagedList(['leads'], endpoints.leads.list, filters)
  ```
- `gatewayPaths` — identity paths the BFF calls on the gateway itself (login, logout, refresh, accept invitation).

To add an endpoint, add one line under its area, e.g. ``get: (id: string) => api<Lead>(`/v1/leads/${id}`)``, then call `endpoints.leads.get(id)`.

## Scripts

| Command                           | What it does                                                   |
| --------------------------------- | -------------------------------------------------------------- |
| `npm run dev`                     | Start the dev server                                           |
| `npm run build`                   | Production build                                               |
| `npm start`                       | Serve the production build                                     |
| `npm run start:standalone`        | Serve the standalone production artifact after `npm run build` |
| `npm run lint`                    | ESLint                                                         |
| `npm run typecheck`               | Generate route types and run `tsc`                             |
| `npm run format` / `format:check` | Prettier write / check                                         |
| `npm run test:e2e`                | Playwright end-to-end and accessibility tests (`tests/e2e`)    |
| `npm run test:e2e:report`         | Open the last Playwright report                                |

## Git hooks

[Lefthook](lefthook.yml) installs the hooks during `npm install` (run `npx lefthook install` if they are missing).

- **pre-commit:** ESLint (`--fix`) and Prettier on staged files only.
- **pre-push:** typecheck and lint.

CI runs the same checks, so skipping a hook (`--no-verify`) only delays the failure.
