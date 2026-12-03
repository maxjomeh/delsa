import test from 'node:test';
import assert from 'node:assert/strict';
import {customerIntelligence,rankCustomers,detectCustomerNeeds,conversationOverview,customerMemory} from '../lib/crm/customer-intelligence.mjs';
const NOW=Date.parse('2026-10-19T08:00:00Z');
const client={id:'c1',tenant_id:'t1',name:'مشتری نمونه',phone:'09123456789',status:'active',tags:'دوستدار محصول'};
const other={id:'c2',tenant_id:'t1',name:'مشتری دوم',status:'new'};
const item=(x)=>({customer_id:'c1',...x});
test('Empty customer has no fabricated score or AI recommendation',()=>{
 const profiles=customerIntelligence([client],[],[],[],[],[],NOW);
 assert.equal(profiles[0].score,null);
 assert.equal(profiles[0].hasSignal,false);
 assert.equal(profiles[0].next.kind,'none');
 assert.deepEqual(profiles[0].timeline,[]);
});
test('Inbound response and overdue task are surfaced; messages never auto send',()=>{
 const interactions=[item({id:'i1',direction:'outbound',kind:'message',channel:'instagram',body:'سلام',occurred_at:'2026-10-17T08:00:00Z'}),item({id:'i2',direction:'inbound',kind:'message',channel:'instagram',body:'قیمت؟',occurred_at:'2026-10-18T08:00:00Z'})];
 const tasks=[item({id:'t1',status:'scheduled',title:'پیگیری سفارش',due_at:'2026-10-18T10:00:00Z',created_at:'2026-10-17T08:00:00Z'})];
 const profiles=customerIntelligence([client,other],interactions,[],[],tasks,[],NOW);
 assert.equal(profiles[0].needsReply,true);
 assert.equal(profiles[0].overdue,true);
 assert.equal(profiles[0].next.kind,'reply');
 assert.equal(profiles[1].score,null);
 assert.ok(profiles[0].score>profiles[1].score??0);
 assert.ok(profiles[0].timeline.some(x=>x.id==='i:i2'));
 assert.ok(profiles[0].timeline.some(x=>x.id==='t:t1'));
});
test('Opt-out suppresses communication recommendation and score',()=>{
 const profiles=customerIntelligence([{...client,do_not_contact:true}],[],[{id:'o1',customer_id:'c1',status:'paid',amount:10000}],[],[],[],NOW);
 assert.equal(profiles[0].next.kind,'blocked');
 assert.equal(profiles[0].score,null);
 assert.equal(profiles[0].spend,10000);
});
test('Only paid orders contribute to spend and repeat purchase evidence',()=>{
 const orders=[item({id:'o1',status:'paid',amount:500}),item({id:'o2',status:'pending',amount:1200}),item({id:'o3',status:'paid',amount:1500})];
 const p=customerIntelligence([client],[],orders,[],[],[],NOW)[0];
 assert.equal(p.spend,2000);
 assert.equal(p.orderCount,2);
 assert.ok(p.reasons.some(x=>x.text==='خرید تکراری'));
 assert.equal(p.timeline.length,0); // no dates: untrustworthy event timestamps are not invented
});
test('Filters and ranking exclude irrelevant people and sort by explainable score',()=>{
 const ps=customerIntelligence([client,other],[item({id:'i1',kind:'message',direction:'inbound',occurred_at:'2026-10-19T07:00:00Z',body:'سلام'})],[],[],[],[],NOW);
 assert.deepEqual(rankCustomers(ps,'needs_reply').map(x=>x.customer.id),['c1']);
 assert.deepEqual(rankCustomers(ps,'all','دوم').map(x=>x.customer.id),['c2']);
 assert.equal(rankCustomers(ps,'quiet').length,1);
 assert.equal(rankCustomers(ps,'all')[0].customer.id,'c1');
});


test('real inbound messages give source-backed need cards, with latest evidence first',()=>{
 const rows=[
  item({id:'older',kind:'message',direction:'inbound',body:'قیمت محصول چنده؟',occurred_at:'2026-10-18T12:00:00Z'}),
  item({id:'latest',kind:'message',direction:'inbound',body:'موجودی دارید؟ ارسال دارید؟',occurred_at:'2026-10-19T07:00:00Z'}),
  item({id:'outbound',kind:'message',direction:'outbound',body:'قیمت ارسال',occurred_at:'2026-10-18T06:00:00Z'})
 ];
 const p=customerIntelligence([client],rows,[],[],[],[],NOW)[0];
 assert.equal(p.needs.length,3);
 assert.deepEqual(p.needs.map(n=>n.key),['stock','delivery','price']);
 assert.equal(p.needs[0].interactionId,'latest');
 assert.equal(p.needs[2].evidence,'قیمت محصول چنده؟');
 assert.equal(p.next.kind,'reply');
 assert.match(p.next.title,/موجودی/);
});
test('note, outbound texts and attachment-only messages are not invented needs',()=>{
 const rows=[
 {direction:'outbound',kind:'message',body:'قیمت دارید؟'},
 {direction:'inbound',kind:'note',body:'خرید'},
 {direction:'inbound',kind:'message',body:'[پیام دارای فایل یا رسانه بدون متن]'}
 ];
 assert.deepEqual(detectCustomerNeeds(rows),[]);
});

test('untrusted timestamps cannot overtake latest verified outbound reply',()=>{
 const rows=[
  item({id:'recent',direction:'outbound',kind:'message',body:'پاسخ ارسال شد',occurred_at:'2026-10-19T07:00:00Z'}),
  item({id:'undated',direction:'inbound',kind:'message',body:'قیمت چنده؟',occurred_at:'bad-date'}),
  item({id:'older',direction:'inbound',kind:'message',body:'موجودی؟',occurred_at:'2026-10-18T07:00:00Z'})
 ];
 const p=customerIntelligence([client],rows,[],[],[],[],NOW)[0];
 assert.equal(p.needsReply,false);
 assert.equal(p.latest.id,'recent');
 assert.deepEqual(p.needs.map(x=>x.key),['stock']);
 assert.equal(p.interactionCount,2);
});
test('attachment-only inbound remains visible for manual review',()=>{
 const p=customerIntelligence([client],[item({
  id:'attachment',direction:'inbound',kind:'message',
  body:'[پیام دارای فایل یا رسانه بدون متن]',occurred_at:'2026-10-19T07:00:00Z'
 })],[],[],[],[],NOW)[0];
 assert.equal(p.needsReply,true);
 assert.equal(p.next.kind,'reply');
 assert.deepEqual(p.needs,[]);
});
test('contact opt-out removes reply alerts and actionable need cards',()=>{
 const p=customerIntelligence([{...client,do_not_contact:true}],[item({
  id:'inbound',direction:'inbound',kind:'message',
  body:'قیمت چنده؟',occurred_at:'2026-10-19T07:00:00Z'
 })],[],[],[],[],NOW)[0];
 assert.equal(p.needsReply,false);
 assert.deepEqual(p.needs,[]);
 assert.equal(p.next.kind,'blocked');
 assert.deepEqual(rankCustomers([p],'needs_reply'),[]);
});

test('internal notes do not clear unanswered messages or reuse stale needs',()=>{
 const rows=[item({id:'old',kind:'message',direction:'inbound',body:'قیمت؟',occurred_at:'2026-10-18T07:00:00Z'}),item({id:'new',kind:'message',direction:'inbound',body:'سلام',occurred_at:'2026-10-19T06:00:00Z'}),item({id:'note',kind:'note',direction:'outbound',body:'یادداشت',occurred_at:'2026-10-19T07:00:00Z'})];
 const p=customerIntelligence([client],rows,[],[],[],[],NOW)[0];
 assert.equal(p.needsReply,true);
 assert.equal(p.next.title,'پاسخ به آخرین پیام مشتری');
});

test('conversation overview preserves source excerpts and ignores internal notes',()=>{
 const rows=[item({id:'i',kind:'message',direction:'inbound',body:'موجودی دارید؟',occurred_at:'2026-10-19T07:00:00Z'}),item({id:'o',kind:'message',direction:'outbound',body:'سلام',occurred_at:'2026-10-19T06:00:00Z'}),item({id:'n',kind:'note',direction:'outbound',body:'private note',occurred_at:'2026-10-19T08:00:00Z'})];
 const overview=conversationOverview(rows);
 assert.equal(overview.status,'awaiting_review');
 assert.equal(overview.lastInbound.id,'i');
 assert.equal(overview.lastOutbound.text,'سلام');
 assert.equal(overview.messageCount,2);
 assert.equal(conversationOverview(rows,true).status,'blocked');
});
test('conversation overview does not assert ordering for equal timestamps',()=>{
 const at='2026-10-19T07:00:00Z';
 assert.equal(conversationOverview([{kind:'message',direction:'inbound',occurred_at:at},{kind:'message',direction:'outbound',occurred_at:at}]).status,'uncertain');
 assert.equal(conversationOverview([]).status,'no_history');
});

test('memory separates confirmed values, proposed corrections and unverified profile data',()=>{
 const customer={...client,custom_fields:{color:'blue',size:'M',brand:'sample'}};
 const fields=['color','size','brand'].map(key=>({id:key,key,label:key,enabled:true,tenant_id:'t1'}));
 const states=[{customer_id:'c1',tenant_id:'t1',field_id:'color',status:'confirmed',source_quote:'blue'},{customer_id:'c1',tenant_id:'t1',field_id:'size',status:'review',proposed_value:'L'},{customer_id:'c1',tenant_id:'t2',field_id:'brand',status:'confirmed'}];
 const queue=[{customer_id:'c1',question:'Which model?'}];
 const m=customerMemory(customer,fields,states,queue);
 assert.equal(m.confirmed[0].value,'blue');
 assert.equal(m.pending[0].value,'M');
 assert.equal(m.pending[0].proposed,'L');
 assert.equal(m.unverified[0].value,'sample');
 assert.equal(m.next.question,'Which model?');
 assert.equal(customerMemory({...customer,do_not_contact:true},fields,states,queue).next,null);
});
