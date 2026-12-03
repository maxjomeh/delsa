import {rankKnowledge} from './cima-grounding.mjs';
import {answerKey, normalizePersian, questionKey} from './persian-knowledge.mjs';
import {assessTopicRisk} from './topic-risk.mjs';
import {isQuestion} from './topic-discovery.mjs';

export const openReview = state => ['awaiting_human', 'drafting'].includes(state);
export const reviewedCandidateFields = 'id,conversation_version,source_message_id,kind,suggestion,cited_entries,risk_level,reason_codes,confidence_status,model_name,created_at';
export const hidesSuggestion = feedback => ['incorrect', 'edited', 'missing_knowledge'].includes(feedback?.verdict);
export const sameTurn = (candidate, review) => candidate.conversation_version === review.conversation_version &&
 candidate.source_message_id === review.last_message_id;

// Owner-entered FAQ examples must be general business text. Avoid storing
// obvious contact details, account identifiers, or case-specific requests.
export function reusableText(value, maxLength) {
 if (typeof value !== 'string' || value.length > maxLength || value.trim().length < 4) return false;
 const text = normalizePersian(value);
 return !/(?:https?:|www\.|@|[+]?\d[\d ()-]{6,}\d|کد\s*(?:ملی|سفارش|رهگیری)|شماره\s*(?:تلفن|تماس|موبایل|کارت|حساب|سفارش)|نام\s*خانوادگی)/iu.test(text) &&
  !assessTopicRisk(text).blocks.length;
}

export function correctionEvidence({question, answer}, sourceQuestion, previousAnswer) {
 if (!reusableText(question, 300) || !reusableText(answer, 2000) || !isQuestion(question)) return null;
 const key = questionKey(question);
 if (!key || key !== questionKey(sourceQuestion) || answerKey(answer) === answerKey(previousAnswer)) return null;
 return {question:question.trim(), answer:answer.trim()};
}

export function copilotAction({review, customer, decision, feedback, answered = false, now = Date.now()}) {
 if (!customer || customer.do_not_contact || !openReview(review.state) || answered) return null;
 if (review.channel === 'instagram') {
  const age = now - Date.parse(review.last_occurred_at);
  if (!Number.isFinite(age) || age < 0 || age >= 23 * 3600000) return 'wait_for_inbound';
 }
 if (decision?.kind === 'blocked') return 'owner_review';
 if (feedback?.verdict === 'missing_knowledge') return 'verify_business_knowledge';
 if (hidesSuggestion(feedback)) return 'write_manually';
 if (decision?.kind === 'approved_faq') return 'review_reply';
 if (decision?.reasonCodes.includes('CONFLICTING_APPROVED_KNOWLEDGE')) return 'resolve_conflict';
 return 'clarify_or_verify';
}

// Use only owner-attested corrections. A conflicting correction, even from a
// repeat customer, disqualifies the group rather than becoming a majority vote.
export function summarizeCopilotLearning({unanswered = [], corrections = [], knowledge = []}) {
 const groups = new Map();
 const gaps = [];
 const businessAreas = [
  [/ساعت کاری|پشتیبانی|فعالیت/u,'support'],
  [/آدرس|شعبه|فروشگاه/u,'location'],
  [/ارسال|تحویل/u,'delivery'],
  [/راهنما|روش|استفاده/u,'process'],
 ];
 const group = key => groups.get(key) || groups.set(key, {unanswered:new Set(), corrections:new Set(), answers:new Set(), question:null, answer:null}).get(key);
 for (const row of unanswered) {
  if (!row.customerId || !reusableText(row.question, 300) || !isQuestion(row.question) || rankKnowledge(row.question, knowledge).length) continue;
  const key = questionKey(row.question);
  if (key) group(key).unanswered.add(row.customerId);
 }
 for (const row of corrections) {
  if (!row.customerId || !reusableText(row.question, 300) || !reusableText(row.answer, 2000) || !isQuestion(row.question)) continue;
  const key = questionKey(row.question);
  if (!key) continue;
  const item = group(key);
  item.corrections.add(row.customerId);
  item.answers.add(answerKey(row.answer));
  item.question ??= row.question;
  item.answer ??= row.answer;
 }
 const represented = new Set(knowledge.map(row => questionKey(row.question)));
 let recurringGaps = 0, conflictingCorrections = 0, unansweredCustomers = 0;
 const drafts = [];
 for (const [key, item] of groups) {
  if (item.unanswered.size >= 2) {
   recurringGaps++;
   gaps.push({area:businessAreas.find(([pattern])=>pattern.test(key))?.[1]||'other',support:item.unanswered.size});
   unansweredCustomers += item.unanswered.size;
  }
  if (item.answers.size > 1) conflictingCorrections++;
  if (item.corrections.size >= 2 && item.answers.size === 1 && !represented.has(key)) {
   drafts.push({question:item.question, answer:item.answer, support:item.corrections.size, status:'draft'});
  }
 }
 return {recurringGaps, unansweredOccurrences:unansweredCustomers, conflictingCorrections,
  gaps:gaps.sort((a,b)=>b.support-a.support).slice(0,20),
  drafts:drafts.sort((a,b) => b.support-a.support || a.question.localeCompare(b.question, 'fa')).slice(0,20)};
}

export function currentCandidate(candidate, review, decision) {
 if (!candidate || !openReview(review.state) || !sameTurn(candidate, review) || !decision) return false;
 if (candidate.kind !== 'llm_grounded' && candidate.kind !== decision.kind) return false;
 if (!candidate.suggestion) {
  return JSON.stringify(candidate.reason_codes) === JSON.stringify(decision.reasonCodes) &&
   sameCitations(candidate.cited_entries, decision.citations);
 }
 return decision.kind === 'approved_faq' && sameCitations(candidate.cited_entries, decision.citations);
}
function sameCitations(stored, current) {
 return Array.isArray(stored) && stored.length === current.length &&
  stored.every((entry, index) => entry?.id === current[index].id && entry?.revision === current[index].revision);
}
