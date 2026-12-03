import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildConversations} from '../lib/crm/inbox.mjs';
import {canRequestReviewSend,currentReviewDraft} from '../lib/crm/review-draft.mjs';

test('a later internal note does not remove a pending reply or leak it into another channel filter',()=>{
 const customers=[{id:'one'}];
 const interactions=[
  {id:'m1',customer_id:'one',direction:'inbound',kind:'message',channel:'instagram',occurred_at:'2026-12-03T08:00:00Z'},
  {id:'n1',customer_id:'one',direction:'outbound',kind:'note',channel:'manual',occurred_at:'2026-12-03T09:00:00Z'},
 ];
 const [conversation]=buildConversations(customers,interactions,{status:'needs_response'});
 assert.equal(conversation.last.id,'m1');
 assert.equal(conversation.messages.length,2);
 assert.equal(buildConversations(customers,interactions,{status:'needs_response',channel:'manual'}).length,0);
 assert.equal(buildConversations([{id:'one',do_not_contact:true}],interactions,{status:'needs_response'}).length,0);
 assert.equal(buildConversations([{id:'one',status:'closed'}],interactions,{status:'needs_response'}).length,0);
});

test('a saved draft and positive delivery eligibility must belong to the loaded turn',()=>{
 assert.equal(currentReviewDraft({conversation_version:2,draft_version:1,draft_text:'پاسخ قدیمی'}),'');
 assert.equal(currentReviewDraft({conversation_version:1,draft_version:1,draft_text:'متن جاری'}),'متن جاری');
 assert.equal(canRequestReviewSend(null,1),false);
 assert.equal(canRequestReviewSend({canRequestSend:true,conversationVersion:1},2),false);
 assert.equal(canRequestReviewSend({canRequestSend:false,conversationVersion:1},1),false);
 assert.equal(canRequestReviewSend({canRequestSend:true,conversationVersion:1},1),true);
});

test('manual refresh reloads case detail, preserves the current unsaved draft and never sends it',()=>{
 const ui=readFileSync('components/crm/HumanReviewWorkspace.js','utf8');
 const route=readFileSync('app/api/crm/reviews/route.js','utf8');
 assert.match(ui,/preservedDraft\.current=\{id:selected\.id,text:draft\}/);
 assert.match(ui,/\[selected\?\.id,detailRefresh\]/);
 assert.match(ui,/currentReviewDraft\(j\.review\)/);
 assert.match(ui,/reviewPanel\.current\?\.scrollIntoView/);
 assert.match(route,/last_occurred_at,draft_text,draft_version/);
 const refresh=ui.slice(ui.indexOf('function refreshReview'),ui.indexOf('function chooseCase'));
 assert.doesNotMatch(refresh,/sendReply|method:'POST'/);
});
