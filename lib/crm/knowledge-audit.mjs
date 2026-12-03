// Deterministic owner-facing knowledge QA. Reports possible issues; never changes approval,
// sends messages, or decides whether CIMA may answer automatically.
const text=value=>String(value??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200d\u064b-\u065f]/g,' ').replace(/[\p{P}\p{S}]/gu,' ').replace(/\s+/g,' ').trim().toLocaleLowerCase('fa-IR');
const parsed=value=>{const ms=Date.parse(value||'');return Number.isFinite(ms)?ms:null;};
export function auditKnowledge(entries=[],{now=Date.now(),expiringDays=30,reviewDays=180}={}){
 const byQuestion=new Map(),issues=[];
 const active=entries.filter(item=>item&&item.status==='approved');
 for(const item of active){
  const expires=parsed(item.expires_at);
  const approvedAt=parsed(item.approved_at);
  if(expires!==null&&expires<=now){
   issues.push({kind:'expired',id:item.id,title:item.title,at:item.expires_at});
   continue; // An expired source must not count as a live conflicting answer.
  }
  if(expires!==null&&expires-now<=expiringDays*86400000){
   issues.push({kind:'expiring',id:item.id,title:item.title,at:item.expires_at});
  }else if(approvedAt!==null&&now-approvedAt>=reviewDays*86400000){
   issues.push({kind:'review_age',id:item.id,title:item.title,at:item.approved_at});
  }
  const key=text(item.question);
  if(!key)continue;
  if(!byQuestion.has(key))byQuestion.set(key,[]);
  byQuestion.get(key).push(item);
 }
 for(const rows of byQuestion.values()){
  if(rows.length<2||new Set(rows.map(r=>text(r.answer))).size<2)continue;
  // Exact normalized question, different approved answers: warning, not an automatic rejection.
  for(const item of rows){
   issues.push({kind:'conflict',id:item.id,title:item.title,question:item.question,related:rows.filter(r=>r.id!==item.id).map(r=>r.id)});
  }
 }
 const counts={conflict:0,expired:0,expiring:0,review_age:0};
 for(const issue of issues)counts[issue.kind]++;
 return {issues,counts,checked:active.length};
}
