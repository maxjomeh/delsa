'use client';
import {useEffect,useRef,useState} from 'react';
import {connectionRecovery,connectionState} from '../../lib/crm/commercial-readiness.mjs';
import styles from './SimaWorkspace.module.css';

export default function ZernioConnection({connection,onAccount,onSupport,onInbox,allowConnect=true}){
 const {data,loading,error,reload}=connection;
 const running=useRef(false);
 const [busy,setBusy]=useState(false);
 const [connectError,setConnectError]=useState('');
 const [returned,setReturned]=useState(false);
 const state=connectionState(connection);

 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  if(params.get('sima_section')==='connections'&&['connected','error','accountId'].some(key=>params.has(key)))setReturned(true);
 },[]);

 async function connectInstagram(){
  if(running.current||!['first','reconnect','connected'].includes(state))return;
  running.current=true;setBusy(true);setConnectError('');setReturned(false);
  try{
   const response=await fetch('/api/crm/zernio',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'connect',platform:'instagram'})
   });
   if(!response.ok)throw Error(connectionRecovery(response.status));
   const result=await response.json();
   const url=new URL(result.url);
   if(url.protocol!=='https:'||url.username||url.password)throw Error(connectionRecovery(503));
   window.location.assign(url.toString());
  }catch(e){
   setConnectError(e.message);running.current=false;setBusy(false);
  }
 }

 const canConnect=['first','reconnect','connected'].includes(state);
 const accounts=(data?.accounts||[]).filter(account=>account.platform==='instagram');
 return <section className={styles.panel} dir="rtl" aria-label="اتصال اینستاگرام کسب‌وکار">
  <h3>اتصال اینستاگرام کسب‌وکار</h3>
  <ol>
   <li>در اینستاگرام، حساب حرفه‌ای Business یا Creator را انتخاب کنید.</li>
   <li>اتصال را شروع کنید و دسترسی پیام‌ها را در صفحهٔ رسمی اینستاگرام تأیید کنید.</li>
   <li>به دلسا برگردید و بررسی کنید که حساب در فهرست زیر «متصل» باشد.</li>
  </ol>
  <p>رمز اینستاگرام را اینجا وارد نکنید. پاسخ خودکار غیرفعال است.</p>
  {loading&&<p role="status">در حال بررسی وضعیت اتصال…</p>}
  {(connectError||error)&&<p className={styles.error} role="alert">{connectError||error}</p>}
  {returned&&!loading&&<p role="status">{state==='connected'?'اتصال حساب در فهرست تأیید شد.':'بازگشت از اینستاگرام ثبت شد. اگر حساب متصل نیست، وضعیت را دوباره بررسی کنید یا اتصال را از ابتدا انجام دهید.'}</p>}
  {state==='disabled'&&<p>اتصال فعلاً در دسترس نیست. با پشتیبانی دلسا تماس بگیرید.</p>}
  {state==='restricted'&&<p>برای اتصال حساب، اشتراک فعال سیما لازم است.</p>}
  {state==='first'&&<p>هنوز حسابی متصل نشده است.</p>}
  {state==='reconnect'&&<p>حساب ثبت شده است اما اتصال فعال نیست. مجوزها را دوباره در اینستاگرام تأیید کنید.</p>}
  <div className={styles.actions}>
   {canConnect&&allowConnect&&<button type="button" onClick={connectInstagram} disabled={busy||loading}>{busy?'در حال انتقال…':state==='reconnect'?'اتصال دوباره به اینستاگرام':'اتصال اینستاگرام'}</button>}
   <button type="button" disabled={busy||loading} onClick={()=>{setConnectError('');reload();}}>به‌روزرسانی وضعیت</button>
   {state==='connected'&&onInbox&&<button type="button" onClick={onInbox}>باز کردن صندوق مکالمات</button>}
   {state==='restricted'&&<button type="button" onClick={onAccount}>مشاهدهٔ اشتراک‌ها</button>}
   {['unavailable','disabled'].includes(state)&&<button type="button" onClick={onSupport}>پشتیبانی دلسا</button>}
  </div>
  {accounts.length>0&&<div className={styles.records}>{accounts.map(account=><article key={account.id}><div>
   <strong dir="ltr">@{account.username||'Instagram'}</strong>
   <small>{account.connected&&!account.needsReconnect?'متصل به سیما':'نیاز به اتصال دوباره'}</small>
  </div></article>)}</div>}
  {state==='connected'&&<p>پیام‌های تازه را در صندوق مکالمات بررسی کنید. نمایش حساب در این فهرست، دریافت یا ارسال موفق پیام را تأیید نمی‌کند.</p>}
 </section>;
}
