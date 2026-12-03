'use client';
import KnowledgeWorkspace from './KnowledgeWorkspace';

// Synthetic QA only; no database, no customer messages, no editing.
const day=86400000;
const iso=ms=>new Date(ms).toISOString();
const now=Date.now();
const fixed=(id,question,answer,options={})=>({
 id,title:'آزمایشی '+id,question,answer,category:'faq',status:'approved',
 revision:1,approved_at:iso(now-15*day),expires_at:null,created_at:iso(now-20*day),updated_at:iso(now-15*day),...options
});
const entries=[
 fixed('۱ — ساعت کار','ساعت كاري شما چطور است؟','شنبه تا چهارشنبه ۹ تا ۱۷'),
 fixed('۲ — پاسخ متناقض','ساعت کاری شما چطور است','شنبه تا چهارشنبه ۹ تا ۱۸'),
 fixed('۳ — منقضی','چطور کالا مرجوع می‌شود؟','طبق شرایط منتشرشده',{expires_at:iso(now-10*day)}),
 fixed('۴ — نزدیک انقضا','آدرس دفتر کجاست؟','آدرس ثبت‌شده در سایت',{expires_at:iso(now+12*day)}),
 fixed('۵ — قدیمی','روش تماس با پشتیبانی چیست؟','از مسیر پشتیبانی سایت',{approved_at:iso(now-220*day)})
];
export default function KnowledgeQaFixture(){
 return <main dir="rtl" style={{maxWidth:1400,margin:'0 auto',padding:'20px 12px'}}>
  <div role="note" style={{padding:14,border:'1px solid currentColor',borderRadius:12,marginBottom:15}}>
   <strong>تست فاز ۳ — داده‌های کاملاً ساختگی</strong>
   <p>دو پاسخ متناقض، یک منبع منقضی، یک منبع نزدیک انقضا و یک منبع قدیمی. فقط‌خواندنی؛ هیچ دادهٔ واقعی خوانده یا تغییر داده نمی‌شود.</p>
  </div>
  <KnowledgeWorkspace fixtureEntries={entries} readOnly/>
 </main>;
}
