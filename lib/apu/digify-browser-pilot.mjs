import { createHmac } from 'node:crypto';
import { mkdir, open, unlink, lstat, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';

const origin = 'https://lite.digify.shop';

const officialLoginUrl = origin + '/auth?backTo=/orders';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function shopHost(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
    return url.hostname.toLowerCase();
  } catch { return null; }
}

const challengeText = /کپچا|کد تأیید|کد تایید|احراز هویت دو مرحله|تأیید کنید که ربات نیستید|verify you are human|one.time (code|password)|verification code|دو مرحله‌ای/i;

function browserEnvironment(interactive) {
  const keys = ['PATH', 'HOME', 'LANG', 'TMPDIR', 'LD_LIBRARY_PATH', 'FONTCONFIG_PATH'];
  if (interactive) keys.push('DISPLAY', 'XAUTHORITY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR');
  return Object.fromEntries(keys.filter(key => process.env[key] !== undefined)
    .map(key => [key, process.env[key]]));
}

async function hasChallenge(page) {
  if (await page.getByText(challengeText).first().isVisible()) return true;
  return page.locator('input[autocomplete="one-time-code"]:visible,iframe[src*="recaptcha"],iframe[src*="challenges.cloudflare.com"],iframe[src*="hcaptcha"]').first().isVisible();
}

/**
 * No hidden endpoints or cookie transfer. Only navigate the merchant's own
 * normal panel in the worker's dedicated browser. This check is read-only.
 * A positive result requires the live products panel and an exact store host.
 */
export async function inspectDigifyBrowserSession(context, expectedWebsite, panelOrigin = origin) {
  const local = panelOrigin !== origin;
  const identity = raw => {
    if (!local) return shopHost(raw);
    try {
      const url = new URL(raw);
      if (url.hostname === '127.0.0.1' && url.protocol === 'http:' && !url.username && !url.password && url.origin !== panelOrigin)
        return url.origin;
    } catch {}
    return null;
  };
  const expected = identity(expectedWebsite);
  if (!expected || expected === 'lite.digify.shop') return { status: 'store-unverified' };
  const page = await context.newPage();
  let popup;
  try {
    const response = await page.goto(panelOrigin + '/products', { waitUntil: 'domcontentloaded', timeout: 15_000 });
    if (!response || response.status() >= 400) return { status: 'unavailable' };
    const current = new URL(page.url());
    if (current.origin !== panelOrigin) return { status: 'interactive-login-required' };
    if (current.pathname === '/auth') return { status: 'interactive-login-required' };
    if (current.pathname !== '/products') return { status: 'unavailable' };
    if (await hasChallenge(page)) return { status: 'interactive-login-required' };
    const view = page.getByRole('button', { name: 'مشاهده فروشگاه', exact: true });
    await view.waitFor({ state: 'visible', timeout: 6_000 });
    const products = page.getByRole('button', { name: 'محصول جدید', exact: true });
    if (!(await products.isVisible()) || await hasChallenge(page)) return { status: 'unavailable' };
    const pending = page.waitForEvent('popup', { timeout: 6_000 });
    const results = await Promise.all([pending, view.click({ timeout: 6_000 })]);
    popup = results[0];
    await popup.waitForURL((url) => url.protocol !== 'about:', { timeout: 6_000, waitUntil: 'commit' });
    const finalPanel = new URL(page.url());
    if (finalPanel.origin !== panelOrigin || finalPanel.pathname !== '/products' ||
        await hasChallenge(page) || !(await products.isVisible()))
      return { status: 'interactive-login-required' };
    if (identity(popup.url()) !== expected) return { status: 'store-mismatch' };
    return { status: 'verified' };
  } catch {
    return { status: 'unavailable' };
  } finally {
    await popup?.close().catch(() => {});
    await page.close().catch(() => {});
  }
}

/**
 * Runs only on a worker with a private, durable volume. Never use a global
 * browser session. The caller must enforce the customer's active entitlement
 * and use the exact setup/store identity before calling this pilot.
 */
export function createDigifyBrowserPilot({ chromium, profileRoot, profileKey, executablePath, fixtureOrigin, fixtureStoreOrigin, interactive = false }) {
  const key = Buffer.from(profileKey ?? '', 'base64');
  if (!chromium || !isAbsolute(profileRoot ?? '') || key.length !== 32)
    throw new Error('Dedicated Digify browser storage is unavailable');
  if (fixtureOrigin && ![fixtureOrigin, fixtureStoreOrigin].every(value => /^http:\/\/127\.0\.0\.1:[0-9]+$/.test(value)))
    throw new Error('Fixture must use loopback');
  const withProfile = async ({ accountId, credentialRevision }, action) => {
      if (!uuid.test(accountId) || !uuid.test(credentialRevision)) throw new Error('Invalid browser profile identity');
      const name = createHmac('sha256', key)
        .update(JSON.stringify([accountId, credentialRevision])).digest('hex');
      await mkdir(profileRoot, { recursive: true, mode: 0o700 });
      async function requirePrivateDirectory(path) {
        const stat = await lstat(path);
        if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077) || await realpath(path) !== path)
          throw new Error('Profile directory must be private and owned by the worker');
      }
      await requirePrivateDirectory(profileRoot);
      const lockPath = join(profileRoot, name + '.lock');
      let lock;
      try { lock = await open(lockPath, 'wx', 0o600); }
      catch (error) {
        if (error?.code === 'EEXIST') throw new Error('Digify browser profile is busy');
        throw new Error('Dedicated Digify browser storage is unavailable');
      }
      let context;
      let released = true;
      try {
        const profilePath = join(profileRoot, name);
        await mkdir(profilePath, { recursive: true, mode: 0o700 });
        await requirePrivateDirectory(profilePath);
        context = await chromium.launchPersistentContext(profilePath, {
          ...(executablePath ? { executablePath } : {}),
          env: browserEnvironment(interactive),
          headless: !interactive,
          chromiumSandbox: !fixtureOrigin,
          acceptDownloads: false,
          serviceWorkers: 'block',
        });
        if (fixtureOrigin) {
          await context.route('**/*', route => [fixtureOrigin, fixtureStoreOrigin].includes(new URL(route.request().url()).origin)
            ? route.continue() : route.abort());
        }
        return await action({
          async openOfficialLogin() {
            if (!interactive || fixtureOrigin) throw new Error('Interactive enrollment unavailable');
            const page = await context.newPage();
            await page.route('**/*', route => {
              const request = route.request();
              if (request.isNavigationRequest() && request.frame() === page.mainFrame() &&
                  new URL(request.url()).origin !== origin) return route.abort();
              return route.continue();
            });
            const response = await page.goto(officialLoginUrl, { timeout: 15000 });
            if (!response?.ok() || new URL(page.url()).origin !== origin)
              throw new Error('Official login needs operator review');
          },
          async signIn(credentials) {
            if (!fixtureOrigin) throw new Error('Fixture login is unavailable');
            const page = await context.newPage();
            try {
              await page.goto(fixtureOrigin + '/auth');
              await page.getByLabel('Username', {exact:true}).fill(credentials.username);
              await page.getByLabel('Password', {exact:true}).fill(credentials.password);
              await Promise.all([
                page.waitForURL(fixtureOrigin + '/products', {timeout:6000}),
                page.getByRole('button', {name:'Sign in',exact:true}).click(),
              ]);
            } finally { await page.close(); }
          },
          check: (expectedWebsite) => inspectDigifyBrowserSession(context, expectedWebsite, fixtureOrigin),
        });
      } finally {
        if (context) {
          try { await context.close(); }
          catch { released = false; }
        }
        try { await lock.close(); }
        finally { if (released) await unlink(lockPath); }
        if (!released) throw new Error('Browser close failed');
      }
  };
  return {
    officialLoginUrl,
    withProfile,
    // A successful initial visit is insufficient: close and reopen the same
    // isolated profile before any caller can treat the session as verified.
    async verifyAfterRestart({ accountId, credentialRevision, expectedWebsite }) {
      const identity = { accountId, credentialRevision };
      const first = await withProfile(identity, ({ check }) => check(expectedWebsite));
      if (first.status !== 'verified') return { status: first.status, stage: 'initial' };
      const reopened = await withProfile(identity, ({ check }) => check(expectedWebsite));
      return { status: reopened.status, stage: 'reopened' };
    },
  };
}
