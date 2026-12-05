# Protected Rubika preview

Use this directory as a separate Vercel project. Configure its exact stable
preview hostname as `RUBIKA_TEST_HOST` and a random secret of at least 32
characters as `RUBIKA_TEST_ACCESS_SECRET`. Keep Vercel Deployment Protection
enabled. Sign in to the experiment with username `admin` and that secret.

The login challenge expires after three minutes and is encrypted across
function invocations. The experiment only does a username lookup. Revoke the
test session in Rubika's active devices if it appears there. Do not use
production customer accounts.
