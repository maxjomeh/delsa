// Read-only recommendations from recorded CRM activity. Scores are priorities, not conversion probabilities.
const H=3600000;
const time=v=>Date.parse(v);
const valid=(v,now)=>Number.isFinite(time(v))&&time(v)<=now;
export function proactiveRecommendations({customers=[],interactions=[],leads=[],orders=[],tasks=[],settings={}}={},now=Date.now()){
 const hours=Number(settings.followup_hours);
 const delay=(Number.isFinite(hours)&&hours>=1&&hours<=720?hours:24)*H;
 const latest=new Map(),ambiguous=new Set();
 for(const m of interactions){
  const at=m.occurred_at||m.created_at;
  if(!m.customer_id||!['inbound','outbound'].includes(m.direction)||m.kind==='note'||!valid(at,now))continue;
  const old=latest.get(m.customer_id),t=time(at);
  if(!old||t>old.at){latest.set(m.customer_id,{...m,at:t});ambiguous.delete(m.customer_id);}
  else if(t===old.at&&old.direction!==m.direction)ambiguous.add(m.customer_id);
 }
 const group=rows=>{const map=new Map();for(const r of rows){if(!r.customer_id)continue;const list=map.get(r.customer_id)||[];list.push(r);map.set(r.customer_id,list);}return map;};
 const leadGroups=group(leads),taskGroups=group(tasks),orderGroups=group(orders);
 const result=[];
 for(const c of customers){
  if(!c.id||c.do_not_contact||c.status==='closed')continue;
  const m=latest.get(c.id);
  const ownLeads=(leadGroups.get(c.id)||[]).filter(l=>['new','qualified','offered'].includes(l.stage));
  const pending=(taskGroups.get(c.id)||[]).filter(t=>t.status==='scheduled');
  const due=pending.filter(t=>valid(t.due_at,now)).sort((a,b)=>time(a.due_at)-time(b.due_at))[0];
  const order=(orderGroups.get(c.id)||[]).find(o=>o.status==='pending');
  const offered=ownLeads.find(l=>l.stage==='offered');
  let action;
  if(m?.direction==='inbound'&&!ambiguous.has(c.id))action={kind:'reply',priority:100,section:'reviews',sourceId:m.id};
  else if(due)action={kind:'due_task',priority:90,section:'tasks',sourceId:due.id};
  else if(order)action={kind:'pending_order',priority:80,section:'orders',sourceId:order.id};
  else if(!pending.length&&offered&&m?.direction==='outbound'&&!ambiguous.has(c.id)&&now-m.at>=delay)action={kind:'offer_followup',priority:70,section:'leads',sourceId:offered.id};
  else if(ownLeads.length)action={kind:'open_lead',priority:ownLeads.some(l=>l.stage==='qualified')?60:40,section:'leads',sourceId:ownLeads[0].id};
  if(action)result.push({...action,customerId:c.id,customerName:c.name||'',lastActivity:m?.at??null});
 }
 return result.sort((a,b)=>b.priority-a.priority||(a.lastActivity??0)-(b.lastActivity??0)||String(a.customerId).localeCompare(String(b.customerId)));
}
