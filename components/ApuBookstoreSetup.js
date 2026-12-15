'use client';

import { useEffect, useState } from 'react';
import {
  APU_INDUSTRIES, BOOKSTORE_PLATFORMS, BOOKSTORE_SOURCES,
  changeBookstoreSetup, isBookstoreSetup,
} from '../lib/apu/bookstore-onboarding.mjs';

const empty = { industry: '', platform: '', sources: [], source_url: '' };
const table = 'apu_customer_setup';

export default function ApuBookstoreSetup({ db, userId }) {
  const [values, setValues] = useState(empty);
  const [status, setStatus] = useState('loading');
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const [message, setMessage] = useState('');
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
    setSaveSucceeded(false);
    setValues(current => changeBookstoreSetup(current, field, value));
  }

  async function save(event) {
    event.preventDefault();
    if (status !== 'ready' || !isBookstoreSetup(values)) return;
    setStatus('saving');
    setSaveSucceeded(false);
    setMessage('');
    try {
      const { error } = await db.from(table).upsert({ user_id: userId, ...values, source_url: values.source_url.trim() || null }, { onConflict: 'user_id' });
      if (error) throw error;
      setSaveSucceeded(true);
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

  return <section className="customer-panel apu-bookstore-setup" dir="rtl" aria-label="راه‌اندازی APU">
    <div className="customer-panel-title"><div><span>سیستم APU</span><h2>تنظیمات فروشگاه</h2></div></div>
    {status === 'loading' && <p role="status">در حال بارگذاری تنظیمات…</p>}
    {status === 'load-error' && <div role="alert">
      تنظیمات فعلاً بارگذاری نشد؛ برای جلوگیری از بازنویسی انتخاب‌های قبلی، ذخیره غیرفعال است. <button type="button" className="customer-primary" onClick={() => setLoadAttempt(value => value + 1)}>تلاش دوباره</button>
    </div>}
    {['ready', 'saving'].includes(status) && <form className="customer-form" onSubmit={save}>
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
        <button type="submit" className="customer-primary" disabled={status !== 'ready' || !isBookstoreSetup(values)}>{status === 'saving' ? 'در حال ذخیره…' : saveSucceeded ? '✓ ذخیره شد' : 'ذخیره انتخاب‌ها'}</button>
      </div>
      <div className="apu-save-feedback">
        <p role="status">{message}</p>
        {!message && status === 'ready' && !isBookstoreSetup(values) && <p>برای ذخیره، صنف و سرویس‌دهنده را انتخاب کن و حداقل یک منبع وارد کن.</p>}
      </div>
    </form>}
    <p className="customer-footnote">این بخش فقط تنظیمات را ذخیره می‌کند؛ فروشگاه را متصل نمی‌کند و همگام‌سازی فعال نمی‌شود.</p>
  </section>;
}
