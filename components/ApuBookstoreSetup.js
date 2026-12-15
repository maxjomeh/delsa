'use client';

import { useEffect, useState } from 'react';
import {
  APU_INDUSTRIES, BOOKSTORE_PLATFORMS, BOOKSTORE_SOURCES,
  changeBookstoreSetup, isBookstoreSetup, readBookstorePreview, saveBookstorePreview,
} from '../lib/apu/bookstore-onboarding.mjs';

import ApuDigifySignIn from './ApuDigifySignIn';

const empty = { industry: '', platform: '', sources: [], source_url: '' };
const table = 'apu_customer_setup';

export default function ApuBookstoreSetup({ db, userId, preview = false }) {
  const [values, setValues] = useState(empty);
  const [status, setStatus] = useState('loading');
  const [savedPlatform, setSavedPlatform] = useState('');
  const [sampleTested, setSampleTested] = useState(false);
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const [message, setMessage] = useState('');
  const [saveVersion, setSaveVersion] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let canceled = false;
    setStatus('loading');
    setMessage('');
    async function load() {
      try {
        if (preview) {
          const saved = readBookstorePreview(window.sessionStorage, userId);
          if (!canceled) {
            setValues(saved || empty);
            setSavedPlatform(saved?.platform || '');
            setStatus('ready');
          }
          return;
        }
        const { data, error } = await db.from(table).select('industry,platform,sources,source_url').eq('user_id', userId).maybeSingle();
        if (canceled) return;
        if (error) throw error;
        setValues(isBookstoreSetup(data) ? {...data,source_url:data.source_url??''} : empty);
        setSavedPlatform(isBookstoreSetup(data) ? data.platform : '');
        setStatus('ready');
      } catch {
        if (!canceled) setStatus('load-error');
      }
    }
    load();
    return () => { canceled = true; };
  }, [db, userId, loadAttempt, preview]);

  function select(field, value) {
    setMessage('');
    setSampleTested(false);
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
      if (preview) {
        saveBookstorePreview(window.sessionStorage, userId, values);
        setSavedPlatform(values.platform);
        setSaveSucceeded(true);
        setMessage('انتخاب‌های آزمایشی فقط در همین تب ذخیره شد.');
        return;
      }
      const { error } = await db.from(table).upsert({ user_id: userId, ...values, source_url: values.source_url.trim() || null }, { onConflict: 'user_id' });
      if (error) throw error;
      setSavedPlatform(values.platform);
      setSaveVersion(v => v + 1);
      setSaveSucceeded(true);
      setMessage('انتخاب‌های APU ذخیره شد.');
    } catch {
      setMessage(preview ? 'ذخیرهٔ آزمایشی در مرورگر انجام نشد.' : 'ذخیره انجام نشد. فعال بودن اشتراک را بررسی کن و دوباره تلاش کن.');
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
    {preview && <p role="note">پیش‌نمایش آزمایشی: انتخاب‌ها فقط در همین تب ذخیره می‌شوند. از رمز واقعی استفاده نکن.</p>}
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
        <button type="submit" className="customer-primary" disabled={status !== 'ready' || !isBookstoreSetup(values)}>{status === 'saving' ? 'در حال ذخیره…' : saveSucceeded ? '✓ ذخیره شد' : 'ذخیره انتخاب‌ها'}</button>
      </div>
      <div className="apu-save-feedback">
        <p role="status">{message}</p>
        {!message && status === 'ready' && !isBookstoreSetup(values) && <p>برای ذخیره، صنف و سرویس‌دهنده را انتخاب کن و حداقل یک منبع وارد کن.</p>}
        {preview && saveSucceeded && values.platform === 'digify' && <a href="#apu-preview-digify">رفتن به تست نمونهٔ ورود</a>}
      </div>
    </form>}
    {values.platform === 'digify' && preview && <section id="apu-preview-digify" aria-label="نمونه ورود دیجی‌فای">
      <h3>نمونه ورود دیجی‌فای</h3>
      <label>نام کاربری نمونه <input readOnly value="demo-bookstore" dir="ltr"/></label>
      <label>رمز نمونه <input readOnly type="password" value="demo-only" dir="ltr"/></label>
      <button type="button" className="customer-primary" disabled={savedPlatform !== 'digify'} onClick={() => setSampleTested(true)}>{sampleTested ? '✓ تست نمونه انجام شد' : 'تست نمونهٔ ورود'}</button>
      {savedPlatform !== 'digify' && <p>اول انتخاب‌ها را در همین پیش‌نمایش ذخیره کن.</p>}
      {sampleTested && <p className="apu-sample-feedback" role="status">تست نمونه انجام شد. این تست به دیجی‌فای وصل نمی‌شود.</p>}
    </section>}
    {values.platform === 'digify' && !preview && status !== 'load-error' && (savedPlatform === 'digify'
      ? <ApuDigifySignIn key={saveVersion}/>
      : <p>انتخاب‌ها را ذخیره کن تا در دسترس بودن فرم ورود دیجی‌فای بررسی شود.</p>)}
    <p className="customer-footnote">اتصال خودکار دیجی‌فای از این فرم فعال نمی‌شود.</p>
  </section>;
}
