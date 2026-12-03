'use client';
import styles from './CrmOnboarding.module.css';
import {connectionState} from '../../lib/crm/commercial-readiness.mjs';

const date = value => new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'}).format(value);
const accessCopy = {
 inactive:['اشتراک سیما فعال نیست','پس از فعال‌سازی اشتراک، می‌توانید حساب کاری خود را متصل کنید.'],
 upcoming:['اشتراک سیما هنوز شروع نشده است','کار با سیما از زمان آغاز اشتراک در دسترس است.'],
 expired:['اشتراک سیما پایان یافته است','برای دسترسی دوباره به پرونده‌ها و اتصال‌ها، اشتراک را تمدید کنید.'],
 unavailable:['وضعیت دسترسی سیما تأیید نشد','دوباره بررسی کنید. اگر مشکل ادامه داشت، با پشتیبانی دلسا تماس بگیرید.'],
 checking:['در حال بررسی اشتراک سیما','وضعیت دسترسی در حال بررسی است.'],
};
const connectionCopy = {
 checking:'در حال بررسی حساب‌های متصل…',
 unknown:'هنوز وضعیت حساب تأیید نشده است.',
 unavailable:'دریافت وضعیت اتصال انجام نشد.',
 restricted:'برای اتصال حساب، اشتراک سیما باید فعال باشد.',
 disabled:'سرویس اتصال در حال حاضر در دسترس نیست. از پشتیبانی پیگیری کنید.',
 first:'برای شروع، یک حساب حرفه‌ای Business یا Creator را متصل کنید.',
 reconnect:'برای دریافت پیام‌های تازه، مجوز حساب اینستاگرام را دوباره تأیید کنید.',
 connected:'حساب اینستاگرام در فهرست حساب‌های متصل تأیید شد.',
};

export default function CrmOnboarding({access,connection={},onAccount,onConnect,onRetry,onSupport}) {
 const state = connectionState(connection);
 if (access.state==='active'&&state==='connected') return null;
 const active = access.state==='active';
 const [heading,description]=active?['راه‌اندازی سیما',connectionCopy[state]]:accessCopy[access.state];
 return <section className={styles.guide} dir="rtl" aria-label="راهنمای راه‌اندازی سیما">
  <h2>{heading}</h2><p>{description}</p>
  {access.at!=null&&<p>{access.state==='upcoming'?'شروع اشتراک:':'پایان اشتراک:'} {date(access.at)}</p>}
  {active&&<ol className={styles.steps}>
   <li>اشتراک سیما فعال است</li>
   <li aria-current="step">اتصال حساب کاری</li>
   <li>بررسی اولین پیام در صندوق مکالمات</li>
  </ol>}
  <div className={styles.actions}>
   {!active&&['inactive','upcoming','expired'].includes(access.state)&&<button type="button" onClick={onAccount}>مشاهدهٔ اشتراک‌ها</button>}
   {active&&['first','reconnect','unknown','unavailable','disabled'].includes(state)&&<button type="button" onClick={onConnect}>رفتن به اتصال حساب</button>}
   {(access.state==='unavailable'||state==='unavailable')&&<button type="button" onClick={onRetry}>بررسی دوباره</button>}
   {(access.state==='expired'||access.state==='unavailable'||['disabled','unavailable'].includes(state))&&<button type="button" onClick={onSupport}>پشتیبانی دلسا</button>}
  </div>
 </section>;
}
