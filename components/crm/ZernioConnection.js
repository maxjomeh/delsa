'use client';
import {useEffect,useRef,useState} from 'react';
import {connectionRecovery,connectionState} from '../../lib/crm/commercial-readiness.mjs';
import styles from './SimaWorkspace.module.css';

export default function ZernioConnection({connection,onAccount,onSupport,onInbox,allowConnect=true,platform='instagram'}){
 const {data,loading,error,reload}=connection;
 const running=useRef(false);
 const [busy,setBusy]=useState(false);
 const [connectError,setConnectError]=useState('');
 const [returned,setReturned]=useState(null);
 const isWhatsApp=platform==='whatsapp';
 const name=isWhatsApp?'واتس‌اپ بیزینس':'اینستاگرام';
 const title=isWhatsApp?'اتصال واتس‌اپ بیزینس':`اتصال ${name} کسب‌وکار`;
 const state=connectionState(connection,platform);

 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  const target=params.get('sima_connect')||'instagram';
  if(target===platform&&params.get('sima_section')==='connections'&&['connected','error','accountId'].some(key=>params.has(key)))setReturned({failed:params.has('error'),accountId:params.get('accountId')});
 },[platform]);

 async function connectAccount(){
  if(running.current||!['first','reconnect','connected'].includes(state))return;
  running.current=true;setBusy(true);setConnectError('');setReturned(null);
  try{
   const response=await fetch('/api/crm/zernio',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'connect',platform})
   });
   if(!response.ok){
    const failure=isWhatsApp?await response.json().catch(()=>null):null;
    if(typeof failure?.reference==='string'&&/^[a-f0-9-]{36}$/.test(failure.reference)){
     throw Error(`شروع اتصال واتس‌اپ ممکن نشد. کد پیگیری: ${failure.reference}`);
    }
    throw Error(connectionRecovery(response.status));
   }
   const result=await response.json();
   const url=new URL(result.url);
   if(url.protocol!=='https:'||url.username||url.password)throw Error(connectionRecovery(503));
   window.location.assign(url.toString());
  }catch(e){
   setConnectError(e.message);running.current=false;setBusy(false);
  }
 }

 const canConnect=['first','reconnect','connected'].includes(state);
 const accounts=(data?.accounts||[]).filter(account=>account.platform===platform);
 return <section className={styles.panel} dir="rtl" aria-label={title}>
  <h3>{title}</h3>
  {isWhatsApp?<ol>
   <li>با حساب متای مدیر کسب‌وکار وارد شوید و دسترسی واتس‌اپ را تأیید کنید.</li>
   <li>شمارهٔ واتس‌اپ بیزینس را انتخاب کنید و پس از بازگشت، وضعیت آن را در فهرست بررسی کنید.</li>
  </ol>:<ol>
   <li>در اینستاگرام، حساب حرفه‌ای Business یا Creator را انتخاب کنید.</li>
   <li>اتصال را شروع کنید و دسترسی پیام‌ها را در صفحهٔ رسمی اینستاگرام تأیید کنید.</li>
   <li>به دلسا برگردید و بررسی کنید که حساب در فهرست زیر «متصل» باشد.</li>
  </ol>}
  <p>رمز حساب را اینجا وارد نکنید. پاسخ خودکار غیرفعال است.</p>
  {loading&&<p role="status">در حال بررسی وضعیت اتصال…</p>}
  {(connectError||error)&&<p className={styles.error} role="alert">{connectError||error}</p>}
  {returned&&!loading&&<p role="status">{returned.failed?'اتصال انجام نشد. وضعیت حساب را بررسی کنید و دوباره تلاش کنید.':accounts.some(account=>account.id===returned.accountId&&account.connected&&!account.needsReconnect)?'اتصال حساب در فهرست تأیید شد.':`بازگشت از ${name} ثبت شد. اگر حساب متصل نیست، وضعیت را دوباره بررسی کنید یا اتصال را از ابتدا انجام دهید.`}</p>}
  {state==='disabled'&&<p>اتصال فعلاً در دسترس نیست. با پشتیبانی دلسا تماس بگیرید.</p>}
  {state==='restricted'&&<p>برای اتصال حساب، اشتراک فعال سیما لازم است.</p>}
  {state==='first'&&<p>هنوز حسابی متصل نشده است.</p>}
  {state==='reconnect'&&<p>حساب ثبت شده است اما اتصال فعال نیست. مجوزها را دوباره در {name} تأیید کنید.</p>}
  <div className={styles.actions}>
   {canConnect&&allowConnect&&<button type="button" onClick={connectAccount} disabled={busy||loading}>{busy?'در حال انتقال…':state==='reconnect'?`اتصال دوباره به ${name}`:`اتصال ${name}`}</button>}
   <button type="button" disabled={busy||loading} onClick={()=>{setConnectError('');reload();}}>به‌روزرسانی وضعیت</button>
   {state==='connected'&&onInbox&&<button type="button" onClick={onInbox}>باز کردن صندوق مکالمات</button>}
   {state==='restricted'&&<button type="button" onClick={onAccount}>مشاهدهٔ اشتراک‌ها</button>}
   {['unavailable','disabled'].includes(state)&&<button type="button" onClick={onSupport}>پشتیبانی دلسا</button>}
  </div>
  {accounts.length>0&&<div className={styles.records}>{accounts.map(account=><article key={account.id}><div>
   <strong dir="ltr">{!isWhatsApp&&account.username?'@':''}{account.username||name}</strong>
   <small>{account.connected&&!account.needsReconnect?'متصل به سیما':'نیاز به اتصال دوباره'}</small>
  </div></article>)}</div>}
  {state==='connected'&&onInbox&&<p>پیام‌های تازه را در صندوق مکالمات بررسی کنید. نمایش حساب در این فهرست، دریافت یا ارسال موفق پیام را تأیید نمی‌کند.</p>}
  {isWhatsApp&&<p>این بخش برای اتصال حساب است. دریافت و ارسال پیام واتس‌اپ در سیما هنوز فعال نشده است.</p>}
 </section>;
}
