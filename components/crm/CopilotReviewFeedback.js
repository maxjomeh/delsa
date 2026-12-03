'use client';
import {useState} from 'react';
import styles from './HumanReviewWorkspace.module.css';

export const feedbackLabels = {useful:'پیشنهاد تأیید شد',incorrect:'پیشنهاد رد شد',edited:'اصلاح برای یادگیری ثبت شد',missing_knowledge:'کمبود دانش ثبت شد'};
export const actionLabels = {
 wait_for_inbound:'مهلت پاسخ اینستاگرام تمام شده است. برای نوبت جدید منتظر پیام مشتری بمانید.',
 owner_review:'این پیام نیازمند بررسی مدیر است.',
 write_manually:'پیشنهاد قبلی کنار گذاشته شد. پاسخ را دستی بررسی و بنویسید.',
 review_reply:'پاسخ مستند را با آخرین پیام و سابقهٔ همین گفتگو تطبیق دهید.',
 resolve_conflict:'پاسخ‌های متناقض را در دانش کسب‌وکار بررسی کنید.',
 verify_business_knowledge:'پاسخ معتبر را از مسئول کسب‌وکار بپرسید و در صورت تکرار، در دانش ثبت کنید.',
 clarify_or_verify:'اگر سؤال مبهم است، یک سؤال روشن‌کننده بنویسید. اگر پاسخ مشخص نیست، ابتدا آن را بررسی کنید.',
};

export default function CopilotReviewFeedback({candidate,busy,submit,initialQuestion=''}) {
 const [editing,setEditing]=useState(false);
 const [question,setQuestion]=useState('');
 const [answer,setAnswer]=useState('');
 return <div className={styles.feedback}>
  {candidate.suggestion&&<><button disabled={busy} type="button" onClick={()=>submit('useful')}>تأیید پیشنهاد</button>
   <button disabled={busy} type="button" onClick={()=>submit('incorrect')}>رد پیشنهاد</button></>}
  <button disabled={busy} type="button" onClick={()=>submit('missing_knowledge')}>ثبت کمبود دانش</button>
  {!editing?<button disabled={busy} type="button" onClick={()=>{setEditing(true);setQuestion(initialQuestion);setAnswer(candidate.suggestion||'');}}>ثبت اصلاح برای یادگیری</button>:<>
   <label>سؤال عمومی<textarea dir="auto" rows={2} maxLength={300} value={question} onChange={e=>setQuestion(e.target.value)}/></label>
   <label>پاسخ اصلاح‌شدهٔ عمومی<textarea dir="auto" rows={3} maxLength={2000} value={answer} onChange={e=>setAnswer(e.target.value)}/></label>
   <small>سؤال و پاسخ باید برای همهٔ مشتریان کاربرد داشته باشند. نام، شماره تماس و جزئیات سفارش را وارد نکنید.</small>
   <button disabled={busy||!question.trim()||!answer.trim()||answer.trim()===candidate.suggestion?.trim()} type="button"
    onClick={()=>submit('edited',{learningQuestion:question,correctedText:answer})}>ثبت اصلاح، بدون ارسال</button>
   <button disabled={busy} type="button" onClick={()=>setEditing(false)}>انصراف</button>
  </>}
 </div>;
}
