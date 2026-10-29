# White Label Partner (Reseller)

Area-specific features for the White Label Admin (Tier B, features PDF 1.2). Shared foundations are in `CORE.md`.

## White Label Admin dashboard (placeholder)

- **What:** After login a White Label Admin lands on `/white-label/dashboard`, which shows a "not built yet" notice and the sign-out menu. The real dashboard (branding engine, sub-tenants, pricing tiers, revenue share, portfolio oversight) is built in a later step.
- **Code:** `src/app/white-label/dashboard/page.tsx`, `src/features/role-home/role-home.tsx` (shared with the Team Admin placeholder).
- **Depends on:** CORE: Mock login, role routing and route guard; Role dashboard placeholders.
- **Source:** features PDF 1.2 Tier B.
