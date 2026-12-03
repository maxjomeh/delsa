// Read-only prospective evidence. Owner approval is not proof of delivery.
import {assignTopic} from './topic-discovery.mjs';
import {matchAnswer} from './knowledge-match.mjs';
import {assessTopicRisk} from './topic-risk.mjs';

export function prospectiveEvidence({topic, feedback=[], candidates=[], messages=[], customers=[], knowledge=[], now=Date.now()}) {
 const byId=rows=>new Map(rows.map(row=>[row.id,row]));
 const cs=byId(candidates), ms=byId(messages), people=byId(customers);
 const independent=new Map();
 for(const f of feedback){
  const c=cs.get(f.candidate_id), m=ms.get(c?.source_message_id), person=people.get(c?.customer_id);
  if(!c||!m||!person||person.do_not_contact!==false||f.reviewer_id!==f.tenant_id||
    c.tenant_id!==f.tenant_id||m.tenant_id!==f.tenant_id||person.tenant_id!==f.tenant_id||
    c.review_id!==f.review_id||m.customer_id!==c.customer_id||m.direction!=='inbound'||m.kind!=='message'||
    c.kind!=='approved_faq'||!['useful','incorrect','edited'].includes(f.verdict))continue;
  const times=[m.occurred_at,c.created_at,f.created_at].map(Date.parse);
  if(times.some(t=>!Number.isFinite(t))||times[0]>=times[1]||times[1]>=times[2]||times[2]>now||now-times[2]>90*86400000)continue;
  if(topic.status!=='active'||topic.neverAuto||!assignTopic(m.body,[topic])||assessTopicRisk(m.body).blocks.length)continue;
  if(assessTopicRisk(c.suggestion).locked.length)continue;
  const match=matchAnswer({message:m.body,topic,knowledge:knowledge.filter(k=>!k.expires_at||Date.parse(k.expires_at)>now),now});
  if(match.status!=='matched'||c.suggestion?.trim()!==match.entry.answer?.trim()||
    c.cited_entries?.length!==1||c.cited_entries[0].id!==match.entry.id||c.cited_entries[0].revision!==match.entry.revision)continue;
  const outcome=f.verdict==='useful'?'accepted':f.verdict==='edited'?'edited':'rejected';
  const prior=independent.get(c.customer_id);
  const severity={accepted:0,edited:1,rejected:2};
  if(!prior||severity[outcome]>severity[prior.outcome]||(outcome===prior.outcome&&times[2]>prior.at))
   independent.set(c.customer_id,{outcome,at:times[2],interactionId:m.id,source:'prospective_review'});
 }
 return [...independent.values()];
}

 // Bounded reads fail closed rather than treating a partial sample as complete.
export async function loadProspectiveEvidence(db,tenant,topics,knowledge,now=Date.now()){
 const read=async q=>{const r=await q;if(r.error||!Array.isArray(r.data)||r.data.length>=1000)throw Error('prospective_unavailable');return r.data;};
 try{
 const feedback=await read(db.from('sima_copilot_feedback').select('tenant_id,candidate_id,review_id,reviewer_id,verdict,created_at').eq('tenant_id',tenant).eq('reviewer_id',tenant).gte('created_at',new Date(now-90*86400000).toISOString()).limit(1000));
 if(!feedback.length)return new Map();
 const candidates=await read(db.from('sima_response_candidates').select('id,tenant_id,review_id,customer_id,source_message_id,kind,suggestion,cited_entries,created_at').eq('tenant_id',tenant).in('id', [...new Set(feedback.map(f=>f.candidate_id))]).limit(1000));
 if(!candidates.length)return new Map();
 const [messages,customers]=await Promise.all([
 read(db.from('crm_interactions').select('id,tenant_id,customer_id,direction,kind,body,occurred_at').eq('tenant_id',tenant).in('id',[...new Set(candidates.map(c=>c.source_message_id))]).limit(1000)),
 read(db.from('crm_customers').select('id,tenant_id,do_not_contact').eq('tenant_id',tenant).in('id',[...new Set(candidates.map(c=>c.customer_id))]).limit(1000))
 ]);
 return new Map(topics.map(topic=>[topic.id,prospectiveEvidence({topic,feedback,candidates,messages,customers,knowledge,now})]));
 }catch{return new Map();}
}
