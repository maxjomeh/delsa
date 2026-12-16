'use client';
import {useEffect,useState} from 'react';
const sessionLabels={
 'not-connected':'اتصال دیجی‌فای برقرار نیست.',
 unverified:'اطلاعات ورود ذخیره شده؛ ورود به دیجی‌فای هنوز تأیید نشده.',
 connected:'نشست فعال دیجی‌فای تأیید شده.',
 'needs-check':'نشست قبلاً تأیید شده و نیاز به بررسی دوباره دارد.',
 'reconnect-required':'نشست منقضی یا لغو شده؛ اتصال مجدد لازم است.',
};
const endpoint='/api/apu/digify-credentials';
export default function ApuDigifySignIn(){
 const [availability,setAvailability]=useState('checking');
 const [session,setSession]=useState('not-connected');
 const [pilot,setPilot]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let current=true;
  fetch(endpoint,{cache:'no-store'}).then(async r=>{
   if(!current)return;
   if(!r.ok){setAvailability('unavailable');return;}
   const v=await r.json();if(current){setPilot(v.pilot===true);setSession(Object.hasOwn(sessionLabels,v.session)?v.session:'not-connected');setAvailability('ready');}
  }).catch(()=>{if(current)setAvailability('unavailable');});
  return ()=>{current=false;};
 },[attempt]);
 async function submit(e){
  e.preventDefault();if(availability!=='ready'||busy)return;
  const form=e.currentTarget, fields=new FormData(form);
  setBusy(true);setSession('unverified');setNotice('');
  try{
   const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pilot?{action:'verify'}:{username:fields.get('username'),password:fields.get('password')})});
   if(!result.ok)throw new Error();
   const {session}=await result.json();
   form.reset();setSession(Object.hasOwn(sessionLabels,session)?session:'unverified');
  }catch{if(form.elements.password)form.elements.password.value='';setNotice(pilot?'بررسی نشست انجام نشد.':'ذخیره انجام نشد. رمز در فرم نگه داشته نشد.');}
  finally{setBusy(false);}
 }
 return <section aria-label="ورود دیجی‌فای">
  <h3>ورود دیجی‌فای</h3>
  {pilot?<p>نشست فروشگاه در مرورگر اختصاصی دوباره بررسی می‌شود.</p>:<p>ذخیرهٔ اطلاعات ورود به معنی اتصال فعال به دیجی‌فای نیست.</p>}
  {availability==='checking'&&<p role="status">در حال بررسی امکان ذخیرهٔ امن…</p>}
  {availability==='unavailable'&&<p role="status">تنظیمات ذخیره شده، اما ثبت امن اطلاعات ورود دیجی‌فای فعلاً در دسترس نیست. <button type="button" onClick={()=>{setAvailability('checking');setAttempt(x=>x+1);}}>بررسی دوباره</button></p>}
  {availability==='ready'&&<p role="status">{pilot&&session==='unverified'?'نشست فروشگاه تأیید نشده است.':sessionLabels[session]}</p>}
  <form className="customer-form" onSubmit={submit}>
   <fieldset disabled={availability!=='ready'||busy}>
    {!pilot&&<><label>نام کاربری دیجی‌فای<input name="username" autoComplete="off" maxLength={255} required dir="ltr"/></label>
    <label>رمز عبور دیجی‌فای<input name="password" type="password" autoComplete="new-password" maxLength={500} required dir="ltr"/></label></>}
    <button disabled={availability!=='ready'||busy} className="customer-primary" type="submit">{busy?'در حال بررسی اتصال…':'اتصال به فروشگاه'}</button>
   </fieldset>
  </form>
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
