import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {historyStartAction,stepHistorySync} from '../lib/crm/history-sync-client.mjs';
import {publicAccount} from '../lib/crm/zernio.mjs';

const queued=[{status:'queued'}];

test('a concurrent history lease ends the browser batch without polling the provider',async()=>{
 let calls=0;
 const result=await stepHistorySync(queued,async()=>{calls++;return {jobs:[{status:'running'}],idle:true};});
 assert.equal(result.state,'leased');
 assert.equal(calls,1);
});

test('history steps are bounded and resumable; finished or aborted jobs do not step again',async()=>{
 let calls=0;
 const step=async()=>{calls++;return {jobs:queued};};
 assert.equal((await stepHistorySync(queued,step)).state,'paused');
 assert.equal(calls,24);
 assert.equal((await stepHistorySync([{status:'complete'}],step)).state,'done');
 const controller=new AbortController();controller.abort();
 assert.equal((await stepHistorySync(queued,step,{signal:controller.signal})).state,'stopped');
 assert.equal(calls,24);
});

test('reconnect and inactive provider flags take precedence over a stale connected status',()=>{
 const id='aaaaaaaaaaaaaaaaaaaaaaaa',profile='bbbbbbbbbbbbbbbbbbbbbbbb';
 const account={_id:id,profileId:profile,platform:'instagram',status:'connected'};
 assert.equal(publicAccount(account,profile).connected,true);
 assert.equal(publicAccount({...account,isActive:false},profile).connected,false);
 assert.equal(publicAccount({...account,isActive:true,needsReconnect:true},profile).connected,false);
 assert.equal(publicAccount({...account,isActive:true,needsReconnection:true},profile).needsReconnect,true);
 assert.equal(publicAccount(account,id),null);
});

test('sync does not reset a leased job or start provider work on mount',()=>{
 const route=readFileSync('app/api/crm/zernio/history/route.js','utf8');
 const panel=readFileSync('components/crm/HistorySyncPanel.js','utf8');
 assert.match(route,/publicAccount\(account,profileId\)/);
 assert.match(route,/\.eq\('status',existing\.status\)/);
 assert.match(route,/\.eq\('lease_token',job\.lease_token\)/);
 const mount=panel.slice(panel.indexOf(' useEffect('),panel.indexOf(' async function train'));
 assert.match(mount,/fetcher\(null,controller\.signal\)/);
 assert.doesNotMatch(mount,/fetcher\('start'|fetcher\('step'|api\/crm\/intelligence/);
});

test('owner-approved reply preflight refuses a sender that must reconnect before queueing',async()=>{
 const {runInNewContext}=await import('node:vm');
 const ts=(await import('typescript')).default;
 const profile='bbbbbbbbbbbbbbbbbbbbbbbb',account='aaaaaaaaaaaaaaaaaaaaaaaa';
 const review='00000000-0000-0000-0000-000000000001';
 const {profileIdValid}=await import('../lib/crm/zernio.mjs');
 let prepareCalls=0,providerCalls=0;
 const db={from:table=>({select:()=>({eq:()=>query})})};
 const query={eq(){return this;},maybeSingle:async()=>({data:{id:review,channel:'instagram',conversation_version:2,state:'drafting',account_id:account,profile_id:profile}})};
 const mocks={
  'next/server':{NextResponse:{json:(body,options)=>({body,...options})}},
  '../../../../../lib/supabase/server':{createClient:async()=>({
   auth:{getUser:async()=>({data:{user:{id:'tenant'}}})},
   rpc:async name=>{if(name==='has_active_crm')return {data:true};prepareCalls++;throw Error('must not queue');}
  })},
  '../../../../../lib/crm/instagram':{serverDatabase:()=>db},
  '../../../../../lib/crm/zernio.mjs':{profileIdValid,publicAccount,zernioRequest:async method=>{
   providerCalls++;assert.equal(method,'GET');
   return {accounts:[{_id:account,profileId:profile,platform:'instagram',isActive:true,needsReconnection:true}]};
  }}
 };
 const module={exports:{}};
 const route=readFileSync('app/api/crm/reviews/send/route.js','utf8');
 runInNewContext(ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{
  module,exports:module.exports,require:name=>mocks[name],URL,process:{env:{ZERNIO_CONNECT_ENABLED:'true',ZERNIO_API_KEY:'synthetic'}}
 });
 const request=new Request('https://example.test/api/crm/reviews/send',{method:'POST',
  headers:{origin:'https://example.test','content-type':'application/json'},
  body:JSON.stringify({action:'send',id:review,version:2,text:'Synthetic owner-approved reply'})});
 const result=await module.exports.POST(request);
 assert.equal(result.status,409);
 assert.equal(result.body.error,'instagram_sender_not_connected');
 assert.equal(providerCalls,1);
 assert.equal(prepareCalls,0);
});


test('history retry preserves completed accounts even when another account has pending work',()=>{
 const complete={status:'complete'},error={status:'error'};
 assert.equal(historyStartAction([complete,error,...queued]),'retry');
 assert.equal(historyStartAction([complete,...queued]),null);
 assert.equal(historyStartAction([complete]),'start');
 const route=readFileSync('app/api/crm/zernio/history/route.js','utf8');
 assert.match(route,/if\(body.action==='retry'&&existing\?\.status!=='error'\)continue;/);
});

 test('failed or missing history jobs never report successful completion',async()=>{
 const step=async()=>({jobs:[{status:'error'}],idle:true});
 assert.equal((await stepHistorySync(queued,step)).state,'failed');
 assert.equal((await stepHistorySync([{status:'complete'},{status:'error'}],step)).state,'failed');
 assert.equal((await stepHistorySync([],step)).state,'unavailable');
 assert.equal((await stepHistorySync([{status:'unknown'}],step)).state,'unavailable');
 });
