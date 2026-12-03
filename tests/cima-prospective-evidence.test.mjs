import test from 'node:test';
import assert from 'node:assert/strict';
import {prospectiveEvidence} from '../lib/crm/prospective-evidence.mjs';
import {topicConfidence} from '../lib/crm/topic-confidence.mjs';
import {world,T1} from './helpers/auto-fixture.mjs';
import {NOW,HOURS_REPLY} from './helpers/conversations.mjs';
import {toEngine} from '../lib/crm/topic-store.mjs';
function fixture(){
 const w=world({customers:2});
 const candidates=w.crm_interactions.map((m,i)=>({id:'p'+i,tenant_id:T1,customer_id:m.customer_id,review_id:'r'+(i+1),source_message_id:m.id,kind:'approved_faq',suggestion:HOURS_REPLY,cited_entries:[{id:'k1',revision:3}],created_at:new Date(NOW-120000).toISOString()}));
 const feedback=candidates.map(c=>({tenant_id:T1,reviewer_id:T1,candidate_id:c.id,review_id:c.review_id,verdict:'useful',created_at:new Date(NOW-60000).toISOString()}));
 return {topic:toEngine(w.sima_topics[0]),feedback,candidates,messages:w.crm_interactions,customers:w.crm_customers,knowledge:w.sima_knowledge_entries,now:NOW};
}
test('only independent customers count; a rejection overrides repeated approval',()=>{
 const f=fixture();
 assert.equal(prospectiveEvidence(f).length,2);
 f.feedback.push({...f.feedback[0],verdict:'incorrect'});
 const rows=prospectiveEvidence(f);
 assert.equal(rows.length,2);
 assert.equal(rows.find(r=>r.interactionId==='m1').outcome,'rejected');
 assert.equal(topicConfidence(rows,{now:NOW}).prospectiveSamples,2);
});
test('stale revision, cross-tenant source, reversed chronology, opt-out and generated text do not qualify',()=>{
 for(const change of [
 f=>f.knowledge[0].revision++,
 f=>f.topic.neverAuto=true,
 f=>f.topic.status='retired',
 f=>f.knowledge[0].expires_at='invalid',
 f=>f.knowledge[0].expires_at=new Date(NOW-1).toISOString(),
 f=>f.messages[0].tenant_id='other',
 f=>f.feedback[0].created_at=f.candidates[0].created_at,
 f=>f.customers[0].do_not_contact=true,
 f=>f.candidates[0].kind='llm_grounded',
 f=>f.candidates[0].suggestion='different'
 ]){const f=fixture();change(f);assert.ok(!prospectiveEvidence(f).some(r=>r.interactionId==='m1'));}
});
