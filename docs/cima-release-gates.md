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
## Outstanding
GitHub connector returns no workflow runs for recent commits. Verify Actions enabled and runner execution. Do not treat absence of checks as success. The current connector cannot configure GitHub Actions settings or secrets. No unattended promotion is enabled.
