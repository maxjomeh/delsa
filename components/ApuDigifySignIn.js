'use client';
import {useEffect,useState} from 'react';
const endpoint='/api/apu/digify-credentials';
export default function ApuDigifySignIn(){
 const [availability,setAvailability]=useState('checking');
 const [stored,setStored]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let current=true;
  fetch(endpoint,{cache:'no-store'}).then(async r=>{
   if(!current)return;
   if(!r.ok){setAvailability('unavailable');return;}
   const v=await r.json();if(current){setStored(v.saved===true);setAvailability('ready');}
  }).catch(()=>{if(current)setAvailability('unavailable');});
  return ()=>{current=false;};
 },[attempt]);
 async function submit(e){
  e.preventDefault();if(availability!=='ready'||busy)return;
  const form=e.currentTarget, fields=new FormData(form);
  setBusy(true);setNotice('');
  try{
   const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:fields.get('username'),password:fields.get('password')})});
   if(!result.ok)throw new Error();
   form.reset();setStored(true);setNotice('اطلاعات رمزگذاری و ذخیره شد؛ ورود به دیجی‌فای هنوز تأیید نشده است.');
  }catch{form.elements.password.value='';setNotice('ذخیره انجام نشد. رمز در فرم نگه داشته نشد.');}
  finally{setBusy(false);}
 }
 return <section aria-label="ورود دیجی‌فای">
  <h3>ورود دیجی‌فای</h3>
  <p>ذخیرهٔ اطلاعات ورود به معنی اتصال فعال به دیجی‌فای نیست.</p>
  {availability==='checking'&&<p role="status">در حال بررسی امکان ذخیرهٔ امن…</p>}
  {availability==='unavailable'&&<p role="status">اول تنظیمات فروشگاه را ذخیره کن. اگر قبلاً ذخیره شده، ثبت اطلاعات ورود در این نسخه هنوز در دسترس نیست. <button type="button" onClick={()=>{setAvailability('checking');setAttempt(x=>x+1);}}>بررسی دوباره</button></p>}
  {stored&&<p role="status">اطلاعات ورود ذخیره شده؛ نشست دیجی‌فای تأیید نشده.</p>}
  <form className="customer-form" onSubmit={submit}>
   <fieldset disabled={availability!=='ready'||busy}>
    <label>نام کاربری دیجی‌فای<input name="username" autoComplete="off" maxLength={255} required dir="ltr"/></label>
    <label>رمز عبور دیجی‌فای<input name="password" type="password" autoComplete="new-password" maxLength={500} required dir="ltr"/></label>
    <button disabled={availability!=='ready'||busy} className="customer-primary" type="submit">{busy?'در حال ذخیره…':'ذخیرهٔ امن اطلاعات ورود'}</button>
   </fieldset>
  </form>
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
