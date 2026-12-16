import { chromium } from 'playwright-core';
import { createDigifyBrowserPilot } from './digify-browser-pilot.mjs';

export async function checkLocalBrowser(identity, credentials) {
  const fixtureOrigin = process.env.APU_BROWSER_FIXTURE_ORIGIN;
  if (process.env.NODE_ENV === 'production' || !fixtureOrigin) return 'unverified';
  if (credentials && (credentials.username !== 'fixture' || credentials.password !== 'synthetic'))
    return 'unverified';
  try {
    const pilot = createDigifyBrowserPilot({
      chromium, fixtureOrigin, fixtureStoreOrigin: process.env.APU_BROWSER_FIXTURE_STORE_ORIGIN,
      profileRoot: process.env.APU_BROWSER_PROFILE_ROOT,
      profileKey: process.env.APU_BROWSER_PROFILE_KEY,
      executablePath: process.env.APU_CHROMIUM_PATH,
    });
    if (credentials) {
      await pilot.withProfile(identity, ({signIn}) => signIn(credentials));
    }
    const result = await pilot.verifyAfterRestart(identity);
    return result.status === 'verified' && result.stage === 'reopened' ? 'connected' : 'unverified';
  } catch {
    return 'unverified';
  }
}
