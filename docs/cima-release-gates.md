# CIMA release gates
Release branch: stabilize/cima-phase-1. Do not promote arbitrary READY previews.
## Required checks for the exact release SHA
- GitHub Actions CIMA release checks: successful run, not missing/skipped.
- Isolated PostgreSQL reconstruction and all three topic/auto-send SQL suites: successful.
- Concurrent claim and rate-limit tests: successful.
- Production-target staged Vercel deployment: READY, exact SHA, correct Delsa project.
- Required additive database migrations validated and applied before promotion; verify catalog.
- Smoke tests on staged production build; promote only that build; verify live alias and smoke tests.
- Keep CIMA_AUTO_MODE off and tenant automatic replies disabled during stabilization.
- On regression, stop promotion or restore previous compatible deployment; do not blindly reverse database migrations.
## Reconstruction dependencies
The recovery SQL is not a production migration. Apply the is_admin function after profiles/auth.uid exist and before dependent policies; add service_code after store_products exists and before CRM subscription functions; add Zernio contact columns after contacts exist and before verified identity projection. The learning suggestions recovery requires profiles, crm_customers and crm_interactions with tenant-scoped unique keys, before human review foundation. The combined identity/access recovery file may need splitting to satisfy this ordering.

## Protected production workflow

`CIMA production release` runs only on `maxjomeh/delsa`'s stabilization branch after the repository variable `CIMA_RELEASE_ENABLED` is set to `true`. It reuses the regression and isolated PostgreSQL jobs for the triggering commit. The `cima-production` environment protects the release job. Once admitted, that job checks the read-only Supabase catalog, stages a Vercel production-target deployment without assigning domains, checks the deployment's identity, and smoke-tests it. It then promotes that same deployment ID and checks the public production alias and HTTP endpoints. The release probe is generated from the checked-out SHA and checks the runtime automatic-send mode.

Before enabling the switch, configure the GitHub environment with the exact stabilization branch, required reviewers, and disabled administrator bypass where supported. Put the scoped Vercel token and the TLS read-only production catalog connection in environment secrets `VERCEL_TOKEN` and `CIMA_CATALOG_DATABASE_URL`. The catalog reader must see all tenant settings or the gate fails. Set environment variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` to the verified Delsa IDs. If the staged deployment already requires a protection bypass, use an existing automation bypass value as the optional `VERCEL_PROTECTION_BYPASS` environment secret.

Review the 20261124 prerequisites against the live catalog before applying any migration. The workflow never applies migrations. Keep the environment switch disabled until protections, credentials, and the migration gate are ready. Keep PR #56 draft until the gated release is verified and the normal Vercel Git deploy on `main` is accounted for. A merge to the current production branch can independently assign live domains.

A post-promotion failure reports the deployment ID and leaves the run failed. Inspect the active deployment and compatibility before choosing a rollback.
