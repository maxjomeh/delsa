'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {DatabaseZap,RefreshCw,Sparkles,CheckCircle2,AlertCircle} from 'lucide-react';
import styles from './HistorySyncPanel.module.css';
import {historyWorkPending,stepHistorySync} from '../../lib/crm/history-sync-client.mjs';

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
  if(!response.ok)throw new Error(json.error||'خطا در همگام‌سازی تاریخچه');
  if(!signal.aborted)setJobs(json.jobs||[]);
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
   // A queued or running job can be resumed without resetting completed jobs.
   const initial=historyWorkPending(jobs)?await fetcher(null,signal):await fetcher('start',signal);
   const report=await stepHistorySync(initial.jobs,()=>fetcher('step',signal),{signal});
   if(!signal.aborted){
    if(report.state==='leased')setNotice('همگام‌سازی در جریان است. کمی بعد وضعیت را دوباره بررسی کنید.');
    if(report.state==='paused')setNotice('بخشی از تاریخچه بررسی شد. برای ادامه دوباره دکمه را بزنید.');
    await onRefreshRef.current?.();
   }
  }catch(e){if(!signal.aborted)setError(e.message);}
  finally{operation.current=null;if(!signal.aborted)setRunning(false);}
 }
 const complete=jobs.length>0&&jobs.every(x=>x.status==='complete');
 return <div className={styles.panel}>
  <div className={styles.header}>
   <span className={styles.icon}><DatabaseZap size={21}/></span>
   <div><strong>حافظهٔ مکالمات سیما</strong><p>بازخوانی پیام‌های قدیمی و استخراج نیازها از تمام مکالمات قابل‌دسترسی</p></div>
   {complete?<span className={styles.done}><CheckCircle2 size={14}/> تکمیل</span>:running?<span className={styles.live}><RefreshCw size={14}/> در حال همگام‌سازی</span>:null}
  </div>
  <div className={styles.metrics}><span>گفت‌وگوهای بررسی‌شده <b>{sum(jobs,'completedConversations').toLocaleString('fa-IR')}</b></span><span>پیام‌های دریافت‌شده <b>{sum(jobs,'importedMessages').toLocaleString('fa-IR')}</b></span><span>حساب‌های اجتماعی <b>{jobs.length.toLocaleString('fa-IR')}</b></span></div>
  <div className={styles.actions}>
   <button type="button" disabled={running||loading||learning} onClick={restart}><RefreshCw size={15}/> {historyWorkPending(jobs)?'ادامهٔ همگام‌سازی':complete?'بازخوانی دوبارهٔ تاریخچه':'شروع همگام‌سازی تاریخچه'}</button>
   <button type="button" disabled={running||learning} onClick={train}><Sparkles size={15}/> یادگیری از چت‌ها</button>
  </div>
  {result&&<p className={styles.result}>تحلیل {result.messagesAnalyzed.toLocaleString('fa-IR')} پیام · {result.phoneUpdates.toLocaleString('fa-IR')} شمارهٔ تأییدشده از متن · {result.newFields.toLocaleString('fa-IR')} فیلد جدید · {result.extractions.toLocaleString('fa-IR')} مقدار پیشنهادی برای بررسی</p>}
  {notice&&<p role="status">{notice}</p>}
  {error&&<p role="alert" className={styles.error}><AlertCircle size={14}/> {error==='no_social_accounts_in_profile'?'ابتدا اینستاگرام کسب‌وکار را در بخش «اتصال‌ها» وصل کنید.':error==='social_account_reconnect_required'?'ابتدا حساب را در بخش «اتصال‌ها» دوباره متصل کنید.':error==='zernio_messages_permission_required'?'کلید Zernio باید مجوز Messages داشته باشد.':error}</p>}
  <small>پیام‌های قدیمی تا سقف قابل‌دسترسی Zernio بارگذاری می‌شوند. فیلدهای یادگرفته‌شده با شواهد پیام ساخته می‌شوند؛ اطلاعات نامطمئن در بخش «اطلاعات جدید» برای بررسی قرار می‌گیرند.</small>
 </div>;
}
