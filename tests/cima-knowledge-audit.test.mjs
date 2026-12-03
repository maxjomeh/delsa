import test from 'node:test';
import assert from 'node:assert/strict';
import {auditKnowledge} from '../lib/crm/knowledge-audit.mjs';
const now=Date.parse('2026-12-03T08:00:00Z');
const entry=(id,question,answer,rest={})=>({id,title:'دانش '+id,question,answer,status:'approved',approved_at:'2026-11-03T08:00:00Z',...rest});

test('same normalized Persian question with distinct approved answers requires review',()=>{
 const rows=[entry('a','ساعت كاري شما؟','شنبه ۹ تا ۵'),entry('b','ساعت کاری شما','شنبه ۹ تا ۶')];
 const report=auditKnowledge(rows,{now});
 assert.equal(report.counts.conflict,2);
 assert.equal(report.checked,2);
 assert.deepEqual(report.issues.filter(i=>i.kind==='conflict').map(i=>i.id),['a','b']);
});
test('equivalent normalized answers and unrelated questions produce no warning',()=>{
 const rows=[entry('a','ساعت کاری؟','شنبه ۹ تا ۵.'),entry('b','ساعت كاری','شنبه ۹ تا ۵'),entry('c','آدرس دفتر؟','خیابان اول')];
 assert.deepEqual(auditKnowledge(rows,{now}).issues,[]);
});
test('draft, revoked and expired knowledge never count as a conflicting live answer',()=>{
 const rows=[entry('a','ساعت کاری؟','ساعت ۹'),entry('b','ساعت کاری؟','ساعت ۷',{status:'draft'}),entry('c','ساعت کاری؟','ساعت ۶',{status:'revoked'}),entry('d','ساعت کاری؟','ساعت ۵',{expires_at:'2026-11-01T00:00:00Z'})];
 const report=auditKnowledge(rows,{now});
 assert.equal(report.counts.conflict,0);
 assert.equal(report.counts.expired,1);
 assert.equal(report.checked,2);
});
test('expiring and older approvals are review hints, not fabricated expiry dates',()=>{
 const rows=[entry('a','پشتیبانی؟','فعال',{expires_at:'2026-12-20T08:00:00Z'}),entry('b','ارسال؟','برنامه دارد',{approved_at:'2026-01-01T08:00:00Z'}),entry('c','پرداخت؟','طبق قرارداد',{approved_at:null,expires_at:null})];
 const report=auditKnowledge(rows,{now});
 assert.equal(report.counts.expiring,1);
 assert.equal(report.counts.review_age,1);
 assert.equal(report.counts.expired,0);
 assert.ok(!report.issues.some(i=>i.id==='c'));
});
test('pure audit never mutates approved knowledge or includes customer messages',()=>{
 const rows=Object.freeze([Object.freeze(entry('a','سلام؟','درود'))]);
 assert.equal(auditKnowledge(rows,{now}).checked,1);
 assert.equal(rows[0].status,'approved');
});

test('paraphrased questions flag only active entries with different answers',()=>{
 const rows=[
  entry('a','نشانی شعبه ۲ چیست؟','پلاک ۱.۲'),
  entry('b','آدرس شعبه ٢ کجاست؟','پلاک ١.٢.'),
  entry('c','آدرس شعبه 2 کجاست؟','پلاک ۱.۳'),
  entry('d','آدرس شعبه ۳ کجاست؟','پلاک ۲'),
 ];
 const conflicts=auditKnowledge(rows,{now}).issues.filter(issue=>issue.kind==='conflict');
 assert.deepEqual(conflicts.map(({id,related})=>[id,related]),[['a',['c']],['b',['c']],['c',['a','b']]]);
});
