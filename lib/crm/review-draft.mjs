export function currentReviewDraft(review) {
 return review.draft_version===review.conversation_version ? review.draft_text||'' : '';
}

export function canRequestReviewSend(eligibility, version) {
 return eligibility?.canRequestSend===true && eligibility.conversationVersion===version;
}
