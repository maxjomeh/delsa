'use client';

import {useEffect, useState} from 'react';
import Link from 'next/link';
import '../../../home.css';
import '../../../pages.css';
import HomeHeader from '../../../../components/home/HomeHeader';
import SiteFooter from '../../../../components/home/SiteFooter';
import BuilderVisualEditor from '../../../../components/BuilderVisualEditor';
import {normalizeDocument, starter, templates} from '../../../../lib/site-builder';

const demoName = 'فروشگاه نمونه';
const defaultTemplate = 'catalog';
const storageKey = 'delsa-design-demo-v1';

function openTemplate(template) {
  try {
    const saved = localStorage.getItem(template === defaultTemplate ? storageKey : `${storageKey}:${template}`);
    const draft = saved ? normalizeDocument(JSON.parse(saved)) : null;
    if (draft?.pages.length) return draft;
  } catch {
    // The demo also works when browser storage is unavailable.
  }
  return starter(template, demoName);
}

export default function DesignerDemo() {
  const [template, setTemplate] = useState(defaultTemplate);
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(null);
  const [notice, setNotice] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const draft = openTemplate(defaultTemplate);
    setDoc(draft);
    setPage(draft.pages[0].id);
  }, []);

  function selectTemplate(next) {
    if (dirty && !window.confirm('تغییرات ذخیره نشده‌اند. قالب را عوض می‌کنی؟')) return;
    const draft = openTemplate(next);
    setTemplate(next);
    setDoc(draft);
    setPage(draft.pages[0].id);
    setDirty(false);
    setNotice('');
  }

  function save() {
    try {
      const key = template === defaultTemplate ? storageKey : `${storageKey}:${template}`;
      localStorage.setItem(key, JSON.stringify(normalizeDocument(doc)));
      setDirty(false);
      setNotice('نمونه روی همین دستگاه ذخیره شد. برای ساخت و انتشار سایت خودت، وارد پنل شو.');
    } catch {
      setNotice('مرورگر اجازهٔ ذخیره روی دستگاه را نداد.');
    }
  }

  return <div className="hx">
    <HomeHeader home={false}/>
    <main className="hx-demo-shell">
      <header style={{display:'flex', alignItems:'center', justifyContent:'space-between', gap:15, flexWrap:'wrap'}}>
        <div>
          <Link href="/builder">DELSA · سایت‌ساز</Link>
          <h1 style={{fontSize:24}}>ویرایشگر را امتحان کن</h1>
          <p style={{fontSize:16, color:'var(--muted)'}}>این یک سایت نمونه است؛ تغییرات به حساب یا سایت مشتریان متصل نیست.</p>
        </div>
        <Link className="button small" href="/dashboard?tab=builder">ساخت سایت در پنل من</Link>
      </header>
      <label>
        قالب نمونه{' '}
        <select value={template} onChange={event => selectTemplate(event.target.value)} disabled={!doc}>
          <option value={defaultTemplate}>ویترین نمونه</option>
          {templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {notice && <p role="status">{notice}</p>}
      {doc ? <BuilderVisualEditor
        key={template}
        site={{id:'demo', name:demoName}}
        db={null}
        document={doc}
        pageId={page}
        onPage={setPage}
        onChange={draft => { setDoc(draft); setDirty(true); }}
        access
        busy={false}
        allowUploads={false}
        onSave={save}
        onPublish={() => setNotice('برای انتشار سایت، وارد پنل شو و سایت خودت را با اشتراک سایت‌ساز بساز.')}
      /> : <p role="status">در حال آماده‌سازی نمونه…</p>}
    </main>
    <SiteFooter/>
  </div>;
}
