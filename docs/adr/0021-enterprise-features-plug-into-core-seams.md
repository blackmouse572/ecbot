# Enterprise features plug into core through seams; core names no vendor

- **Status**: Accepted (2026-11)

This repository is the open-source engine. Billing, plans, product analytics and admin live in the private `eccho-ee` overlay, which is copied into `src/ee` (API) and `src/ee` / `@app/ee` (app) at build time. Core exposes seams the overlay fills: optional injection tokens in the API (`AI_USAGE_METER`, `WORKSPACE_CREATED_HOOK`, `MAINTENANCE_EXTRA_SCRIPTS` for Admin > Scripts, `enterprise.loader.ts` for config, seeds and modules) and `import.meta.glob` over `src/ee/**` in the app (settings routes, nav items, page alerts, user section, analytics). With no overlay, every seam is a no-op and the engine runs as the open edition. Core never imports a vendor SDK for these features: there is no PostHog, Dodo or SePay code here.

## Considered Options

- **Feature flags or plan checks inside core**: would put entitlement logic and vendor code in the open engine. Rejected; the engine carries no entitlement gates.
- **A separate fork for the hosted product**: merges would drift. Rejected.

## Consequences

- Adding a hosted-only feature often needs a small core PR (the seam) plus an overlay PR, and the core change reaches prod only through a core bump in eccho-ee.
- Unlinking the overlay (`pnpm ee:unlink` in eccho-ee) is how to check that core still builds and runs on its own.
