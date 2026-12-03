import {NextResponse} from 'next/server';
import {createClient} from '../../../../../lib/supabase/server';
import {serverDatabase} from '../../../../../lib/crm/instagram';
import {correctionEvidence,currentCandidate,openReview} from '../../../../../lib/crm/copilot-learning.mjs';
import {feedbackFields,readCandidate,readCopilotContext,readFeedback,readReview} from '../../../../../lib/crm/copilot-store.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const reply=(v,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request){
 const auth=await createClient();
 const {data:{user},error}=await auth.auth.getUser();
 if(error||!user)return reply({error:'unauthenticated'},401);
 const {data:active,error:subError}=await auth.rpc('has_active_crm');
 if(subError||active!==true)return reply({error:'crm_access_required'},403);
 if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'invalid_origin'},403);
 let body;try{body=await request.json();}catch{return reply({error:'invalid_request'},400);}
 if(!uuid(body?.candidateId)||!uuid(body?.caseId)||!Number.isSafeInteger(body.version)||body.version<1||
  !['useful','incorrect','missing_knowledge','edited'].includes(body.verdict))
  return reply({error:'invalid_feedback'},400);
 const db=serverDatabase();
 try{
  const review=await readReview(db,user.id,body.caseId);
  if(!review)return reply({error:'review_not_found'},404);
  if(!openReview(review.state)||review.conversation_version!==body.version)return reply({error:'conversation_changed_refresh'},409);
  const candidate=await readCandidate(db,user.id,review);
  if(candidate?.id!==body.candidateId)return reply({error:'candidate_not_found'},404);
  const recorded=await readFeedback(db,user.id,review,candidate);
  if(recorded)return reply({feedback:recorded,modelUpdated:false});
  const context=await readCopilotContext(db,user.id,review);
  if(context.customer.do_not_contact||!currentCandidate(candidate,review,context.decision))
   return reply({error:'candidate_outdated'},409);
  if(['useful','incorrect'].includes(body.verdict)&&!candidate.suggestion)
   return reply({error:'invalid_feedback'},400);
  const evidence=body.verdict==='edited'
   ? correctionEvidence({question:body.learningQuestion,answer:body.correctedText},context.message.body,candidate.suggestion)
   : null;
  if(body.verdict==='edited'&&!evidence)return reply({error:'invalid_learning_evidence'},422);
  const {data,error:insertError}=await db.from('sima_copilot_feedback').insert({
   tenant_id:user.id,candidate_id:candidate.id,review_id:review.id,
   reviewer_id:user.id,verdict:body.verdict,corrected_answer:evidence?.answer??null,learning_question:evidence?.question??null
  }).select(feedbackFields).single();
  if(insertError?.code==='23505')return reply({feedback:await readFeedback(db,user.id,review,candidate),modelUpdated:false});
  if(insertError)return reply({error:'feedback_save_failed'},503);
  return reply({feedback:data,modelUpdated:false});
 }catch{return reply({error:'feedback_unavailable'},503);}
}
