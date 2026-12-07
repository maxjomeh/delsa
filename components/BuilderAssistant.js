'use client';

import {useState} from 'react';
import {applyAssistantChanges} from '../lib/builder-assistant';
import BuilderSiteView from './BuilderSiteView';
import ui from './BuilderVisualEditor.module.css';

const errors = {
  quota:'سهمیهٔ ماهانهٔ هوش مصنوعی سایت‌ساز تمام شده است.',
  unavailable:'دستیار فعلاً در دسترس نیست. کمی بعد دوباره امتحان کن.',
  forbidden:'دستیار برای این حساب در دسترس نیست.',
  unauthorized:'برای استفاده از دستیار، دوباره وارد حساب شو.'
};

export default function BuilderAssistant({site, doc, page, disabled, onApply}) {
  const [prompt, setPrompt] = useState('');
  const [turns, setTurns] = useState([]);
  const [proposal, setProposal] = useState(null);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const current = proposal?.draft === doc && proposal.page === page.id;
  const preview = current ? applyAssistantChanges(doc, page.id, proposal.changes) : null;

  async function send(event) {
    event.preventDefault();
    const request = prompt.trim();
    if (!request || pending || disabled) return;
    setPending(true);
    setProposal(null);
    setStatus('');
    try {
      const previous = turns.at(-1);
      const response = await fetch('/api/builder/assistant', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          site:site.id, page:page.id, prompt:request,
          previous:previous ? previous.request + '\n' + previous.message : '',
          draft:{template:doc.template, color:doc.color, pages:[{
            id:page.id, title:page.title,
            blocks:page.blocks.map(({id,type,title,text,button}) => ({id,type,title,text:text?.slice(0,400),button}))
          }]}
        })
      });
      const result = await response.json();
      if (!response.ok) {
        setStatus(errors[result.error] || errors.unavailable);
        return;
      }
      applyAssistantChanges(doc,page.id,result.changes);
      setTurns(items => [...items.slice(-5), {request,message:result.message}]);
      setPrompt('');
      if (result.changes.length) setProposal({draft:doc, page:page.id, changes:result.changes});
    } catch {
      setStatus(errors.unavailable);
    } finally {
      setPending(false);
    }
  }

  return <details className={ui.assistant} dir="rtl">
    <summary>دستیار طراحی سایت</summary>
    <div role="log" aria-label="گفت‌وگو با دستیار">
      {turns.map(({request,message}, index) => <div key={index}><p><strong>شما</strong> {request}</p><p><strong>دلسا</strong> {message}</p></div>)}
    </div>
    <form onSubmit={send}>
      <label>چه تغییری می‌خوای؟
        <textarea value={prompt} onChange={event => setPrompt(event.target.value)} rows={2} maxLength={1200}
          placeholder="مثلاً رنگ سایت رو سبز کن و عنوان بخش اول رو کوتاه‌تر بنویس."/>
      </label>
      <button disabled={disabled || pending || !prompt.trim()}>{pending ? 'در حال آماده‌سازی…' : 'ارسال'}</button>
    </form>
    {status && <p role="status">{status}</p>}
    {proposal && !current && <p role="status">صفحه یا پیش‌نویس عوض شده است. درخواست را دوباره بفرست.</p>}
    {preview && <div>
      <details>
        <summary>پیش‌نمایش تغییرات پیشنهادی</summary>
        <BuilderSiteView name={site.name} document={preview} pageSlug={page.slug} preview/>
      </details>
      <button type="button" disabled={disabled} onClick={() => {
        onApply(preview);
        setProposal(null);
        setStatus('تغییرات به پیش‌نویس اضافه شد. با «برگشت» می‌تونی لغوش کنی.');
      }}>اعمال در پیش‌نویس</button>
      <button type="button" onClick={() => setProposal(null)}>رد پیشنهاد</button>
    </div>}
  </details>;
}
