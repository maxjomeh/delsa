'use client';

import { useEffect, useState } from 'react';
import {
  APU_INDUSTRIES, BOOKSTORE_PLATFORMS, BOOKSTORE_SOURCES,
  changeBookstoreSetup, isBookstoreSetup,
} from '../lib/apu/bookstore-onboarding.mjs';

import ApuDigifySignIn from './ApuDigifySignIn';

const empty = { industry: '', platform: '', sources: [], source_url: '' };
const table = 'apu_customer_setup';

export default function ApuBookstoreSetup({ db, userId }) {
  const [values, setValues] = useState(empty);
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');
  const [saveVersion, setSaveVersion] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let canceled = false;
    setStatus('loading');
    setMessage('');
    async function load() {
      try {
        const { data, error } = await db.from(table).select('industry,platform,sources,source_url').eq('user_id', userId).maybeSingle();
        if (canceled) return;
        if (error) throw error;
        setValues(isBookstoreSetup(data) ? {...data,source_url:data.source_url??''} : empty);
        setStatus('ready');
      } catch {
        if (!canceled) setStatus('load-error');
      }
    }
    load();
    return () => { canceled = true; };
  }, [db, userId, loadAttempt]);

  function select(field, value) {
    setMessage('');
    setValues(current => changeBookstoreSetup(current, field, value));
  }

  async function save(event) {
    event.preventDefault();
    if (status !== 'ready' || !isBookstoreSetup(values)) return;
    setStatus('saving');
    setMessage('');
    try {
      const { error } = await db.from(table).upsert({ user_id: userId, ...values, source_url: values.source_url.trim() || null }, { onConflict: 'user_id' });
      if (error) throw error;
      setSaveVersion(v => v + 1);
      setMessage('انتخاب‌های APU ذخیره شد.');
    } catch {
      setMessage('ذخیره انجام نشد. فعال بودن اشتراک را بررسی کن و دوباره تلاش کن.');
    } finally {
      setStatus('ready');
    }
  }

  function field(name, label, choices) {
    return <label>{label}
      <select required value={values[name]} onChange={event => select(name, event.target.value)} disabled={status === 'saving'}>
        <option value="">انتخاب کن</option>
        {Object.entries(choices).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select>
    </label>;
  }

  return <section className="customer-panel" dir="rtl" aria-label="راه‌اندازی APU">
    <div className="customer-panel-title"><div><span>سیستم APU</span><h2>تنظیمات فروشگاه</h2></div></div>
    {status === 'loading' && <p role="status">در حال بارگذاری تنظیمات…</p>}
    {status === 'load-error' && <div role="alert">
      ذخیرهٔ تنظیمات در این نسخه در دسترس نیست؛ می‌تونی مرحله‌ها را امتحان کنی. <button type="button" className="customer-primary" onClick={() => setLoadAttempt(value => value + 1)}>تلاش دوباره</button>
    </div>}
    {['ready', 'saving', 'load-error'].includes(status) && <form className="customer-form" onSubmit={save}>
      {field('industry', 'صنف فروشگاه', APU_INDUSTRIES)}
      {values.industry === 'bookstore' && field('platform', 'سرویس‌دهندهٔ سایت', BOOKSTORE_PLATFORMS)}
      {Object.hasOwn(BOOKSTORE_PLATFORMS, values.platform) && <fieldset disabled={status === 'saving'}>
        <legend>منابع کتاب (یک یا چند مورد)</legend>
        {Object.entries(BOOKSTORE_SOURCES).map(([key, title]) => <label key={key}>
          <input type="checkbox" checked={values.sources.includes(key)} onChange={() => select('source', key)}/>
          {title}
        </label>)}
        <label>لینک منبع دیگر (اختیاری)<input type="url" dir="ltr" maxLength={500} placeholder="https://example.com" value={values.source_url} onChange={event=>select('source_url',event.target.value.trim())}/></label>
      </fieldset>}
      <div className="customer-form-actions">
        <button type="submit" className="customer-primary" disabled={status !== 'ready' || !isBookstoreSetup(values)}>{status === 'saving' ? 'در حال ذخیره…' : 'ذخیره انتخاب‌ها'}</button>
      </div>
    </form>}
    {values.platform==='digify'&&<ApuDigifySignIn key={saveVersion}/>}
    <p className="customer-footnote">در این مرحله فقط انتخاب‌ها ذخیره می‌شوند؛ اتصال و دریافت خودکار اطلاعات فعال نمی‌شود.</p>
    {message && <p role="status">{message}</p>}
  </section>;
}
