'use client';
import CustomerIntelligence from './CustomerIntelligence';

// All records here are synthetic. This read-only fixture never contacts Supabase,
// Zernio or any real customer, and never accepts writes.
const tenant='11111111-1111-4111-8111-111111111111';
const id=n=>'22222222-2222-4222-8222-'+String(n).padStart(12,'0');
const timestamp='2026-11-30T09:00:00Z';
const customers=[
 {id:id(1),tenant_id:tenant,name:'آزمایشی ۱ — اطلاعات تأییدشده',status:'active',phone:'',instagram:'',city:'',tags:'آزمایشی',custom_fields:{color:'آبی'}},
 {id:id(2),tenant_id:tenant,name:'آزمایشی ۲ — اصلاح پیشنهادی',status:'active',phone:'',instagram:'',city:'',tags:'آزمایشی',custom_fields:{size:'۴۲'}},
 {id:id(3),tenant_id:tenant,name:'آزمایشی ۳ — اطلاعات تکمیلی',status:'new',phone:'',instagram:'',city:'',tags:'آزمایشی',custom_fields:{}},
 {id:id(4),tenant_id:tenant,name:'آزمایشی ۴ — عدم تماس',status:'active',phone:'',instagram:'',city:'',tags:'آزمایشی',do_not_contact:true,custom_fields:{color:'سبز'}}
];
const fields=[
 {id:id(101),tenant_id:tenant,key:'color',label:'رنگ مورد علاقه',enabled:true},
 {id:id(102),tenant_id:tenant,key:'size',label:'سایز مورد نیاز',enabled:true}
];
const informationStates=[
 {tenant_id:tenant,customer_id:id(1),field_id:id(101),status:'confirmed',source:'explicit_message',source_quote:'رنگ آبی می‌خواهم',updated_at:timestamp},
 {tenant_id:tenant,customer_id:id(2),field_id:id(102),status:'review',source:'explicit_message',source_quote:'سایز را به ۴۳ تغییر بدهید',proposed_value:'۴۳',updated_at:timestamp}
];
const informationQueue=[
 {customer_id:id(3),field_id:id(102),question:'چه سایزی مناسب شماست؟'},
 {customer_id:id(4),field_id:id(102),question:'این سؤال نباید نمایش داده شود'}
];
const interactions=[
 {id:id(201),tenant_id:tenant,customer_id:id(1),kind:'message',direction:'inbound',channel:'instagram',body:'رنگ آبی می‌خواهم',occurred_at:'2026-11-29T08:00:00Z'},
 {id:id(202),tenant_id:tenant,customer_id:id(1),kind:'message',direction:'outbound',channel:'instagram',body:'درخواست شما ثبت شد',occurred_at:'2026-11-29T09:00:00Z'},
 {id:id(203),tenant_id:tenant,customer_id:id(2),kind:'message',direction:'inbound',channel:'instagram',body:'سایز را به ۴۳ تغییر بدهید',occurred_at:timestamp},
 {id:id(204),tenant_id:tenant,customer_id:id(3),kind:'message',direction:'inbound',channel:'instagram',body:'سلام، موجودی دارید؟',occurred_at:timestamp},
 {id:id(205),tenant_id:tenant,customer_id:id(4),kind:'message',direction:'inbound',channel:'instagram',body:'قیمت چند است؟',occurred_at:timestamp}
];
const tasks=[{id:id(301),tenant_id:tenant,customer_id:id(4),title:'پیگیری ممنوع برای عدم تماس',status:'scheduled',due_at:'2026-11-30T10:00:00Z',created_at:timestamp}];
const mockDb={
 from:()=>({
  select:()=>({
   eq(){return this;},
   order(){return this;},
   range(){return Promise.resolve({data:[],error:null});}
  })
 })
};

export default function Phase2QaFixture(){
 return <main dir="rtl" style={{maxWidth:1600,margin:'0 auto',padding:'20px 12px'}}>
  <div role="note" style={{padding:14,border:'1px solid currentColor',borderRadius:12,marginBottom:15}}>
   <strong>محیط تست فاز ۲ — داده‌های کاملاً ساختگی</strong>
   <p>چهار پرونده برای بررسی حافظهٔ تأییدشده، اصلاح پیشنهادی، سؤال تکمیلی و عدم تماس. حالت فقط‌خواندنی؛ هیچ دادهٔ واقعی خوانده یا تغییر داده نمی‌شود.</p>
  </div>
  <CustomerIntelligence db={mockDb} userId={tenant} customers={customers} interactions={interactions} orders={[]} leads={[]} tasks={tasks} informationQueue={informationQueue} informationStates={informationStates} fields={fields} readOnly onRefresh={()=>{}}/>
 </main>;
}
