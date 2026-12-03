import {decideGroundedDraft} from './cima-grounding.mjs';
import {openReview, reviewedCandidateFields} from './copilot-learning.mjs';

export const feedbackFields = 'id,verdict,created_at';
export async function readReview(db, tenant, reviewId) {
 const {data,error} = await db.from('sima_human_review_cases')
  .select('id,customer_id,last_message_id,last_occurred_at,conversation_version,state,channel')
  .eq('tenant_id',tenant).eq('id',reviewId).maybeSingle();
 if (error) throw Error('review_query_failed');
 return data;
}

export async function readCandidate(db, tenant, review) {
 const {data,error} = await db.from('sima_response_candidates').select(reviewedCandidateFields)
  .eq('tenant_id',tenant).eq('review_id',review.id).eq('conversation_version',review.conversation_version).maybeSingle();
 if (error) throw Error('candidate_query_failed');
 return data;
}

export async function readFeedback(db, tenant, review, candidate) {
 if (!candidate) return null;
 const {data,error} = await db.from('sima_copilot_feedback').select(feedbackFields)
  .eq('tenant_id',tenant).eq('review_id',review.id).eq('candidate_id',candidate.id).eq('reviewer_id',tenant).maybeSingle();
 if (error) throw Error('feedback_query_failed');
 return data;
}

export async function readCopilotContext(db, tenant, review) {
 const [message,customer,knowledge,outbound,dispatch] = await Promise.all([
  db.from('crm_interactions').select('id,customer_id,body,direction,kind,channel').eq('tenant_id',tenant)
   .eq('id',review.last_message_id).maybeSingle(),
  db.from('crm_customers').select('do_not_contact').eq('tenant_id',tenant).eq('id',review.customer_id).maybeSingle(),
  db.from('sima_knowledge_entries').select('id,title,question,answer,revision,status,expires_at')
   .eq('tenant_id',tenant).eq('status','approved').order('id').limit(501),
  db.from('crm_interactions').select('id').eq('tenant_id',tenant).eq('customer_id',review.customer_id)
   .eq('channel',review.channel).eq('direction','outbound').eq('kind','message').gt('occurred_at',review.last_occurred_at).limit(1),
  db.from('sima_message_outbox').select('id').eq('tenant_id',tenant).eq('review_id',review.id)
   .eq('conversation_version',review.conversation_version).limit(1),
 ]);
 if ([message,customer,knowledge,outbound,dispatch].some(result => result.error) ||
  !customer.data || !message.data || message.data.customer_id !== review.customer_id ||
  message.data.channel !== review.channel || message.data.direction !== 'inbound' || message.data.kind !== 'message' ||
  knowledge.data.length > 500) throw Error('trusted_source_unavailable');
 const answered = Boolean(outbound.data.length || dispatch.data.length);
 const decision = openReview(review.state) && !answered
  ? decideGroundedDraft(message.data.body, knowledge.data, {doNotContact:!!customer.data.do_not_contact}) : null;
 return {message:message.data,customer:customer.data,entries:knowledge.data,decision,answered};
}
