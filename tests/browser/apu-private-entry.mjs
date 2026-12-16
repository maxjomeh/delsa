// On a private local desktop run with --manual and type the displayed synthetic word.
// No listening socket. Only the selected Chromium context can resolve this fixture.
import assert from 'node:assert/strict';
import {randomBytes, createCipheriv, createDecipheriv} from 'node:crypto';
import {mkdtemp, readFile, writeFile, rm, readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {inspectDigifyBrowserSession} from '../../lib/apu/digify-browser-pilot.mjs';

const manual = process.argv.includes('--manual');
const panel = 'http://127.0.0.1:18401';
const shop = 'http://127.0.0.1:18400';
const key = randomBytes(32);
const session = randomBytes(32).toString('hex');
const owner = randomBytes(16);
const directory = await mkdtemp(join(tmpdir(), 'apu-private-'));
const file = join(directory, 'sealed');
let browser;

function restore(bytes, operator) {
  const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0,12));
  cipher.setAAD(operator);
  cipher.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
}

async function launch(headless) {
  return chromium.launch({headless, executablePath:process.env.APU_CHROMIUM_PATH,
    chromiumSandbox:manual, env:{HOME:process.env.HOME, PATH:process.env.PATH,
      ...(manual ? {DISPLAY:process.env.DISPLAY, XAUTHORITY:process.env.XAUTHORITY} : {})}});
}

async function fixture(context, allowEntry) {
  await context.route('**/*', async route => {
    const request = route.request();
    const url = request.url();
    const headers = {'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8'};
    const deny = () => route.fulfill({status:403, headers, body:'Forbidden'});
    if (url === shop+'/') return route.fulfill({headers,body:'Synthetic shop'});
    if (allowEntry && url === panel+'/login') {
      if (request.method() === 'GET') return route.fulfill({headers,
        body:'<form method="post" autocomplete="off">Synthetic only. Type BOOK <input name="word" required><button>Continue</button></form>'});
      if (request.method() !== 'POST' || request.postData() !== 'word=BOOK') return deny();
      allowEntry = false;
      return route.fulfill({headers:{...headers,'Set-Cookie':'sid='+session+'; HttpOnly; SameSite=Strict; Path=/'},body:'Complete'});
    }
    if (url !== panel+'/products' || await request.headerValue('cookie') !== 'sid='+session) return deny();
    return route.fulfill({headers,body:'<button>محصول جدید</button><button onclick="window.open(\''+shop+'\')">مشاهده فروشگاه</button>'});
  });
}

try {
  browser = await launch(!manual);
  const other = await browser.newContext({serviceWorkers:'block'});
  await fixture(other,false);
  const outsider = await other.newPage();
  assert.equal((await outsider.goto(panel+'/login')).status(),403);
  assert.equal((await outsider.goto(panel+'/products')).status(),403);
  await other.close();

  const context = await browser.newContext({serviceWorkers:'block'});
  await fixture(context,true);
  const page = await context.newPage();
  await page.goto(panel+'/login');
  if (!manual) {
    await page.getByRole('textbox').fill('BOOK');
    await page.getByRole('button').click();
  }
  await page.getByText('Complete',{exact:true}).waitFor({timeout:90000});
  assert.equal((await page.goto(panel+'/login')).status(),403);
  const state = await context.storageState();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(owner);
  const body = Buffer.concat([cipher.update(JSON.stringify(state)),cipher.final()]);
  await writeFile(file,Buffer.concat([iv,cipher.getAuthTag(),body]),{mode:0o600,flag:'wx'});
  await browser.close();
  assert.deepEqual(await readdir(directory),['sealed']);
  const bytes = await readFile(file);
  assert.ok(!bytes.includes(session) && !bytes.includes(key));
  assert.throws(()=>restore(bytes,randomBytes(16)));
  browser = await launch(true);
  const reopened = await browser.newContext({serviceWorkers:'block',storageState:restore(bytes,owner)});
  await fixture(reopened,false);
  assert.equal((await inspectDigifyBrowserSession(reopened,shop,panel)).status,'verified');
  console.log('PASS: isolated entry, replay denied, encrypted recovery, shop verified');
} catch {
  process.exitCode=1;
  console.error('Private fixture failed');
} finally {
  key.fill(0);
  await browser?.close().catch(()=>{});
  await rm(directory,{recursive:true,force:true});
}
