'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpLeft,CalendarPlus,Clock3} from 'lucide-react';
import {lifecycleLabels,lifecycleStates,localDateTime,stageLabels,stages,workspaceSnapshot} from '../../lib/crm/proactive-workspace.mjs';
import styles from './ProactiveWorkspace.module.css';

const num = value => Number(value).toLocaleString('fa-IR');
const date = value => new Date(value).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'});
const actionLabels = {reply:'پیام منتظر بررسی',due_task:'پیگیری سررسیدشده',pending_order:'سفارش در انتظار',offer_followup:'پیشنهاد آمادهٔ پیگیری',open_lead:'فرصت فروش باز'};
const errors = {crm_followup_contact_blocked:'این مشتری در حال حاضر مجاز به پیگیری نیست.',crm_followup_opportunity_closed:'فرصت تغییر کرده یا بسته شده است.',crm_invalid_followup:'عنوان و زمان آینده (تا ۹۰ روز) را بررسی کنید.'};

export function CustomerLifecycle({status}) {
 return <ol className={styles.lifecycle} aria-label="چرخهٔ عمر مشتری">
  {lifecycleStates.map(state=><li key={state} aria-current={status===state?'step':undefined}>{lifecycleLabels[state]}</li>)}
 </ol>;
}

function ConfirmFollowup({lead,onClose,onConfirm}) {
 const dialog=useRef(null);
 const sending=useRef(false);
 const [title,setTitle]=useState(`پیگیری ${lead.title}`.slice(0,200));
 const [due,setDue]=useState(()=>localDateTime(Date.now()+3600000));
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{dialog.current.showModal();},[]);
 async function save(event) {
  event.preventDefault();
  if(sending.current)return;
  const time=Date.parse(due);
  if(!title.trim()||!Number.isFinite(time)||time<=Date.now()){setError('عنوان و زمانی در آینده وارد کنید.');return;}
  sending.current=true;setBusy(true);setError('');
  try{await onConfirm(lead,title.trim(),new Date(time).toISOString());}
  catch(e){setError(Object.entries(errors).find(([code])=>e.message?.includes(code))?.[1]||'پیگیری ذخیره نشد. دوباره تلاش کنید.');}
  finally{sending.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className={styles.dialog} dir="rtl" aria-labelledby="cima-followup-title"
  onCancel={e=>{e.preventDefault();if(!sending.current)onClose();}}>
  <form onSubmit={save}>
   <h3 id="cima-followup-title">تأیید پیگیری</h3>
   <p>{lead.customer.name} · {lead.title}</p>
   <label>عنوان پیگیری<input required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
   <label>زمان پیگیری به وقت دستگاه<input required type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}/></label>
   <p>با تأیید شما یک وظیفه ثبت می‌شود. هیچ پیامی ارسال نمی‌شود.</p>
   {error&&<p role="alert">{error}</p>}
   <div className={styles.actions}><button disabled={busy} type="submit">{busy?'در حال ثبت…':'تأیید و ذخیره پیگیری'}</button>
    <button disabled={busy} type="button" onClick={onClose}>انصراف</button></div>
  </form>
 </dialog>;
}

export default function ProactiveWorkspace({mode,data,recommendations=[],customerFilter='',search='',onNavigate,onCustomer,onEditLead,onSaveTask}) {
 const [prepared,setPrepared]=useState(null),[notice,setNotice]=useState('');
 const [expanded,setExpanded]=useState(false);
 const view=useMemo(()=>workspaceSnapshot({...data,recommendations}),[data,recommendations]);
 const leadsById=useMemo(()=>new Map(Object.values(view.pipeline).flat().map(lead=>[lead.id,lead])),[view]);
 function prepare(lead){setNotice('');setPrepared(lead);}
 async function confirm(lead,title,due){
  const result=await onSaveTask({leadId:lead.id,customerId:lead.customer_id,title,due});
  setPrepared(null);
  setNotice(result.created?'پیگیری ذخیره شد. هیچ پیامی ارسال نشد.':'برای این مشتری پیگیری فعالی وجود دارد؛ وظیفهٔ تکراری ثبت نشد.');
 }
 const followButton=lead=>lead.followup==='ready'
  ?<button type="button" onClick={()=>prepare(lead)}><CalendarPlus size={16}/> آماده‌سازی پیگیری</button>
  :lead.followup==='existing'?<button type="button" onClick={()=>onNavigate('tasks',lead.customer_id)}>مشاهدهٔ پیگیری فعال</button>
  :lead.followup==='blocked'?<small>پیگیری ارتباطی مسدود است</small>:null;

 return <div dir="rtl" className={styles.workspace}>
  {notice&&<p role="status" className={styles.notice}>{notice}</p>}
  {mode==='daily'?<>
   <section aria-labelledby="cima-daily"><h3 id="cima-daily">اولویت‌های امروز</h3>
    <p>بر اساس رکوردهای بارگذاری‌شده و تعاملات اخیر</p>
    <ul className={styles.priorities}>
     {view.priorities.slice(0,expanded?view.priorities.length:8).map(item=>{
      const lead=item.kind==='offer_followup'&&leadsById.get(item.sourceId);
      return <li key={item.customerId}><div><strong>{view.byId.get(item.customerId).name}</strong><small>{actionLabels[item.kind]}</small></div>
       <div className={styles.actions}>{lead&&followButton(lead)}<button type="button" onClick={()=>onNavigate(item.section,item.customerId,item.sourceId)}><ArrowUpLeft size={15}/> بررسی</button></div>
      </li>;
     })}
    </ul>
    {!view.priorities.length&&<p>در رکوردهای اخیر اقدامی برای بررسی وجود ندارد.</p>}
    {view.priorities.length>8&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'نمایش کمتر':'نمایش همهٔ اولویت‌ها'}</button>}
   </section>
   <section aria-labelledby="cima-due"><h3 id="cima-due"><Clock3 size={17}/> پیگیری‌های سررسیدشده</h3>
    {view.due.length?<ul className={styles.priorities}>{view.due.slice(0,5).map(task=><li key={task.id}>
     <div><strong>{task.title}</strong><small>{view.byId.get(task.customer_id).name} · {date(task.due_at)}</small></div>
     <button type="button" onClick={()=>onNavigate('tasks',task.customer_id,task.id)}>بررسی پیگیری</button>
    </li>)}</ul>:<p>پیگیری سررسیدشده‌ای وجود ندارد.</p>}
   </section>
   <section aria-labelledby="cima-lifecycle"><h3 id="cima-lifecycle">چرخهٔ عمر مشتریان</h3>
    <ul className={styles.lifecycle}>{lifecycleStates.map(state=><li key={state}><button type="button" onClick={()=>onNavigate('customers','','',state)}>
     {lifecycleLabels[state]} <strong>{num(view.lifecycle[state])}</strong>
    </button></li>)}</ul>
   </section>
  </>:<section aria-labelledby="cima-pipeline"><h3 id="cima-pipeline">مسیر فرصت‌های فروش</h3>
   <div className={styles.pipeline}>{stages.map(stage=>{
    const term=search.trim().toLocaleLowerCase('fa-IR');
    const items=view.pipeline[stage].filter(lead=>(!customerFilter||lead.customer_id===customerFilter)&&
     [lead.title,lead.customer.name,lead.notes].join(' ').toLocaleLowerCase('fa-IR').includes(term));
    return <section key={stage} aria-label={stageLabels[stage]}><h4>{stageLabels[stage]} <span>{num(items.length)}</span></h4>
     {items.length?items.map(lead=><article key={lead.id}>
      <strong>{lead.title}</strong>
      <button type="button" className={styles.customer} onClick={()=>onCustomer(lead.customer_id)}>{lead.customer.name}</button>
      {lead.amount!=null&&<small>{num(lead.amount)} تومان</small>}
      <div className={styles.actions}><button type="button" onClick={()=>onEditLead(lead.id)}>ویرایش فرصت</button>{followButton(lead)}</div>
     </article>):<small>فرصتی در این مرحله نیست.</small>}
    </section>;
   })}</div>
  </section>}
  {prepared&&<ConfirmFollowup key={prepared.id} lead={prepared} onClose={()=>setPrepared(null)} onConfirm={confirm}/>}
 </div>;
}
