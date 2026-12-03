import {summarizeCopilotLearning} from './copilot-learning.mjs';

const reviewLimit = 150;
const feedbackLimit = 200;
const day = 86400000;
async function rows(query) {
 const result = await query;
 if (result.error) throw Error('copilot_learning_unavailable');
 return result.data;
}

export async function loadCopilotLearning(db, tenant, now = Date.now()) {
 const since = new Date(now - 90 * day).toISOString();
 const [reviews,feedback,knowledge] = await Promise.all([
  rows(db.from('sima_human_review_cases').select('id,customer_id,last_message_id,last_occurred_at,channel,conversation_version')
   .eq('tenant_id',tenant).in('state',['awaiting_human','drafting']).gte('last_occurred_at',since)
   .order('last_occurred_at',{ascending:false}).order('id').limit(reviewLimit+1)),
  rows(db.from('sima_copilot_feedback').select('candidate_id,review_id,learning_question,corrected_answer')
   .eq('tenant_id',tenant).eq('reviewer_id',tenant).eq('verdict','edited').gte('created_at',since)
   .order('created_at',{ascending:false}).order('id').limit(feedbackLimit+1)),
  rows(db.from('sima_knowledge_entries').select('id,question,answer,status,expires_at')
   .eq('tenant_id',tenant).order('id').limit(501))
 ]);
 if (knowledge.length > 500) throw Error('copilot_learning_knowledge_limit');
 const recentReviews = reviews.slice(0, reviewLimit);
 const recentFeedback = feedback.slice(0, feedbackLimit);
 const [messages,candidates,outbound,dispatch] = await Promise.all([
  recentReviews.length ? rows(db.from('crm_interactions').select('id,customer_id,channel,body')
   .eq('tenant_id',tenant).eq('direction','inbound').eq('kind','message').in('id',recentReviews.map(row=>row.last_message_id))) : [],
  recentFeedback.length ? rows(db.from('sima_response_candidates').select('id,review_id,customer_id')
   .eq('tenant_id',tenant).in('id',recentFeedback.map(row=>row.candidate_id))) : [],
  recentReviews.length ? rows(db.from('crm_interactions').select('customer_id,channel,occurred_at')
   .eq('tenant_id',tenant).eq('direction','outbound').eq('kind','message').gte('occurred_at',since)
   .in('customer_id',[...new Set(recentReviews.map(row=>row.customer_id))]).order('occurred_at',{ascending:false}).limit(1000)) : [],
  recentReviews.length ? rows(db.from('sima_message_outbox').select('review_id,conversation_version')
   .eq('tenant_id',tenant).in('review_id',recentReviews.map(row=>row.id)).limit(1000)) : [],
 ]);
 const customerIds = [...new Set([...recentReviews,...candidates].map(row=>row.customer_id))];
 const customers = customerIds.length ? await rows(db.from('crm_customers').select('id,do_not_contact')
  .eq('tenant_id',tenant).in('id',customerIds)) : [];
 const allowed = new Set(customers.filter(row=>row.do_not_contact===false).map(row=>row.id));
 const byMessage = new Map(messages.map(row=>[row.id,row]));
 const byCandidate = new Map(candidates.map(row=>[row.id,row]));
 // Treat capped outbound evidence as incomplete. An unanswered claim must
 // never rely on missing records in a bounded query.
 const completeTurns = outbound.length < 1000 && dispatch.length < 1000;
 const unanswered = completeTurns ? recentReviews.flatMap(review=>{
  const message = byMessage.get(review.last_message_id);
  if (!message || message.customer_id!==review.customer_id || message.channel!==review.channel || !allowed.has(review.customer_id)) return [];
  const answered = outbound.some(row=>row.customer_id===review.customer_id && row.channel===review.channel &&
   Date.parse(row.occurred_at)>Date.parse(review.last_occurred_at)) ||
   dispatch.some(row=>row.review_id===review.id && row.conversation_version===review.conversation_version);
  return answered ? [] : [{question:message.body,customerId:review.customer_id}];
 }) : [];
 const corrections = recentFeedback.flatMap(item=>{
  const candidate = byCandidate.get(item.candidate_id);
  if (!candidate || candidate.review_id!==item.review_id || !allowed.has(candidate.customer_id)) return [];
  return [{question:item.learning_question,answer:item.corrected_answer,customerId:candidate.customer_id}];
 });
 return {...summarizeCopilotLearning({unanswered,corrections,knowledge}),
  truncated:reviews.length>reviewLimit||feedback.length>feedbackLimit||!completeTurns};
}
