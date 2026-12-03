import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {copilotAction,correctionEvidence,currentCandidate,hidesSuggestion,summarizeCopilotLearning} from '../lib/crm/copilot-learning.mjs';
import {decideGroundedDraft} from '../lib/crm/cima-grounding.mjs';

const question='آدرس شعبه کجاست؟';
const answer='خیابان دوم، پلاک ۵';
const second={customerId:'b',question:'نشانی شعبه چیست؟',answer:'خیابان دوم، پلاک ٥.'};
const first={customerId:'a',question,answer};
const faq={id:'faq',title:'نشانی شعبه',question,answer,revision:1,status:'approved'};
const review={state:'awaiting_human',conversation_version:2,last_message_id:'latest',channel:'instagram',last_occurred_at:'2026-12-03T08:00:00Z'};

test('corrections require owner text tied to the source question, with private and risky examples rejected',()=>{
 assert.deepEqual(correctionEvidence(second,question,'خیابان سوم'),{question:second.question,answer:second.answer});
 for(const evidence of [
  {...first,answer:'خیابان دوم، پلاک ۵.'}, {...first,answer:'شماره تماس ۰۹۱۲۱۲۳۴۵۶۷ است'},
  {...first,answer:'پیام به user@example.com ارسال می‌شود'}, {...first,answer:'قیمت قطعه صد تومان است'},
  {...first,question:'ساعت کاری فروشگاه چیست؟'},
 ]) assert.equal(correctionEvidence(evidence,question,answer),null);
});

test('same customer cannot establish consensus and any disagreement blocks a reusable draft',()=>{
 assert.equal(summarizeCopilotLearning({corrections:[first,{...second,customerId:'a'}]}).drafts.length,0);
 const draft=summarizeCopilotLearning({corrections:[first,second]}).drafts[0];
 assert.deepEqual(draft,{question,answer,support:2,status:'draft'});
 const conflict=summarizeCopilotLearning({corrections:[first,second,{...first,answer:'خیابان سوم، پلاک ۵'}]});
 assert.equal(conflict.drafts.length,0);
 assert.equal(conflict.conflictingCorrections,1);
 for(const status of ['approved','draft','revoked']){
  assert.equal(summarizeCopilotLearning({corrections:[first,second],knowledge:[{...faq,status}]}).drafts.length,0);
 }
});

test('recurring uncovered questions are reported without customer IDs or raw messages',()=>{
 const result=summarizeCopilotLearning({unanswered:[first,{...first},second,{...first,question:'کد ملی ۱۲۳۴۵۶۷۸۹۰ چیست؟'}]});
 assert.equal(result.recurringGaps,1);
 assert.deepEqual(result.gaps,[{area:'location',support:2}]);
 assert.doesNotMatch(JSON.stringify(result),/customerId|آدرس شعبه|۱۲۳۴۵۶۷۸۹۰/);
 assert.equal(summarizeCopilotLearning({unanswered:[first,second],knowledge:[faq]}).recurringGaps,0);
});

test('current conversation, policy, revised knowledge and negative feedback gate suggestions',()=>{
 const decision=decideGroundedDraft(question,[faq]);
 const candidate={conversation_version:2,source_message_id:'latest',kind:'approved_faq',suggestion:answer,cited_entries:decision.citations};
 assert.ok(currentCandidate(candidate,review,decision));
 assert.ok(!currentCandidate(candidate,{...review,state:'resolved'},decision));
 assert.ok(!currentCandidate(candidate,{...review,last_message_id:'new'},decision));
 assert.ok(!currentCandidate(candidate,{...review,conversation_version:3},decision));
 assert.ok(!currentCandidate(candidate,review,decideGroundedDraft(question,[{...faq,revision:2}])));
 assert.ok(!currentCandidate(candidate,review,decideGroundedDraft(question,[faq],{doNotContact:true})));
 assert.ok(!currentCandidate(candidate,review,decideGroundedDraft(question,[faq,{...faq,id:'rival',answer:'خیابان سوم'}])));
 for(const verdict of ['incorrect','edited','missing_knowledge'])assert.ok(hidesSuggestion({verdict}));
 assert.ok(!hidesSuggestion({verdict:'useful'}));
 const context={review,customer:{do_not_contact:false},decision,now:Date.parse('2026-12-03T09:00:00Z')};
 assert.equal(copilotAction(context),'review_reply');
 assert.equal(copilotAction({...context,answered:true}),null);
 assert.equal(copilotAction({...context,customer:{do_not_contact:true}}),null);
 assert.equal(copilotAction({...context,feedback:{verdict:'incorrect'}}),'write_manually');
 assert.equal(copilotAction({...context,now:context.now+24*3600000}),'wait_for_inbound');
});

test('delivery and database access stay outside Copilot learning, with tenant predicates on every lookup',()=>{
 const routes=['app/api/crm/copilot/route.js','app/api/crm/copilot/feedback/route.js'].map(path=>readFileSync(path,'utf8')).join('\n');
 assert.doesNotMatch(routes,/\.upsert\(|zernioRequest|sima_prepare_human_send|sima_auto_answers/);
 const store=readFileSync('lib/crm/copilot-learning-store.mjs','utf8');
 assert.equal([...store.matchAll(/db\.from\(/g)].length,[...store.matchAll(/\.eq\('tenant_id',tenant\)/g)].length);
 assert.doesNotMatch(store,/\.insert\(|\.update\(|\.rpc\(/);
});

test('workspace drops delayed Copilot responses when a different customer is selected',()=>{
 const ui=readFileSync('components/crm/HumanReviewWorkspace.js','utf8');
 assert.match(ui,/loadedCaseId===selected\.id/);
 assert.equal([...ui.matchAll(/if\(activeCase\.current!==selected\.id\)return/g)].length,4);
 assert.match(ui,/canSend=canRequestReviewSend\(sendEligibility,selectedVersion\)&&loaded/);
});
