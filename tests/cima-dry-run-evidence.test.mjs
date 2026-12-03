import test from 'node:test';
import assert from 'node:assert/strict';
import {dryRunEvidence} from '../lib/crm/dry-run-evidence.mjs';
const now=Date.parse('2026-12-03T12:00:00Z'),at=m=>new Date(now-m*60000).toISOString();
const fixture=()=>({now,tenantId:'t',topicId:'p',knowledge:[{tenant_id:'t',id:'k',revision:2,status:'approved',answer:'Hello'}],decisions:[{id:'d',tenant_id:'t',topic_id:'p',review_id:'r',customer_id:'c',conversation_version:1,mode:'dry_run',status:'dry_run',knowledge_entry_id:'k',knowledge_revision:2,answer_text:'Hello',created_at:at(10)}],outbox:[{tenant_id:'t',review_id:'r',customer_id:'c',conversation_version:1,actor:'human',status:'accepted',attempt_count:1,provider_message_id:'receipt',body:'Hello',requested_at:at(5),sent_at:at(4)}]});
test('exact prospective human send is accepted, changed answer rejected',()=>{
 const f=fixture();assert.equal(dryRunEvidence(f)[0].outcome,'accepted');
 f.outbox[0].body='Different';assert.equal(dryRunEvidence(f)[0].outcome,'rejected');
});
test('unverified, stale, cross-tenant or retrospective sends do not qualify',()=>{
 for(const patch of [{tenant_id:'other'},{actor:'cima_auto'},{status:'unknown'},{provider_message_id:null},{attempt_count:0},{conversation_version:2},{requested_at:at(11)},{sent_at:at(-1)}]){
 const f=fixture();Object.assign(f.outbox[0],patch);assert.deepEqual(dryRunEvidence(f),[],JSON.stringify(patch));
 }
 const f=fixture();f.knowledge[0].revision++;assert.deepEqual(dryRunEvidence(f),[]);
});
test('one customer contributes one conservative outcome',()=>{
 const f=fixture();f.decisions.push({...f.decisions[0],id:'d2',review_id:'r2'});f.outbox.push({...f.outbox[0],review_id:'r2',body:'Different'});
 const rows=dryRunEvidence(f);assert.equal(rows.length,1);assert.equal(rows[0].outcome,'rejected');
});
