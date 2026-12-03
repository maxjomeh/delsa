import {NextResponse} from 'next/server';
import {createClient} from '../../../../lib/supabase/server';
import {serverDatabase} from '../../../../lib/crm/instagram';
import {copilotAction,currentCandidate,hidesSuggestion,openReview,reusableText,reviewedCandidateFields} from '../../../../lib/crm/copilot-learning.mjs';
import {readCandidate,readCopilotContext,readFeedback,readReview} from '../../../../lib/crm/copilot-store.mjs';
import {gapgptAvailable} from '../../../../lib/crm/cima-gapgpt.mjs';
import {requestGroundedGapGPT} from '../../../../lib/crm/cima-gapgpt-draft.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=30;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const respond=(body,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function owner(){
 const auth=await createClient();
 const {data:{user},error}=await auth.auth.getUser();
 if(error||!user)return {status:401};
 const {data,error:subError}=await auth.rpc('has_active_crm');
 return data===true&&!subError?{id:user.id,status:200}:{status:403};
}
function candidateMessage(candidate){
 if(candidate.reason_codes?.includes('CONFLICTING_APPROVED_KNOWLEDGE'))
  return 'پاسخ‌های تأییدشده برای این پرسش با هم ناسازگارند و باید بررسی شوند.';
 if(candidate.kind==='no_knowledge')return 'دانش تأییدشدهٔ کافی ثبت نشده است.';
 if(candidate.kind==='blocked')return 'به دلیل ریسک بالا پاسخ پیشنهادی نمایش داده نمی‌شود.';
 return 'پاسخ پیشنهادی صرفاً برای بررسی مدیر تولید شده است.';
}
async function presentation(db,tenant,review,context,candidate){
 const feedback=await readFeedback(db,tenant,review,candidate);
 const current=currentCandidate(candidate,review,context.decision);
 const action=copilotAction({review,...context,feedback});
 return {
  candidate:current&&action!=='wait_for_inbound'&&!hidesSuggestion(feedback)?candidate:null,
  feedback,
  action,
  candidateStale:Boolean(candidate&&!current&&!feedback),
  autoSend:false,calibrated:false
 };
}

export async function GET(request){
 const ctx=await owner();if(!ctx.id)return respond({error:'crm_access_required'},ctx.status);
 const caseId=new URL(request.url).searchParams.get('caseId');
 if(!uuid(caseId))return respond({error:'invalid_case_id'},400);
 const db=serverDatabase();
 try{
  const review=await readReview(db,ctx.id,caseId);
  if(!review)return respond({error:'review_not_found'},404);
  if(!openReview(review.state))return respond({candidate:null,action:null,autoSend:false});
  const [context,candidate,configuredGapGPT]=await Promise.all([
   readCopilotContext(db,ctx.id,review),readCandidate(db,ctx.id,review),gapgptAvailable(db)
  ]);
  return respond({...await presentation(db,ctx.id,review,context,candidate),latestConversationVersion:review.conversation_version,
   modelEnabled:configuredGapGPT});
 }catch{return respond({error:'suggestions_unavailable'},503);}
}
export async function POST(request){
 const ctx=await owner();if(!ctx.id)return respond({error:'crm_access_required'},ctx.status);
 if(request.headers.get('origin')!==new URL(request.url).origin)return respond({error:'invalid_origin'},403);
 let body;try{body=await request.json();}catch{return respond({error:'invalid_request'},400);}
 if(body?.action!=='suggest'||!uuid(body?.caseId)||!Number.isSafeInteger(body.version)||body.version<1)
  return respond({error:'invalid_suggest_request'},400);
 const db=serverDatabase();
 try{
  const review=await readReview(db,ctx.id,body.caseId);
  if(!review)return respond({error:'review_not_found'},404);
  if(review.conversation_version!==body.version)return respond({error:'conversation_changed_refresh'},409);
  if(!openReview(review.state))return respond({error:'conversation_not_open'},409);
  const [context,prior]=await Promise.all([readCopilotContext(db,ctx.id,review),readCandidate(db,ctx.id,review)]);
  if(prior||!context.decision||context.customer.do_not_contact||copilotAction({review,...context})==='wait_for_inbound')
   return respond(await presentation(db,ctx.id,review,context,prior));

  let decision=context.decision;
  let modelName=null;
  if(decision.kind==='approved_faq'&&reusableText(context.message.body,2000)){
   const entry=context.entries.find(row=>decision.citations.some(c=>c.id===row.id));
   const model=entry&&reusableText(entry.question,1200)&&reusableText(entry.answer,1200)
    ?await requestGroundedGapGPT(db,ctx.id,entry):null;
   if(model){
    decision={...decision,kind:'llm_grounded',suggestion:model.text,
     reasonCodes:['MODEL_DRAFT_UNVERIFIED','HUMAN_APPROVAL_REQUIRED','UNCALIBRATED_CONFIDENCE']};
    modelName=model.model;
   }
  }
  const latest=await readReview(db,ctx.id,body.caseId);
  if(!latest||latest.conversation_version!==body.version||latest.last_message_id!==review.last_message_id||
    !openReview(latest.state))return respond({error:'conversation_changed_refresh'},409);
  const fresh=await readCopilotContext(db,ctx.id,latest);
  const proposed={conversation_version:latest.conversation_version,source_message_id:latest.last_message_id,
   kind:decision.kind,suggestion:decision.suggestion,cited_entries:decision.citations,reason_codes:decision.reasonCodes};
  if(fresh.customer.do_not_contact||!currentCandidate(proposed,latest,fresh.decision))
   return respond(await presentation(db,ctx.id,latest,fresh,null));

  // Keep the text a reviewer evaluated immutable. Concurrent requests use the
  // first stored candidate and cannot rewrite the row behind recorded feedback.
  const {data,error}=await db.from('sima_response_candidates').insert({
   tenant_id:ctx.id,review_id:latest.id,customer_id:latest.customer_id,...proposed,
   risk_level:decision.riskLevel,confidence:null,confidence_status:'uncalibrated',model_name:modelName
  }).select(reviewedCandidateFields).single();
  if(error&&error.code!=='23505')return respond({error:'candidate_save_failed'},503);
  const saved=data||await readCandidate(db,ctx.id,latest);
  const result=await presentation(db,ctx.id,latest,fresh,saved);
  return respond({...result,...(result.candidate?{message:candidateMessage(result.candidate)}:{})});
 }catch{return respond({error:'copilot_unavailable'},503);}
}
