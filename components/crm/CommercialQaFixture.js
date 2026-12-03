'use client';
import {useState} from 'react';
import CrmOnboarding from './CrmOnboarding';
import ZernioConnection from './ZernioConnection';
import styles from './SimaWorkspace.module.css';

export default function CommercialQaFixture(){
 const [access,setAccess]=useState('inactive'),[connection,setConnection]=useState('first'),[detail,setDetail]=useState(false),[notice,setNotice]=useState('');
 const data={enabled:true,entitled:true,accounts:['connected','reconnect'].includes(connection)?
  [{id:'demo',platform:'instagram',username:'demo_shop',connected:connection==='connected'}]:[]};
 const sample={data,error:connection==='unavailable'?'وضعیت اتصال دریافت نشد. دوباره بررسی کنید.':'',loading:false,
  reload:()=>{setConnection('first');return data;}};
 return <main className={styles.workspace} style={{maxWidth:820,marginInline:'auto',padding:12}} dir="rtl">
  <h1>آزمون راه‌اندازی سیما</h1><p>نمونهٔ ساختگی برای آزمون رابط، بدون اتصال به حساب واقعی.</p>
  <div className={styles.toolbar}>
   <label>وضعیت اشتراک<select value={access} onChange={event=>{setAccess(event.target.value);setDetail(false);}}>
    <option value="inactive">بدون اشتراک</option><option value="upcoming">در انتظار شروع</option>
    <option value="active">فعال</option><option value="expired">پایان‌یافته</option>
   </select></label>
   <label>وضعیت حساب<select value={connection} onChange={event=>setConnection(event.target.value)}>
    <option value="first">حساب تازه</option><option value="unavailable">خطای اتصال</option>
    <option value="reconnect">نیاز به اتصال دوباره</option><option value="connected">وصل‌شده</option>
   </select></label>
  </div>
  {notice&&<p role="status">{notice}</p>}
  {detail?<ZernioConnection connection={sample} onAccount={()=>setNotice('بخش اشتراک‌ها')} onSupport={()=>setNotice('بخش پشتیبانی')} allowConnect={false}/>:
   <CrmOnboarding access={{state:access}} connection={sample} onAccount={()=>setNotice('بخش اشتراک‌ها')}
    onConnect={()=>setDetail(true)} onRetry={sample.reload} onSupport={()=>setNotice('بخش پشتیبانی')}/>}
 </main>;
}
