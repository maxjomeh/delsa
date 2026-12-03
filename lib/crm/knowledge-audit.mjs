// Deterministic owner-facing knowledge QA. Reports possible issues; never changes approval,
// sends messages, or decides whether CIMA may answer automatically.
import {answerKey, questionKey} from './persian-knowledge.mjs';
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
  const key=questionKey(item.question);
  if(!key||!answerKey(item.answer)||(item.expires_at&&expires===null))continue;
  if(!byQuestion.has(key))byQuestion.set(key,[]);
  byQuestion.get(key).push(item);
 }
 for(const rows of byQuestion.values()){
  for(const item of rows){
   const related=rows.filter(r=>r.id!==item.id&&answerKey(r.answer)!==answerKey(item.answer)).map(r=>r.id);
   if(related.length)issues.push({kind:'conflict',id:item.id,title:item.title,question:item.question,related});
  }
 }
 const counts={conflict:0,expired:0,expiring:0,review_age:0};
 for(const issue of issues)counts[issue.kind]++;
 return {issues,counts,checked:active.length};
}
