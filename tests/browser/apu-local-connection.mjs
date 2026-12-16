import {DatabaseSync} from 'node:sqlite';
import {createDigifyBrowserPilot} from '../../lib/apu/digify-browser-pilot.mjs';
// Run with APU_CHROMIUM_PATH pointing to a locally installed Chromium.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {build}=require('esbuild');
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,rename,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const phase=process.argv[2];
if(phase && !['prepare','restore'].includes(phase))throw new Error('Invalid phase');
const restoring=phase==='restore';
const root=phase?'/mnt/apu/test/fixture-state':await mkdtemp(join(tmpdir(),'apu-browser-test-'));
if(phase==='prepare')await mkdir(root,{mode:0o700});
const profiles=join(root,'profiles');
const servers=[];
async function serve(handler){
 const server=createServer(handler);
 await new Promise(resolve=>server.listen(phase?18400+servers.length:0,'127.0.0.1',resolve));
 servers.push(server);
 return 'http://127.0.0.1:'+server.address().port;
}
let browser;
try{
 const shop=await serve((req,res)=>res.end('Fixture bookstore'));
 let scenario,visits,token;
 const panel=await serve(async(req,res)=>{
  res.setHeader('Content-Type','text/html; charset=utf-8');
  if(req.url==='/auth'&&req.method==='POST'){
   assert.equal(restoring,false);
   let body='';for await(const chunk of req)body+=chunk;
   assert.equal(body,'username=fixture&password=synthetic');
   token=randomUUID();
   res.writeHead(303,{'Set-Cookie':'sid='+token+'; Max-Age=600; HttpOnly; SameSite=Strict','Location':'/products'});return res.end();
  }
  if(req.url==='/auth')return res.end('<form method="post"><label>Username<input name="username"></label><label>Password<input name="password" type="password"></label><button>Sign in</button></form>');
  if(req.url!=='/products')return res.end();
  visits++;
  if(!req.headers.cookie?.includes('sid='+token)||(scenario==='expired'&&visits>=3)){
   res.writeHead(303,{Location:'/auth'});return res.end();
  }
  if(scenario==='challenge'&&visits>=3)return res.end('کد تأیید');
  if(scenario==='otp'&&visits>=3)res.write('<input autocomplete="one-time-code">');
  if(scenario==='lateChallenge'&&visits>=3)
   res.write('<script>document.addEventListener("click",()=>document.body.append("کد تأیید"))</script>');
  const storefront=scenario==='wrong'&&visits>=3?panel:shop;
  res.end('<button>محصول جدید</button><button onclick="window.open(\''+storefront+'\')">مشاهده فروشگاه</button>');
 });
 Object.assign(process.env,{APU_BROWSER_FIXTURE_ORIGIN:panel,APU_BROWSER_FIXTURE_STORE_ORIGIN:shop,
  APU_BROWSER_PROFILE_ROOT:profiles,APU_BROWSER_PROFILE_KEY:randomBytes(32).toString('base64'),
  PLATFORM_CREDENTIALS_ENCRYPTION_KEY:randomBytes(32).toString('base64'),NEXT_PUBLIC_SUPABASE_URL:panel,SUPABASE_SERVICE_ROLE_KEY:'synthetic'});
 // Bundle the production component and route. Substitute the database boundary only.
 const shared={bundle:true,write:false,logLevel:'silent'};
 const js=(await build({...shared,stdin:{contents:"import React from 'react';import {createRoot} from 'react-dom/client';import Form from './components/ApuDigifySignIn.js';createRoot(document.body).render(<Form/>);",resolveDir:process.cwd(),loader:'jsx'},loader:{'.js':'jsx'},jsx:'automatic'})).outputFiles[0].text;
 const db=new DatabaseSync(join(root,'pilot.sqlite'));
 const account='00000000-0000-4000-8000-000000000001';
 if(!restoring)db.exec('CREATE TABLE fixtures (kind TEXT, owner TEXT, value TEXT NOT NULL, PRIMARY KEY(kind,owner))');
 const put=db.prepare('INSERT OR REPLACE INTO fixtures VALUES(?,?,?)');
 const get=db.prepare('SELECT value FROM fixtures WHERE kind=? AND owner=?');
 const seed=(kind,value)=>put.run(kind,account,JSON.stringify(value));
 seed('apu_customer_setup',{platform:'digify'});seed('customer_stores',{website:shop});seed('active',true);
 const mockDb={auth:{getUser:async()=>({data:{user:{id:account}}})},
  rpc:async()=>({data:JSON.parse(get.get('active',account).value)}),
  from(table){return {select(){return this},eq(column,id){this.owner=id;return this},async maybeSingle(){
   return {data:JSON.parse(get.get(table,this.owner)?.value??'null')};},
   async upsert(row){put.run(table,row.user_id,JSON.stringify(row));return {}}};}};
 globalThis.apuFixtureDb=mockDb;
 const route=(await build({...shared,entryPoints:['app/api/apu/digify-credentials/route.js'],platform:'node',format:'cjs',packages:'external',plugins:[{name:'fixture-db',setup(b){
  b.onResolve({filter:/lib\/supabase\/server$|^@supabase\/supabase-js$/},()=>({path:'db',namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const createClient=()=>globalThis.apuFixtureDb;'}));
 }}]})).outputFiles[0].text;
 const mod={exports:{}};new Function('require','module','exports',route)(createRequire(import.meta.url),mod,mod.exports);
 const app=await serve(async(req,res)=>{
  if(req.url==='/bundle.js'){res.setHeader('Content-Type','application/javascript');return res.end(js);}
  if(req.url!=='/api/apu/digify-credentials'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<body><script src="/bundle.js"></script>');}
  let body='';for await(const chunk of req)body+=chunk;
  const request=new Request(app+req.url,{method:req.method,headers:req.headers,body:body||undefined});
  const result=await mod.exports[req.method](request);
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(await result.text());
 });
 browser=await chromium.launch({executablePath:process.env.APU_CHROMIUM_PATH});
 const page=await browser.newPage();
 if(!restoring){
 await page.goto(app);
 for(scenario of ['success','wrong','expired','challenge','lateChallenge','otp']){
  visits=0;
  await page.getByLabel('نام کاربری دیجی‌فای').fill('fixture');
  await page.getByLabel('رمز عبور دیجی‌فای').fill('synthetic');
  const reply=page.waitForResponse(r=>r.request().method()==='POST');
  await page.getByRole('button',{name:'اتصال به فروشگاه'}).click();
  const result=await (await reply).json();assert.equal(result.session,scenario==='success'?'connected':'unverified',scenario);
  await page.getByText(scenario==='success'?'نشست فعال دیجی‌فای تأیید شده.':'اطلاعات ورود ذخیره شده؛ ورود به دیجی‌فای هنوز تأیید نشده.',{exact:true}).waitFor();
  assert.equal(visits,3);console.log(scenario,result.session);
  if(scenario==='success'){
   await page.reload();
   await page.getByText('نشست فعال دیجی‌فای تأیید شده.',{exact:true}).waitFor();
   assert.equal(visits,5);
  }
 }
 }else{
  token=JSON.parse(get.get('synthetic-token',account).value);
  process.env.APU_BROWSER_PROFILE_KEY=JSON.parse(get.get('synthetic-key',account).value);
 }
 // Exercise the passwordless form and actual child process against the same disk profile.
 scenario='success';visits=0;
 const revision=JSON.parse(get.get('apu_digify_secrets',account).value).credential_revision;
 Object.assign(process.env,{NODE_ENV:'test',APU_PILOT_ACCOUNT_ID:account,APU_PILOT_REVISION:revision,APU_PILOT_WEBSITE:shop});
 const pilot=createDigifyBrowserPilot({chromium,profileRoot:profiles,profileKey:process.env.APU_BROWSER_PROFILE_KEY,
  executablePath:process.env.APU_CHROMIUM_PATH,fixtureOrigin:panel,fixtureStoreOrigin:shop});
 if(!restoring)await pilot.withProfile({accountId:account,credentialRevision:revision},({signIn})=>signIn({username:'fixture',password:'synthetic'}));
 if(phase==='prepare'){
  seed('synthetic-token',token);
  seed('synthetic-key',process.env.APU_BROWSER_PROFILE_KEY);
  db.close();
  console.log('Prepared synthetic fixture');
 }else{
 await page.goto(app);
 const button=page.getByRole('button',{name:'اتصال به فروشگاه'});
 await page.getByText('نشست فعال دیجی‌فای تأیید شده.',{exact:true}).waitFor();
 assert.equal(await page.locator('input[type=password]').count(),0);
 // Model replacing the worker's filesystem while retaining its private profile volume.
 // Each click starts a new OS process. SQLite, the fixture shop and the browser stay up.
 const retained=join(root,'offline-profiles');
 await rename(profiles,retained);
 async function checkWithFreshWorker(expected){
  visits=0;
  const reply=page.waitForResponse(r=>r.request().method()==='POST');
  await button.click();
  const result=await reply;
  assert.deepEqual(result.request().postDataJSON(),{action:'verify'});
  assert.deepEqual(await result.json(),{session:expected});
  await page.getByText(expected==='connected'?'نشست فعال دیجی‌فای تأیید شده.':'نشست فروشگاه تأیید نشده است.',{exact:true}).waitFor();
  assert.equal(visits,expected==='connected'?2:1);
 }
 await checkWithFreshWorker('unverified');
 await rename(profiles,join(root,'empty-worker-profiles'));
 await rename(retained,profiles);
 await checkWithFreshWorker('connected');
 console.log('fresh worker: empty storage unverified; retained private storage connected');
 for(scenario of ['success','wrong','expired','challenge','lateChallenge','otp']){
  visits=1;
  const reply=page.waitForResponse(r=>r.request().method()==='POST');
  await button.click();
  assert.equal((await (await reply).json()).session,scenario==='success'?'connected':'unverified');
  assert.equal(visits,3);
  console.log('worker + SQLite:',scenario);
 }
 for(const [kind,value,expected] of [
  ['customer_stores',{website:panel},'unverified'],
  ['apu_digify_secrets',{credential_revision:revision,revoked_at:new Date().toISOString()},'reconnect-required'],
 ]){
  seed(kind,value);visits=0;
  const reply=page.waitForResponse(r=>r.request().method()==='POST');await button.click();
  assert.equal((await (await reply).json()).session,expected);assert.equal(visits,0);
 }
 seed('active',false);
 const forbidden=page.waitForResponse(r=>r.request().method()==='POST');
 await button.click();assert.equal((await forbidden).status(),403);
 db.close();
 }

}finally{
 await browser?.close();
 for(const server of servers)server.close();
 if(!phase)await rm(root,{recursive:true,force:true});
}
