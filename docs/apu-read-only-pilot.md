# Single-account read-only pilot

Use a dedicated Linux host with a private desktop, a sandbox-capable system Chromium, Node 24, and a private persistent encrypted volume. Run the protected Next.js application and its child worker as an unprivileged pilot OS account. Start Next from the repository root with the scripts and playwright-core installed. The worker depends on a local profile and executable and is unsuitable for an ephemeral serverless function. Keep this host behind the pilot access boundary.

Configure APU_PILOT_ACCOUNT_ID as the permitted Delsa user UUID and APU_PILOT_WEBSITE as the exact HTTPS website already registered for that customer. Set APU_PILOT_REVISION to the existing credential_revision if there is a secret row, otherwise use a newly generated enrollment UUID. A revoked row blocks verification. Set APU_BROWSER_PROFILE_ROOT to a canonical directory owned by the worker with mode 0700 on the encrypted volume, APU_BROWSER_PROFILE_KEY to a stable secret containing 32 random bytes encoded in base64, and APU_CHROMIUM_PATH to the system Chromium executable. Keep the key in host secret configuration. Leave both fixture-origin variables unset. Retain the existing Delsa Supabase authentication and service-role configuration.

On the private desktop, with the worker configuration loaded, run:

```sh
node scripts/apu-browser-worker.mjs enroll "$APU_PILOT_ACCOUNT_ID" "$APU_PILOT_REVISION" "$APU_PILOT_WEBSITE"
```

The authorized operator signs in on the official Digify page in the dedicated browser, completes any provider prompts personally and presses Enter in the terminal. The worker closes the browser and checks the products panel and the visible storefront link twice in separate browser launches. Only a successful reopened check prints verified. Later, the APU connection button requests the same check from a separate background process. The request carries only the verify action. A successful result describes the session at check time. A missing browser, failed inspection, changed account entitlement, mismatched website or visible challenge prevents confirmation. Stop the worker and withdraw the host enrollment when retiring the pilot. Rotate the revision and dispose of the old profile under the operator's storage policy. A leftover profile lock requires confirming all associated Chromium processes have exited before operator recovery.

## Local acceptance evidence

From the repository root, run `APU_CHROMIUM_PATH=/path/to/chromium node tests/browser/apu-local-connection.mjs` and `node --test tests/apu*.test.mjs`. The browser test exercises the APU form, route and child-process contract with local HTTP fixtures, a SQLite file and a synthetic Delsa authentication adapter. It verifies reopening, a different shop, expired login, a manual challenge and loss of access. The public panel selectors, Chromium sandbox on the pilot host, encrypted volume and deployed Delsa authentication path still require an authorized pilot acceptance run.

## Vercel Sandbox feasibility review

Vercel offers a Linux microVM and an interactive desktop tool. This makes a Chromium worker plausible. The live pilot still requires a sandbox-capable Chromium launch and an authenticated operator-only desktop on the same private profile. The desktop tool retains files across sessions and is billed to the team. Its availability alone does not establish a private, unrecorded enrollment channel.

Sandbox persistence defaults to a filesystem snapshot on stop. A signed-in browser profile contains reusable login state. For an eventual cloud test use explicitly ephemeral compute (`persistent: false`), no snapshot calls and no desktop that automatically preserves the signed-in filesystem. A private account-specific Drive is a candidate for a separate persistent mount. Verify volume ownership, encryption, access, exclusive mounting, retention and deletion before putting a real profile there. Keep the profile key outside the VM disk. Confirm crash and timeout behavior, platform logs, desktop recording and screenshot controls. Exclude profiles, traces, screenshots, cookies and storage exports from build outputs and Git. If a protected operator-only enrollment surface is unavailable, leave enrollment disabled.

## Two-machine synthetic acceptance

The noncommercial test ran on two separate Vercel Sandbox sessions in iad1, both with persistent set to false, no exposed ports and a temporary 1 GiB Drive mounted at /mnt/apu. Both sessions stopped and the test Drive was deleted. No snapshot was requested. The test used Chromium 158, Node 24 and SQLite. A separate Chromium launch with chromiumSandbox enabled opened a test page successfully. The fixture suite uses its own launch settings.

To reproduce, use a fresh private directory /mnt/apu/test on the test Drive, with the project files and dependencies there. Install libnss3, fonts-dejavu-core and fontconfig on each Ubuntu VM and set APU_CHROMIUM_PATH to the Chromium executable. Run these commands from that directory, one per VM.

1. Run `node tests/browser/apu-local-connection.mjs prepare`. Wait for the prepared message and a successful exit. Stop the VM completely.
2. Mount the same Drive in a fresh nonpersistent VM. Run `node tests/browser/apu-local-connection.mjs restore` within the synthetic cookie's ten-minute lifetime. The fixture rejects a new login during restoration. The passwordless APU form should verify the retained shop, fail with empty storage, and verify again when storage returns. Wrong shop, expiry and a challenge must fail.
3. Stop the second VM and delete the disposable Drive.

The SQLite fixture stores a generated synthetic server token and a test-only profile key alongside the disposable test profile. Keep real credentials and sessions out of this harness. Private interactive enrollment, real Delsa authorization and provider-side retention controls remain unverified.

Official references: [Sandbox pricing and quotas](https://vercel.com/docs/sandbox/pricing), [session persistence](https://vercel.com/kb/guide/vercel-sandbox-duration-and-persistence), [persistent Drives](https://vercel.com/kb/guide/vercel-drives).
