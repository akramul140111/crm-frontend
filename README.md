# crm-frontend-service

Web frontend for CliqCRM. Next.js 16 (App Router), TypeScript and Tailwind CSS 4.

All API calls go through the API gateway (`cliqcrm-api-gateway-service`, port `8080` in cliqcrm-local). The gateway resolves the tenant from the `Host` header, so open the app on the tenant's host (for example `acme.localhost:3000`).

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |

## Status

Project skeleton only. Features are not built yet.
