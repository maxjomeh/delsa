'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {BookOpen,Plus,CheckCircle2,RotateCcw,Save,ShieldCheck} from 'lucide-react';
import CopilotLearningPanel from './CopilotLearningPanel';
import styles from './KnowledgeWorkspace.module.css';
import {auditKnowledge} from '../../lib/crm/knowledge-audit.mjs';
const categories={faq:'پرسش پرتکرار',policy:'قوانین کسب‌وکار',product:'اطلاعات محصول',procedure:'روش انجام کار'};
const blank={title:'',question:'',answer:'',category:'faq'};
export default function KnowledgeWorkspace({fixtureEntries=null,readOnly=false}={}){
 const [items,setItems]=useState([]),[selected,setSelected]=useState(''),[form,setForm]=useState(blank);
 const [openedRevision,setOpenedRevision]=useState(null),[conflict,setConflict]=useState(false);
 const operation=useRef(false);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[filter,setFilter]=useState('all');
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [learning,setLearning]=useState(null),[learningError,setLearningError]=useState(false);
 async function loadLearning(){
  if(readOnly)return;
  try{
   const r=await fetch('/api/crm/knowledge?view=copilot-learning',{cache:'no-store'});
   if(!r.ok)throw Error('learning_unavailable');
   setLearning((await r.json()).learning);setLearningError(false);
  }catch{setLearning(null);setLearningError(true);}
 }
 async function load(){
  if(Array.isArray(fixtureEntries)){setItems(fixtureEntries);setLoading(false);setError('');return;}
  try{const r=await fetch('/api/crm/knowledge',{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error);setItems(j.entries||[]);setError('');return j.entries||[];}
  catch{setError('فهرست دانش در دسترس نیست.');}finally{setLoading(false);}
 }
 useEffect(()=>{load();loadLearning();},[]);
 const selectedItem=useMemo(()=>items.find(x=>x.id===selected)||null,[selected,items]);
 const visible=useMemo(()=>items.filter(x=>filter==='all'||x.status===filter),[items,filter]);
 const hasUnsavedChanges=selectedItem&&Object.keys(blank).some(key=>form[key]!==selectedItem[key]);
 const audit=useMemo(()=>auditKnowledge(items),[items]);
 function choose(item){
  setOpenedRevision(item?.revision??null);setConflict(false);
  setSelected(item?.id||'');setForm(item?{title:item.title,question:item.question,answer:item.answer,category:item.category}:blank);
  setError('');setNotice('');
 }
 async function act(action){
  if(readOnly||operation.current||conflict)return;
  operation.current=true;setBusy(true);setError('');setNotice('');
  try{
   const response=await fetch('/api/crm/knowledge',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...form,action,id:selected||undefined,revision:openedRevision??undefined})});
   const j=await response.json();
   if(response.status===409){
    setConflict(true);
    throw Error('این منبع تغییر کرده است. متن خود را بردارید و نسخهٔ جدید را باز کنید.');
   }
   if(!response.ok)throw Error(j.error||'ثبت دانش ناموفق بود');
   const [entries]=await Promise.all([load(),loadLearning()]);
   if(entries&&j.entry?.id)choose(entries.find(x=>x.id===j.entry.id)||null);
   setNotice(action==='approve'?'منبع تأیید شد؛ در جست‌وجوی پاسخ‌های مستند قابل استفاده است.':action==='revoke'?'منبع لغو شد و برای پیشنهادهای جدید استفاده نمی‌شود.':'نسخهٔ جدید به‌صورت پیش‌نویس ذخیره شد. برای استفاده باید تأیید شود.');
  }catch(e){setError(e.message||'عملیات انجام نشد.');}finally{operation.current=false;setBusy(false);}
 }
 async function reloadSelected(){
  if(operation.current)return;
  operation.current=true;setBusy(true);
  try{const entries=await load();
   if(entries)choose(entries.find(entry=>entry.id===selected)||null);
  }finally{operation.current=false;setBusy(false);}
 }
 return <section className={styles.root} aria-label="دانش کسب‌وکار سیما">
  <header className={styles.head}><div><span className={styles.eyebrow}><BookOpen size={16}/> CIMA KNOWLEDGE</span><h3>دانش کسب‌وکار</h3>
   <p>سؤال و پاسخ، قوانین و اطلاعات را ثبت کن. فقط محتوای تأییدشده به سیما اجازهٔ پیشنهاد پاسخ مستند می‌دهد.</p></div>
   {!readOnly&&<button disabled={busy} onClick={()=>{if(!operation.current)choose(null);}} type="button"><Plus size={16}/> دانش جدید</button>}
  </header>
  <div className={styles.notice}><ShieldCheck size={17}/> {readOnly?'حالت تست فقط‌خواندنی با منابع ساختگی؛ هیچ اتصال به دادهٔ واقعی و هیچ عملیات ثبت یا ارسال وجود ندارد.':'ذخیره‌کردن، تأییدکردن و ارسال‌کردن سه عمل مستقل‌اند. این صفحه هیچ پیامی برای مشتری ارسال نمی‌کند.'}</div>
  <section className={styles.auditPanel} aria-label="بررسی کیفیت دانش">
   <strong>بررسی کیفیت منابع تأییدشده</strong>
   <p>این هشدارها فقط برای بررسی مدیر هستند؛ هیچ منبعی خودکار تغییر نمی‌کند و هیچ پیامی ارسال نمی‌شود.</p>
   <div className={styles.auditCounts}>
    <span>پاسخ‌های متناقض: {audit.counts.conflict.toLocaleString('fa-IR')}</span>
    <span>منقضی‌شده: {audit.counts.expired.toLocaleString('fa-IR')}</span>
    <span>نزدیک انقضا: {audit.counts.expiring.toLocaleString('fa-IR')}</span>
    <span>قدیمی و نیازمند بازبینی: {audit.counts.review_age.toLocaleString('fa-IR')}</span>
   </div>
   {audit.issues.length>0&&<div className={styles.auditIssues}>{audit.issues.slice(0,20).map((issue,i)=><button type="button" key={issue.kind+':'+issue.id+':'+i} disabled={busy} onClick={()=>{if(!operation.current)choose(items.find(x=>x.id===issue.id));}}>
    <strong>{issue.kind==='conflict'?'پاسخ متفاوت به یک سؤال':issue.kind==='expired'?'تاریخ اعتبار گذشته':issue.kind==='expiring'?'اعتبار در حال پایان': 'بیش از ۱۸۰ روز از تأیید گذشته'}</strong>
    <span>{issue.title}</span>
   </button>)}</div>}
   {audit.issues.length>20&&<small>فقط ۲۰ مورد نخست نمایش داده شده؛ منابع بیشتری نیازمند بررسی‌اند.</small>}
   {!loading&&!audit.issues.length&&<small>در میان منابع بارگذاری‌شده موردی برای بازبینی فوری پیدا نشد.</small>}
   <small>بررسی بر اساس حداکثر ۲۵۰ منبع بارگذاری‌شده است؛ «قدیمی» به معنی نادرست بودن نیست.</small>
  </section>
  {!readOnly&&<CopilotLearningPanel report={learning} error={learningError} onDraft={draft=>{
   if(operation.current)return;
   choose(null);
   setForm({title:draft.question.slice(0,180),question:draft.question,answer:draft.answer,category:'faq'});
   setNotice('پیشنهاد را بررسی و در صورت نیاز ویرایش کنید. ابتدا پیش‌نویس را ذخیره کنید و سپس جداگانه تأیید کنید.');
  }}/>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {conflict&&<button type="button" disabled={busy} onClick={reloadSelected}>باز کردن نسخهٔ جدید</button>}
  {notice&&<p role="status" className={styles.success}>{notice}</p>}
  <div className={styles.layout}>
   <aside className={styles.sidebar}><div className={styles.filters}><select aria-label="فیلتر وضعیت دانش" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">همه</option><option value="draft">پیش‌نویس</option><option value="approved">تأییدشده</option><option value="revoked">لغوشده</option></select><span>{items.length.toLocaleString('fa-IR')} منبع</span></div>
    {visible.map(item=><button key={item.id} type="button" className={styles.item+(selected===item.id?' '+styles.active:'')} disabled={busy} onClick={()=>{if(!operation.current)choose(item);}}>
     <strong>{item.title}</strong><small>{categories[item.category]} · نسخهٔ {item.revision.toLocaleString('fa-IR')}</small>
     <em>{item.status==='approved'?'تأییدشده':item.status==='draft'?'در انتظار تأیید':'لغوشده'}</em></button>)}
    {!loading&&!visible.length&&<p className={styles.empty}>منبعی ثبت نشده است. یک سؤال و پاسخ معتبر اضافه کن.</p>}
    {loading&&<p className={styles.empty}>در حال بارگذاری…</p>}
   </aside>
   <div className={styles.editor}>
    <div className={styles.editorHead}><div><strong>{selectedItem?'ویرایش منبع دانش':'منبع جدید'}</strong><span>{selectedItem?'نسخه '+selectedItem.revision.toLocaleString('fa-IR'):'ابتدا به‌صورت پیش‌نویس ذخیره می‌شود'}</span></div>
     {selectedItem?.status==='approved'&&<span className={styles.approved}><CheckCircle2 size={15}/> تأییدشده</span>}
    </div>
    <label>عنوان کوتاه<input readOnly={readOnly||busy} required minLength={3} maxLength={180} value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))} placeholder="مثلاً ساعات پشتیبانی"/></label>
    <label>سؤال یا موضوعی که مشتری مطرح می‌کند<textarea readOnly={readOnly||busy} required rows={3} maxLength={2000} value={form.question} onChange={e=>setForm(v=>({...v,question:e.target.value}))} placeholder="پشتیبانی شما چه ساعتی پاسخ می‌دهد؟"/></label>
    <label>پاسخ دقیق و تأییدشدهٔ کسب‌وکار<textarea readOnly={readOnly||busy} required rows={7} maxLength={6000} value={form.answer} onChange={e=>setForm(v=>({...v,answer:e.target.value}))} placeholder="تنها اطلاعاتی را وارد کن که برای مشتری قابل استناد است."/></label>
    <label>دسته‌بندی<select disabled={readOnly||busy} value={form.category} onChange={e=>setForm(v=>({...v,category:e.target.value}))}>{Object.entries(categories).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
    <p className={styles.hint}>قیمت روز، موجودی لحظه‌ای، تطابق فنی قطعات یا وعدهٔ مالی هنوز به تأیید انسانی نیاز دارند؛ صرفاً ثبت آن‌ها در این قسمت اجازهٔ پاسخ قطعی نمی‌دهد.</p>
    {!readOnly&&<div className={styles.actions}><button disabled={busy||conflict||!form.title.trim()||!form.question.trim()||!form.answer.trim()} onClick={()=>act(selected?'update':'create')}><Save size={16}/>{busy?'در حال ثبت…':'ذخیره پیش‌نویس'}</button>
     {selectedItem&&<><button disabled={busy||conflict||hasUnsavedChanges||selectedItem.status!=='draft'} onClick={()=>act('approve')}><CheckCircle2 size={16}/> تأیید این نسخه</button>
     <button disabled={busy||conflict||selectedItem.status==='revoked'} onClick={()=>act('revoke')}><RotateCcw size={16}/> لغو اعتبار</button></>}
    </div>}
   </div>
  </div>
 </section>;
}
