'use client';
import {useState} from 'react';
import {correctionEvidence,hidesSuggestion,summarizeCopilotLearning} from '../../lib/crm/copilot-learning.mjs';
import CopilotReviewFeedback,{actionLabels,feedbackLabels} from './CopilotReviewFeedback';
import CopilotLearningPanel from './CopilotLearningPanel';
import styles from './HumanReviewWorkspace.module.css';

const question='آدرس شعبه کجاست؟';
const corrected='خیابان دوم، پلاک ۵';
const candidate={suggestion:'خیابان سوم، پلاک ۵'};
const sample=[{question,answer:corrected,customerId:'demo-1'},{question:'نشانی شعبه چیست؟',answer:corrected,customerId:'demo-2'}];
const learning=summarizeCopilotLearning({unanswered:sample,corrections:sample});

export default function CopilotQaFixture(){
 const [verdict,setVerdict]=useState(null);
 const [error,setError]=useState(false);
 const [draft,setDraft]=useState(null);
 function submit(next,evidence){
  if(next==='edited'&&!correctionEvidence({question:evidence.learningQuestion,answer:evidence.correctedText},question,candidate.suggestion)){
   setError(true);return;
  }
  setError(false);setVerdict(next);
 }
 return <main className={styles.shell} dir="rtl" style={{maxWidth:720,marginInline:'auto',paddingInline:16}}>
  <h1>آزمون نظارت انسانی سیما</h1>
  <p>همهٔ نمونه‌ها ساختگی‌اند و تغییرات فقط در همین صفحه می‌مانند.</p>
  <section className={styles.insights}>
   <div className={styles.copilot}>
    <h2>{question}</h2>
    {!hidesSuggestion({verdict})&&<p>{candidate.suggestion}</p>}
    {verdict?<p role="status">{feedbackLabels[verdict]}</p>:<CopilotReviewFeedback candidate={candidate} submit={submit}/>}
    {error&&<p role="alert">اصلاح نامعتبر است.</p>}
    <button type="button" onClick={()=>{setVerdict(null);setError(false);}}>بازنشانی نمونه</button>
    <p>{actionLabels.wait_for_inbound}</p>
   </div>
  </section>
  <CopilotLearningPanel report={learning} onDraft={setDraft}/>
  {draft&&<section aria-label="پیش‌نویس تأییدنشده"><h2>پیش‌نویس تأییدنشده</h2><p>{draft.question}</p><p>{draft.answer}</p></section>}
 </main>;
}
