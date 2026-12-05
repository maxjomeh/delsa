'use client';
import {useEffect,useRef,useState} from 'react';

const platforms = {instagram:'اینستاگرام',whatsapp:'واتس‌اپ',facebook:'فیسبوک',telegram:'تلگرام'};

export default function AdminCimaConnections({customers}) {
  const [customer,setCustomer] = useState('');
  const [result,setResult] = useState(null);
  const [loading,setLoading] = useState(false);
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);
  function choose(event) {
    request.current?.abort();
    setCustomer(event.target.value);
    setResult(null);
    setLoading(false);
  }
  async function check(event) {
    event.preventDefault();
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setResult(null);
    try {
      const response = await fetch('/api/admin/cima-connections?' + new URLSearchParams({customerId:customer}),
        {cache:'no-store',signal:controller.signal});
      const data = await response.json();
      if (!controller.signal.aborted) {
        setResult(response.ok ? {accounts:data.accounts} : {error:data.error});
      }
    } catch {
      if (!controller.signal.aborted) setResult({error:'وضعیت اتصال دریافت نشد.'});
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return <section dir="rtl">
    <form onSubmit={check}>
      <label>مشتری <select value={customer} onChange={choose} required>
        <option value="">انتخاب مشتری</option>
        {customers.map(({id,full_name,label}) => <option key={id} value={id}>{full_name || 'مشتری'} — {label || id.slice(0,8)}</option>)}
      </select></label>
      <button type="submit" disabled={!customer || loading}>بررسی اتصال‌ها</button>
    </form>
    {loading && <p role="status">در حال بررسی اتصال‌ها…</p>}
    {result?.error && <p role="alert">{result.error}</p>}
    {result?.accounts?.length === 0 && <p>حسابی در ارائه‌دهندهٔ اتصال سیما ثبت نشده است.</p>}
    {result?.accounts?.length > 0 && <ul>
      {result.accounts.map(account => <li key={account.id}>
        {platforms[account.platform] || account.platform} — {account.needsReconnect ? 'نیاز به اتصال دوباره' : account.connected ? 'متصل' : 'قطع'}
      </li>)}
    </ul>}
  </section>;
}
