import test from 'node:test';
import assert from 'node:assert/strict';
import {nextHistoryPage,verifyHistoryAccess} from '../lib/crm/zernio-history.mjs';

const account='a'.repeat(24), profile='b'.repeat(24);
const job={tenant_id:'tenant',account_id:account,profile_id:profile,queue_index:0,imported_messages:0,completed_conversations:0};
const conversation={id:'thread',accountId:account,participantId:'person'};
const message={id:'msg',direction:'incoming',message:'سلام',sentAt:'2026-12-03T11:00:00Z'};
const terminal={hasMore:false,nextCursor:null};
const more=nextCursor=>({hasMore:true,nextCursor});
const stub=response=>async()=>response;
const thread={...job,current_conversation:'thread',current_participant:conversation,conversation_queue:[conversation]};

test('malformed, incomplete and foreign pages cannot advance the scan',async()=>{
 for(const page of [{}, {data:[null],pagination:terminal},
  {data:[{...conversation,accountId:'foreign'}],pagination:terminal},
  {data:[],pagination:terminal,meta:{accountsFailed:1}}]){
  await assert.rejects(nextHistoryPage(job,stub(page)),{code:'UPSTREAM_CONVERSATIONS_INVALID'});
 }
 for(const page of [{}, {messages:[null],pagination:terminal},{messages:[{...message,accountId:'foreign'}],pagination:terminal}]){
  await assert.rejects(nextHistoryPage(thread,stub(page)),{code:'UPSTREAM_MESSAGES_INVALID'});
 }
 await assert.rejects(nextHistoryPage(job,stub({data:[]})),{code:'HISTORY_PAGINATION_INVALID'});
 assert.equal((await nextHistoryPage(job,stub({data:[],pagination:terminal}))).status,'complete');
});

test('both cursor chains detect nonconsecutive loops after a worker restarts',async()=>{
 let checkpoint=job;
 for(const cursor of ['A','B']){
  checkpoint={...checkpoint,...await nextHistoryPage(checkpoint,stub({data:[],pagination:more(cursor)}))};
 }
 await assert.rejects(nextHistoryPage(checkpoint,stub({data:[],pagination:more('A')})),{code:'HISTORY_PAGINATION_LOOP'});
 checkpoint=thread;
 for(const cursor of ['A','B']){
  const page=await nextHistoryPage(checkpoint,stub({messages:[message],pagination:more(cursor)}));
  checkpoint={...checkpoint,...page.patch};
 }
 await assert.rejects(nextHistoryPage(checkpoint,stub({messages:[],pagination:more('A')})),{code:'HISTORY_PAGINATION_LOOP'});
});

test('interruption before a checkpoint replays the same event with the same tenant and identity',async()=>{
 const read=stub({messages:[message],pagination:terminal});
 const first=await nextHistoryPage(thread,read);
 const replay=await nextHistoryPage(structuredClone(thread),read);
 assert.deepEqual(replay.events,first.events);
 assert.equal(first.events[0].tenant_id,job.tenant_id);
 assert.equal(first.patch.status,'complete');
});

test('expired subscriptions and revoked/mismatched senders block history access',async()=>{
 let entitled=false, profileId=profile, calls=0;
 const db={from(table){
  return {select(){return this;},eq(){return this;},lte(){return this;},gt(){return this;},
    limit:async()=>({data:entitled?[{}]:[]}),
    maybeSingle:async()=>{assert.equal(table,'crm_zernio_profiles');return {data:{profile_id:profileId}};}};
 }};
 const provider=async(method,path)=>{
  calls++;
  assert.equal(method,'GET');assert.equal(path,'/v1/accounts');
  return {accounts:[{_id:account,profileId:profile,platform:'instagram',isActive:true,needsReconnection:true}]};
 };
 await assert.rejects(verifyHistoryAccess(db,job,provider),{code:'HISTORY_SUBSCRIPTION_REQUIRED'});
 entitled=true; profileId='c'.repeat(24);
 await assert.rejects(verifyHistoryAccess(db,job,provider),{code:'HISTORY_RECONNECT_REQUIRED'});
 assert.equal(calls,0);
 profileId=profile;
 await assert.rejects(verifyHistoryAccess(db,job,provider),{code:'HISTORY_RECONNECT_REQUIRED'});
 assert.equal(calls,1);
});
