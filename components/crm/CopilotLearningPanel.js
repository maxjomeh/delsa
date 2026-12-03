import styles from './KnowledgeWorkspace.module.css';

const number = value => value.toLocaleString('fa-IR');
const areas = {support:'ساعات و پشتیبانی',location:'نشانی و شعبه',delivery:'ارسال و تحویل',process:'راهنمای انجام کار',other:'سایر پرسش‌های کسب‌وکار'};

export default function CopilotLearningPanel({report,error,onDraft}) {
 return <section className={styles.auditPanel} aria-label="یادگیری از بررسی انسانی" dir="rtl">
  <strong>شکاف‌های دانش و اصلاح‌های انسانی</strong>
  {error&&<p role="status">گزارش یادگیری فعلاً در دسترس نیست.</p>}
  {report&&<>
   <div className={styles.auditCounts}>
    <span>پرسش‌های تکراری بدون پاسخ معتبر: {number(report.recurringGaps)}</span>
    <span>گروه‌های دارای اصلاح متناقض: {number(report.conflictingCorrections)}</span>
   </div>
   {report.gaps.length>0&&<ul>{report.gaps.map((gap,index)=><li key={index}>{areas[gap.area]} · {number(gap.support)} مشتری</li>)}</ul>}
   {report.drafts.length>0?<div className={styles.auditIssues}>{report.drafts.map(draft=><button type="button" key={draft.question} onClick={()=>onDraft(draft)}>
    <strong dir="auto">{draft.question}</strong><span>بازکردن پیش‌نویس از {number(draft.support)} اصلاح هم‌خوان</span>
   </button>)}</div>:<small>پیش‌نویس قابل بررسی از اصلاح‌های هم‌خوان پیدا نشد.</small>}
   {report.truncated&&<p>این گزارش بخشی از داده‌های ۹۰ روز اخیر را پوشش می‌دهد.</p>}
  </>}
 </section>;
}
