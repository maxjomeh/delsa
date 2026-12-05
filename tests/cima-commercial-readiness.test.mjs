import test from 'node:test';
import assert from 'node:assert/strict';
import {crmSubscription,connectionState,connectionRecovery,readCrmEntitlement} from '../lib/crm/commercial-readiness.mjs';

const start='2026-12-01T10:00:00Z',end='2026-12-03T10:00:00Z';
const plan={store_products:{service_code:'crm'},starts_at:start,expires_at:end};

test('CRM activation and expiration use exact instants and ignore unrelated products',()=>{
 assert.equal(crmSubscription([{...plan,store_products:{service_code:'apu'}}],Date.parse(start)).state,'inactive');
 assert.equal(crmSubscription([plan],Date.parse(start)-1).state,'upcoming');
 assert.equal(crmSubscription([plan],Date.parse(start)).state,'active');
 assert.equal(crmSubscription([plan],Date.parse(end)-1).state,'active');
 assert.equal(crmSubscription([plan],Date.parse(end)).state,'expired');
 assert.equal(crmSubscription([plan,{...plan,starts_at:end,expires_at:'2026-12-20T10:00:00Z'}],Date.parse(end)).state,'active');
});

test('first connection, reconnect and provider errors are distinct from an active Instagram account',()=>{
 const data={enabled:true,entitled:true,profileReady:true,accounts:[]};
 const state=changes=>connectionState({data:{...data,...changes}});
 assert.equal(state({}),'first');
 assert.equal(state({accounts:[{platform:'whatsapp',connected:true}]}),'first');
 assert.equal(state({accounts:[{platform:'instagram',connected:false}]}),'reconnect');
 assert.equal(state({accounts:[{platform:'instagram',connected:true}]}),'connected');
 assert.equal(state({enabled:false}),'disabled');
 assert.equal(state({enabled:false,entitled:false}),'restricted');
 assert.equal(connectionState({data,error:'503'}),'unavailable');
 assert.notEqual(connectionRecovery(401),connectionRecovery(403));
});

test('subscription cards distinguish scheduled activation, final-day access and expiry',async()=>{
 const {subscriptionPeriod}=await import('../lib/crm/commercial-readiness.mjs');
 assert.equal(subscriptionPeriod(plan,Date.parse(start)-1),'upcoming');
 assert.equal(subscriptionPeriod(plan,Date.parse(end)-1),'active');
 assert.equal(subscriptionPeriod(plan,Date.parse(end)),'expired');
 assert.equal(subscriptionPeriod({...plan,expires_at:'invalid'},Date.parse(end)),'unavailable');
});

test('renewal restores CRM access only after a successful entitlement check',async()=>{
 const results=[{data:false},new Error('offline'),{data:true,error:{message:'failure'}},{data:true}];
 const db={rpc:async name=>{
  assert.equal(name,'has_active_crm');
  const result=results.shift();
  if(result instanceof Error)throw result;
  return result;
 }};
 for(const expected of ['denied','unavailable','unavailable','active']){
  assert.equal(await readCrmEntitlement(db),expected);
 }
});

test('WhatsApp connections and reconnects are independent of Instagram',()=>{
 const instagram={platform:'instagram',connected:true};
 const whatsapp={platform:'whatsapp',connected:true};
 const state=(accounts,platform)=>connectionState({data:{enabled:true,entitled:true,accounts}},platform);
 assert.equal(state([whatsapp]),'first');
 assert.equal(state([instagram],'whatsapp'),'first');
 assert.equal(state([instagram,whatsapp],'whatsapp'),'connected');
 assert.equal(state([instagram,{...whatsapp,needsReconnect:true}],'whatsapp'),'reconnect');
});
