import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDigifyBrowserPilot, inspectDigifyBrowserSession } from '../lib/apu/digify-browser-pilot.mjs';

const origin='https://lite.digify.shop';
const id='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const credentialRevision='00000000-0000-4000-8000-000000000003';
const expected='https://bookstore.example/';

function fixture({ navigated=origin+'/products', shop=expected, challenge=false, products=true, status=200 }={}) {
 let clicks=0, closed=0, popupClosed=0;
 const popup={url:()=>shop, waitForURL:async test=>assert.ok(test(new URL(shop))), close:async()=>popupClosed++};
 const page={
  async goto(url) {assert.equal(url,origin+'/products');return {status:()=>status};},
  url:()=>navigated,
  getByText:()=>({first:()=>({isVisible:async()=>challenge})}),
  locator:()=>({first:()=>({isVisible:async()=>false})}),
  getByRole(role,{name,exact}) {
   assert.equal(role,'button');assert.equal(exact,true);
   if(name==='مشاهده فروشگاه') return {waitFor:async()=>{},click:async()=>clicks++};
   assert.equal(name,'محصول جدید');return {isVisible:async()=>products};
  },
  async waitForEvent(name) {assert.equal(name,'popup');return popup;},
  async close() {closed++;},
 };
 return {context:{newPage:async()=>page}, stats:()=>[clicks,closed,popupClosed]};
}
test('requires a live products panel and exact store identity',async()=>{
 const good=fixture();
 assert.deepEqual(await inspectDigifyBrowserSession(good.context,expected),{status:'verified'});
 assert.deepEqual(good.stats(),[1,1,1]);
 assert.equal((await inspectDigifyBrowserSession(fixture({shop:'https://bookstore.example.other/'}).context,expected)).status,'store-mismatch');
 assert.equal((await inspectDigifyBrowserSession(fixture({products:false}).context,expected)).status,'unavailable');
 assert.equal((await inspectDigifyBrowserSession(good.context,'https://name:pass@bookstore.example/')).status,'store-unverified');
});
test('does not click when a fresh login, challenge, or denied page is encountered',async()=>{
 for(const [input,expectedResult] of [
  [{navigated:origin+'/auth'},'interactive-login-required'],
  [{navigated:'https://login.example/'},'interactive-login-required'],
  [{challenge:true},'interactive-login-required'],
  [{status:403},'unavailable'],
 ]) {
  const f=fixture(input);
  assert.equal((await inspectDigifyBrowserSession(f.context,expected)).status,expectedResult);
  assert.deepEqual(f.stats(),[0,1,0]);
 }
});
test('persistent browser profiles are isolated, stable between jobs, and locked during use',async()=>{
 const profileRoot=await mkdtemp(join(tmpdir(),'apu-profile-'));
 const paths=[];
 const browser={launchPersistentContext:async(path,opts)=>{
  assert.equal(opts.acceptDownloads,false);
  paths.push(path);return {close:async()=>{}};
 }};
 const pilot=createDigifyBrowserPilot({chromium:browser,profileRoot,profileKey:randomBytes(32).toString('base64')});
 try {
  await pilot.withProfile({accountId:id,credentialRevision},async()=>{
   await assert.rejects(pilot.withProfile({accountId:id,credentialRevision},async()=>{}),/busy/);
  });
  await pilot.withProfile({accountId:id,credentialRevision},async()=>{});
  await pilot.withProfile({accountId:other,credentialRevision},async()=>{});
  await pilot.withProfile({accountId:id,credentialRevision:other},async()=>{});
  await assert.rejects(pilot.withProfile({accountId:'../invalid',credentialRevision},async()=>{}),/Invalid/);
  assert.deepEqual([paths[0]===paths[1],paths[1]===paths[2],paths[0]===paths[3]],[true,false,false]);
  assert.ok((await readdir(profileRoot)).every(x=>/^[a-f0-9]{64}$/.test(x)));
 } finally {await rm(profileRoot,{recursive:true,force:true});}
});

test('connection proof requires a second successful browser inspection after closing and reopening', async () => {
 const profileRoot=await mkdtemp(join(tmpdir(),'apu-restart-proof-'));
 const profileKey=randomBytes(32).toString('base64');
 try {
  for(const [visits,expectedResult,launches] of [
   [[{},{}],{status:'verified',stage:'reopened'},2],
   [[{},{navigated:origin+'/auth'}],{status:'interactive-login-required',stage:'reopened'},2],
   [[{},{shop:'https://other-bookstore.example/'}],{status:'store-mismatch',stage:'reopened'},2],
   [[{challenge:true}],{status:'interactive-login-required',stage:'initial'},1],
  ]) {
   let opened=0,closed=0;
   const browser={launchPersistentContext:async()=>{
    const f=fixture(visits[opened++]||{});
    return {...f.context,close:async()=>{closed++;}};
   }};
   const pilot=createDigifyBrowserPilot({chromium:browser,profileRoot,profileKey});
   assert.deepEqual(await pilot.verifyAfterRestart({
    accountId:id,credentialRevision,expectedWebsite:expected,
   }),expectedResult);
   assert.equal(opened,launches);
   assert.equal(closed,launches);
  }
 } finally {await rm(profileRoot,{recursive:true,force:true});}
});

test('Chromium receives only browser settings and refuses a redirected enrollment',async()=>{
 const profileRoot=await mkdtemp(join(tmpdir(),'apu-enroll-'));
 const chromium={async launchPersistentContext(path,options){
  assert.equal(options.chromiumSandbox,true);
  assert.equal(options.headless,false);
  assert.equal(Object.hasOwn(options.env,'APU_BROWSER_PROFILE_KEY'),false);
  assert.equal(Object.hasOwn(options.env,'SUPABASE_SERVICE_ROLE_KEY'),false);
  const page={
   route:async()=>{},
   goto:async()=>({ok:()=>true}),
   url:()=> 'https://other.example/auth',
  };
  return {newPage:async()=>page,close:async()=>{}};
 }};
 try {
  const pilot=createDigifyBrowserPilot({chromium,profileRoot,profileKey:randomBytes(32).toString('base64'),interactive:true});
  await assert.rejects(pilot.withProfile({accountId:id,credentialRevision},
   ({openOfficialLogin})=>openOfficialLogin()),/operator review/);
 } finally {await rm(profileRoot,{recursive:true,force:true});}
});
