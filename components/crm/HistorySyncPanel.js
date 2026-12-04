'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {DatabaseZap,RefreshCw,Sparkles,CheckCircle2,AlertCircle} from 'lucide-react';
import styles from './HistorySyncPanel.module.css';
import {historyStartAction,stepHistorySync} from '../../lib/crm/history-sync-client.mjs';

const historyErrors={
 HISTORY_RECONNECT_REQUIRED:'اتصال حساب قطع شده است. در بخش «اتصال‌ها» دوباره وصل شوید و سپس ادامه دهید.',
 HISTORY_SUBSCRIPTION_REQUIRED:'پس از فعال‌سازی اشتراک سیما، همگام‌سازی را ادامه دهید.',
 login_or_subscription_required:'برای ادامه، وارد حساب شوید و وضعیت اشتراک سیما را بررسی کنید.',
 HISTORY_PAGINATION_LOOP:'سرویس تاریخچه یک صفحه را تکرار کرد. برای شروع دوباره همگام‌سازی، روی دکمه بزنید.',
 HISTORY_PAGINATION_INVALID:'صفحه‌بندی تاریخچه معتبر نبود. برای شروع دوباره همگام‌سازی، روی دکمه بزنید.',
 UPSTREAM_CONVERSATIONS_INVALID:'فهرست گفت‌وگوها کامل دریافت نشد. دوباره تلاش کنید.',
 UPSTREAM_MESSAGES_INVALID:'فهرست پیام‌ها کامل دریافت نشد. دوباره تلاش کنید.'
};
const sum=(jobs,key)=>(jobs||[]).reduce((n,j)=>n+Number(j[key]||0),0);
export default function HistorySyncPanel({onRefresh}){
 const [jobs,setJobs]=useState([]);
 const [loading,setLoading]=useState(true);
 const [running,setRunning]=useState(false);
 const [learning,setLearning]=useState(false);
 const [result,setResult]=useState(null);
 const [error,setError]=useState('');
 const operation=useRef(null);
 const [notice,setNotice]=useState('');
 const onRefreshRef=useRef(onRefresh);onRefreshRef.current=onRefresh;
 const fetcher=useCallback(async(action,signal)=>{
  const response=await fetch('/api/crm/zernio/history',action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action}),cache:'no-store',signal}:{cache:'no-store',signal});
  const json=await response.json();
  if(!signal.aborted&&Array.isArray(json.jobs)&&json.jobs.every(job=>['queued','running','complete','error'].includes(job?.status)))setJobs(json.jobs);
  if(!response.ok)throw new Error(json.error||'خطا در همگام‌سازی تاریخچه');
  if(!Array.isArray(json.jobs)||json.jobs.some(job=>!['queued','running','complete','error'].includes(job?.status)))throw new Error('HISTORY_STATUS_INVALID');
  return {jobs:json.jobs||[],idle:json.idle===true};
 },[]);
 useEffect(()=>{
  const controller=new AbortController();
  fetcher(null,controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message);})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>{controller.abort();operation.current?.abort();};
 },[fetcher]);

 async function train(){
  if(operation.current)return;
  const controller=new AbortController();operation.current=controller;
  setLearning(true);setError('');setNotice('');
  try{
   const r=await fetch('/api/crm/intelligence',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:controller.signal});
   const info=await r.json();
   if(!r.ok)throw new Error(info.error||'یادگیری انجام نشد');
   if(!controller.signal.aborted){setResult(info);await onRefreshRef.current?.();}
  }catch(e){if(!controller.signal.aborted)setError(e.message);}
  finally{operation.current=null;if(!controller.signal.aborted)setLearning(false);}
 }
 async function restart(){
  if(operation.current||loading)return;
  const controller=new AbortController();operation.current=controller;
  const {signal}=controller;
  setRunning(true);setError('');setNotice('');setResult(null);
  try{
   const snapshot=await fetcher(null,signal);
   const action=historyStartAction(jobs);
   // A background worker may have finished while this view showed pending work.
   const initial=action&&historyStartAction(snapshot.jobs)===action?await fetcher(action,signal):snapshot;
   const report=await stepHistorySync(initial.jobs,()=>fetcher('step',signal),{signal});
   if(!signal.aborted){
    if(report.state==='failed')setError(report.jobs.find(job=>job.status==='error')?.lastErrorCode||'HISTORY_STEP_FAILED');
    if(report.state==='unavailable')setError('HISTORY_STATUS_INVALID');
    if(report.state==='leased')setNotice('همگام‌سازی در جریان است. کمی بعد وضعیت را دوباره بررسی کنید.');
    if(report.state==='paused')setNotice('بخشی از تاریخچه بررسی شد. برای ادامه دوباره دکمه را بزنید.');
    await onRefreshRef.current?.();
   }
  }catch(e){if(!signal.aborted)setError(e.message);}
  finally{operation.current=null;if(!signal.aborted)setRunning(false);}
 }
 const visibleError=error||jobs.find(job=>job.status==='error')?.lastErrorCode;
 const action=historyStartAction(jobs);
 const complete=jobs.length>0&&jobs.every(x=>x.status==='complete');
 return <div className={styles.panel}>
  <div className={styles.header}>
   <span className={styles.icon}><DatabaseZap size={21}/></span>
   <div><strong>حافظهٔ مکالمات سیما</strong><p>بازخوانی پیام‌های قدیمی و استخراج نیازها از تمام مکالمات قابل‌دسترسی</p></div>
   {complete?<span className={styles.done}><CheckCircle2 size={14}/> تکمیل</span>:running?<span className={styles.live}><RefreshCw size={14}/> در حال همگام‌سازی</span>:null}
  </div>
  <div className={styles.metrics}><span>گفت‌وگوهای بررسی‌شده <b>{sum(jobs,'completedConversations').toLocaleString('fa-IR')}</b></span><span>پیام‌های بررسی‌شده <b>{sum(jobs,'importedMessages').toLocaleString('fa-IR')}</b></span><span>حساب‌های اجتماعی <b>{jobs.length.toLocaleString('fa-IR')}</b></span></div>
  <div className={styles.actions}>
   <button type="button" disabled={running||loading||learning} onClick={restart}><RefreshCw size={15}/> {action==='retry'?'تلاش دوباره برای همگام‌سازی':action===null?'ادامهٔ همگام‌سازی':complete?'بازخوانی دوبارهٔ تاریخچه':'شروع همگام‌سازی تاریخچه'}</button>
   <button type="button" disabled={running||learning} onClick={train}><Sparkles size={15}/> یادگیری از چت‌ها</button>
  </div>
  {result&&<p className={styles.result}>تحلیل {result.messagesAnalyzed.toLocaleString('fa-IR')} پیام · {result.phoneUpdates.toLocaleString('fa-IR')} شمارهٔ تأییدشده از متن · {result.newFields.toLocaleString('fa-IR')} فیلد جدید · {result.extractions.toLocaleString('fa-IR')} مقدار پیشنهادی برای بررسی</p>}
  {notice&&<p role="status">{notice}</p>}
  {visibleError&&<p role="alert" className={styles.error}><AlertCircle size={14}/> {historyErrors[visibleError]||(visibleError==='no_social_accounts_in_profile'?'ابتدا اینستاگرام کسب‌وکار را در بخش «اتصال‌ها» وصل کنید.':visibleError==='social_account_reconnect_required'?'ابتدا حساب را در بخش «اتصال‌ها» دوباره متصل کنید.':visibleError==='zernio_messages_permission_required'?'کلید Zernio باید مجوز Messages داشته باشد.':'همگام‌سازی متوقف شد. وضعیت اتصال را بررسی کنید و دوباره تلاش کنید.')}</p>}
  <small>پیام‌های قدیمی تا سقف قابل‌دسترسی Zernio بارگذاری می‌شوند. فیلدهای یادگرفته‌شده با شواهد پیام ساخته می‌شوند؛ اطلاعات نامطمئن در بخش «اطلاعات جدید» برای بررسی قرار می‌گیرند.</small>
 </div>;
}
