import test from 'node:test';
import assert from 'node:assert/strict';
import {proactiveRecommendations as recommend} from '../lib/crm/proactive.mjs';
const now=Date.parse('2026-12-03T12:00:00Z'),at=h=>new Date(now-h*3600000).toISOString();
const customer={id:'c',name:'Customer',status:'active'};
const offer={id:'l',customer_id:'c',stage:'offered'};
const msg={id:'m',customer_id:'c',direction:'outbound',kind:'offer',occurred_at:at(48)};
test('followup respects configured delay and scheduled task',()=>{
 const f={customers:[customer],leads:[offer],interactions:[msg]};
 assert.equal(recommend(f,now)[0].kind,'offer_followup');
 assert.equal(recommend({...f,settings:{followup_hours:72}},now)[0].kind,'open_lead');
 assert.equal(recommend({...f,tasks:[{customer_id:'c',status:'scheduled',due_at:at(-2)}]},now)[0].kind,'open_lead');
});
test('opt-out and closed customers excluded',()=>{
 for(const patch of [{do_not_contact:true},{status:'closed'}])assert.deepEqual(recommend({customers:[{...customer,...patch}],leads:[offer]},now),[]);
});
test('inbound reply takes precedence, equal-time conflicting directions do not imply reply',()=>{
 const inbound={...msg,id:'i',direction:'inbound',occurred_at:at(1)};
 const f={customers:[customer],leads:[offer],interactions:[msg,inbound]};
 assert.equal(recommend(f,now)[0].kind,'reply');
 assert.equal(recommend({...f,interactions:[msg,{...inbound,occurred_at:msg.occurred_at}]},now)[0].kind,'open_lead');
});
test('future and note activity ignored; completed sales not treated as open',()=>{
 assert.deepEqual(recommend({customers:[customer],interactions:[{...msg,direction:'inbound',occurred_at:at(-1)},{...msg,direction:'inbound',kind:'note'}],leads:[{...offer,stage:'won'}]},now),[]);
});
