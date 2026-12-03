// Provider acceptance is evidence of a human send, not proof of customer satisfaction.
export function dryRunEvidence({tenantId,topicId,decisions=[],outbox=[],knowledge=[],now=Date.now()}){
 const key=r=>JSON.stringify([r.review_id,r.customer_id,r.conversation_version]);
 const sends=new Map(outbox.filter(r=>r.tenant_id===tenantId).map(r=>[key(r),r]));
 const entries=new Map(knowledge.filter(k=>k.tenant_id===tenantId&&k.status==='approved'&&(!k.expires_at||Date.parse(k.expires_at)>now)).map(k=>[k.id,k]));
 const independent=new Map();
 for(const d of decisions){
  if(d.tenant_id!==tenantId||d.topic_id!==topicId||d.mode!=='dry_run'||d.status!=='dry_run'||!d.customer_id)continue;
  const h=sends.get(key(d)),k=entries.get(d.knowledge_entry_id);
  if(!h||!k||k.revision!==d.knowledge_revision||!d.answer_text?.trim()||d.answer_text.trim()!==k.answer?.trim())continue;
  if(h.actor!=='human'||h.status!=='accepted'||h.attempt_count!==1||!h.provider_message_id?.trim()||!h.body?.trim())continue;
  const [a,b,c]=[d.created_at,h.requested_at,h.sent_at].map(Date.parse);
  if(![a,b,c].every(Number.isFinite)||a>=b||b>c||c>now||c-a>23*3600000||now-c>90*86400000)continue;
  const outcome=h.body.trim()===d.answer_text.trim()?'accepted':'rejected';
  const prior=independent.get(d.customer_id);
  if(!prior||prior.outcome==='accepted'&&outcome==='rejected'||prior.outcome===outcome&&c>prior.at)
   independent.set(d.customer_id,{outcome,at:c,interactionId:d.id,source:'prospective_delivery'});
 }
 return [...independent.values()];
}
